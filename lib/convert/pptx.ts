import { attr, kid, kids, openPackage, parseXml, relationships } from './docx'
import { paragraph, type Block, type Cell, type ParsedDocument } from './blocks'
import { tr } from '@/lib/i18n'

/** 슬라이드의 글·표·그림만 읽습니다. 배치와 디자인은 옮기지 않습니다. */
export function parsePptx(bytes: Uint8Array): ParsedDocument {
  const files = openPackage(bytes)
  const root = parseXml(files['ppt/presentation.xml'])?.documentElement
  if (!root) throw new Error(tr("PowerPoint 문서(.pptx)가 아니거나 내용이 손상되었습니다."))
  const rels = relationships(files, 'ppt/presentation.xml')
  const blocks: Block[] = []
  const warnings = new Set([tr("슬라이드의 배치·배경·애니메이션은 옮기지 않고 글, 표, 그림만 순서대로 옮겼습니다.")])

  const paragraphs = (body: Element | undefined, heading?: number): Block[] =>
    kids(body, 'p').map((node) => {
      const level = Number(attr(kid(node, 'pPr'), 'lvl') ?? 0)
      const text = kids(node).map((item) => (item.localName === 'r' || item.localName === 'fld' ? (kid(item, 't')?.textContent ?? '') : item.localName === 'br' ? '\n' : '')).join('')
      return paragraph(`${'    '.repeat(level)}${text}`, { heading: text ? heading : undefined })
    })

  kids(kid(root, 'sldIdLst'), 'sldId').forEach((slide, index) => {
    const path = rels.get(Array.from(slide.attributes).find((item) => item.name.includes(':') && item.localName === 'id')?.value ?? '') ?? ''
    const tree = Array.from(parseXml(files[path])?.getElementsByTagName('*') ?? []).find((item) => item.localName === 'spTree')
    if (!tree) return
    if (index > 0) blocks.push({ type: 'break' })
    const images = relationships(files, path)
    const walk = (parent: Element) => {
      for (const shape of kids(parent)) {
        if (shape.localName === 'grpSp') walk(shape)
        else if (shape.localName === 'sp') {
          const kind = attr(kid(kid(kid(shape, 'nvSpPr'), 'nvPr'), 'ph'), 'type') ?? ''
          blocks.push(...paragraphs(kid(shape, 'txBody'), kind.toLowerCase().includes('title') && kind !== 'subTitle' ? 1 : undefined))
        } else if (shape.localName === 'graphicFrame') {
          const table = Array.from(shape.getElementsByTagName('*')).find((item) => item.localName === 'tbl')
          if (!table) {
            warnings.add(tr("차트는 옮기지 않았습니다."))
            continue
          }
          blocks.push({
            type: 'table',
            widths: kids(kid(table, 'tblGrid'), 'gridCol').map((item) => Number(attr(item, 'w') ?? 1)),
            rows: kids(table, 'tr').map((row) =>
              kids(row, 'tc').filter((cell) => !attr(cell, 'hMerge') && !attr(cell, 'vMerge')).map((cell): Cell => ({ blocks: paragraphs(kid(cell, 'txBody')), colSpan: Number(attr(cell, 'gridSpan') ?? 1), rowSpan: Number(attr(cell, 'rowSpan') ?? 1) })),
            ),
          })
        } else if (shape.localName === 'pic') {
          const nodes = Array.from(shape.getElementsByTagName('*'))
          const target = images.get(attr(nodes.find((item) => item.localName === 'blip'), 'embed') ?? '')
          const mime = target?.match(/\.(png|jpe?g|gif|bmp)$/i)?.[1].toLowerCase()
          const size = nodes.find((item) => item.localName === 'ext' && attr(item, 'cx'))
          if (target && files[target] && mime) blocks.push({ type: 'image', bytes: files[target], mime: `image/${mime.replace('jpg', 'jpeg')}`, width: Number(attr(size, 'cx') ?? 2540000) / 12700, height: Number(attr(size, 'cy') ?? 1905000) / 12700 })
        }
      }
    }
    walk(tree)
  })
  return { blocks, warnings: [...warnings] }
}
