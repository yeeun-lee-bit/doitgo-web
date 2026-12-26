import { attr, kid, kids, openPackage, parseXml } from './docx'
import type { Align, Block, Cell, ParsedDocument, Paragraph, Run, Table } from './blocks'
import { tr } from '@/lib/i18n'

const UNIT = 100 // HWPUNIT 100 = 1pt

/** HWPX 본문을 공통 모델로 읽습니다. HWP는 엔진이 HWPX로 바꾼 뒤 같은 경로를 탑니다. */
export function parseHwpx(bytes: Uint8Array): ParsedDocument {
  const files = openPackage(bytes)
  const warnings = new Set<string>()
  const header = parseXml(files['Contents/header.xml'])
  const all = Array.from(header?.getElementsByTagName('*') ?? [])
  const runs = new Map<string, Run>()
  const aligns = new Map<string, Align>()
  for (const item of all) {
    if (item.localName === 'charPr') {
      const color = attr(item, 'textColor')
      runs.set(attr(item, 'id') ?? '', {
        text: '', size: Number(attr(item, 'height') ?? 1000) / UNIT, bold: !!kid(item, 'bold') || undefined, italic: !!kid(item, 'italic') || undefined,
        underline: ['BOTTOM', 'CENTER'].includes(attr(kid(item, 'underline'), 'type') ?? '') || undefined,
        strike: (attr(kid(item, 'strikeout'), 'shape') ?? 'NONE') !== 'NONE' && attr(kid(item, 'strikeout'), 'shape') !== '3D' ? true : undefined,
        color: color && /^#[0-9a-f]{6}$/i.test(color) && color !== '#000000' ? color : undefined,
      })
    } else if (item.localName === 'paraPr') {
      const value = attr(Array.from(item.getElementsByTagName('*')).find((node) => node.localName === 'align'), 'horizontal')
      aligns.set(attr(item, 'id') ?? '', value === 'CENTER' ? 'center' : value === 'RIGHT' ? 'right' : value === 'LEFT' ? 'left' : 'justify')
    }
  }
  const media = new Map<string, { path: string; mime: string }>()
  for (const item of Array.from(parseXml(files['Contents/content.hpf'])?.getElementsByTagName('*') ?? [])) {
    if (item.localName === 'item' && (attr(item, 'media-type') ?? '').startsWith('image/')) {
      media.set(attr(item, 'id') ?? '', { path: attr(item, 'href') ?? '', mime: (attr(item, 'media-type') ?? '').replace('image/jpg', 'image/jpeg') })
    }
  }

  const sizeOf = (node: Element) => ({ width: Number(attr(kid(node, 'sz'), 'width') ?? 0) / UNIT, height: Number(attr(kid(node, 'sz'), 'height') ?? 0) / UNIT })
  const textOf = (node: Element): string =>
    Array.from(node.childNodes).map((child) => {
      if (child.nodeType === 3) return child.textContent ?? ''
      const name = (child as Element).localName
      return name === 'tab' ? '    ' : name === 'lineBreak' ? '\n' : name === 'nbSpace' || name === 'fwSpace' ? ' ' : name === 'hyphen' ? '-' : textOf(child as Element)
    }).join('')

  const readParagraph = (node: Element): Block[] => {
    const align = aligns.get(attr(node, 'paraPrIDRef') ?? '')
    const result: Block[] = []
    if (attr(node, 'pageBreak') === '1') result.push({ type: 'break' })
    let current: Paragraph = { type: 'p', runs: [], align }
    let emitted = false
    const push = () => {
      if (current.runs.length > 0) {
        result.push(current)
        emitted = true
      }
      current = { type: 'p', runs: [], align }
    }
    const objects = (run: Element) => {
      for (const child of kids(run)) {
        switch (child.localName) {
          case 't': {
            const text = textOf(child)
            if (text) current.runs.push({ ...(runs.get(attr(run, 'charPrIDRef') ?? '') ?? {}), text })
            break
          }
          case 'tbl':
            push(); result.push(readTable(child)); emitted = true
            break
          case 'pic': {
            const target = media.get(attr(Array.from(child.getElementsByTagName('*')).find((item) => item.localName === 'img'), 'binaryItemIDRef') ?? '')
            const data = target && (files[target.path] ?? files[`Contents/${target.path}`])
            if (data && /png|jpeg|gif|bmp|webp/.test(target.mime)) {
              push()
              const size = sizeOf(child)
              result.push({ type: 'image', bytes: data, mime: target.mime, width: size.width || 200, height: size.height || 150 })
              emitted = true
            } else warnings.add(tr("지원하지 않는 형식의 그림(EMF, WMF 등)은 옮기지 않았습니다."))
            break
          }
          case 'rect': case 'ellipse': case 'polygon': case 'container': {
            const inner = Array.from(child.getElementsByTagName('*')).filter((item) => item.localName === 'subList')
            if (inner.length > 0) {
              push()
              for (const list of inner) result.push(...kids(list, 'p').flatMap(readParagraph))
              emitted = true
              warnings.add(tr("글상자의 글은 본문 문단으로 옮겨 위치가 달라집니다."))
            } else warnings.add(tr("선·도형은 옮기지 않았습니다."))
            break
          }
          case 'line': case 'arc': case 'curve': case 'connectLine': warnings.add(tr("선·도형은 옮기지 않았습니다.")); break
          case 'equation': case 'ole': case 'chart': case 'video': warnings.add(tr("삽입된 개체(차트, 수식 등)는 옮기지 않았습니다.")); break
          case 'ctrl':
            for (const item of kids(child)) {
              if (item.localName === 'footNote' || item.localName === 'endNote') warnings.add(tr("각주·미주는 옮기지 않았습니다."))
              if (item.localName === 'header' || item.localName === 'footer') warnings.add(tr("머리말·꼬리말은 옮기지 않았습니다."))
            }
            break
        }
      }
    }
    for (const run of kids(node, 'run')) objects(run)
    push()
    if (!emitted) result.push({ type: 'p', runs: [], align })
    return result
  }

  const readTable = (node: Element): Table => {
    const widths: number[] = Array.from({ length: Number(attr(node, 'colCnt') ?? 0) }, () => 0)
    const rows = kids(node, 'tr').map((row) =>
      kids(row, 'tc').map((item): Cell => {
        const span = kid(item, 'cellSpan')
        const colSpan = Number(attr(span, 'colSpan') ?? 1)
        const column = Number(attr(kid(item, 'cellAddr'), 'colAddr') ?? 0)
        const width = Number(attr(kid(item, 'cellSz'), 'width') ?? 0)
        if (colSpan === 1 && widths[column] === 0) widths[column] = width
        return { blocks: kids(kid(item, 'subList'), 'p').flatMap(readParagraph), colSpan, rowSpan: Number(attr(span, 'rowSpan') ?? 1) }
      }),
    )
    return { type: 'table', rows, widths: widths.length > 0 && widths.every((width) => width > 0) ? widths : undefined }
  }

  const sections = Object.keys(files).filter((name) => /^Contents\/section\d+\.xml$/.test(name)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
  if (sections.length === 0) throw new Error(tr("한글 문서의 본문을 찾지 못했습니다."))
  const blocks: Block[] = []
  let page: ParsedDocument['page']
  sections.forEach((name, index) => {
    const root = parseXml(files[name])?.documentElement
    if (!root) throw new Error(tr("섹션 XML을 해석할 수 없습니다."))
    const size = Array.from(root.getElementsByTagName('*')).find((item) => item.localName === 'pagePr')
    if (!page && size) {
      const landscape = attr(size, 'landscape') === 'NARROWLY'
      const [w, h] = [Number(attr(size, 'width')) / UNIT, Number(attr(size, 'height')) / UNIT]
      page = { width: landscape ? h : w, height: landscape ? w : h, margin: Math.max(28, Number(attr(kid(size, 'margin'), 'left') ?? 5600) / UNIT) }
    }
    if (index > 0) blocks.push({ type: 'break' })
    blocks.push(...kids(root, 'p').flatMap(readParagraph))
  })
  return { blocks, warnings: [...warnings], page }
}
