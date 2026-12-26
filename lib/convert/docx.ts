import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate'
import { safeUnzip } from '@/lib/inspect/zip'
import { escapeXml, gridOf, type Align, type Block, type Cell, type ParsedDocument, type Paragraph, type Run, type Table } from './blocks'
import { tr } from '@/lib/i18n'

export const parseXml = (bytes: Uint8Array | undefined): Document | null => {
  if (!bytes) return null
  const doc = new DOMParser().parseFromString(strFromU8(bytes), 'application/xml')
  return doc.getElementsByTagName('parsererror').length > 0 ? null : doc
}
export const kids = (node: Element | null | undefined, name?: string): Element[] =>
  Array.from(node?.children ?? []).filter((child) => !name || child.localName === name)
export const kid = (node: Element | null | undefined, name: string): Element | undefined => kids(node, name)[0]
/** 접두사와 상관없이 속성을 읽습니다. */
export const attr = (node: Element | null | undefined, name: string): string | null => {
  for (const item of Array.from(node?.attributes ?? [])) if (item.localName === name) return item.value
  return null
}
const isOn = (node: Element | undefined) => !!node && !['0', 'false', 'none', 'off'].includes(attr(node, 'val') ?? '')

export function openPackage(bytes: Uint8Array): Record<string, Uint8Array> {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    throw new Error(tr("암호가 걸렸거나 예전 형식(.doc, .xls, .ppt)인 문서입니다. 암호를 풀고 .docx, .xlsx, .pptx로 저장한 파일을 사용해 주세요."))
  }
  try {
    return safeUnzip(bytes, () => true)
  } catch {
    throw new Error(tr("문서를 열지 못했습니다. 파일이 손상되었을 수 있습니다."))
  }
}

export function relationships(files: Record<string, Uint8Array>, part: string): Map<string, string> {
  const folder = part.slice(0, part.lastIndexOf('/'))
  const doc = parseXml(files[`${folder}/_rels/${part.slice(folder.length + 1)}.rels`])
  const map = new Map<string, string>()
  for (const item of Array.from(doc?.getElementsByTagName('*') ?? [])) {
    if (item.localName !== 'Relationship') continue
    const target = item.getAttribute('Target') ?? ''
    const segments = (target.startsWith('/') ? target.slice(1) : `${folder}/${target}`).split('/')
    const path: string[] = []
    for (const segment of segments) if (segment === '..') path.pop()
    else if (segment !== '.') path.push(segment)
    map.set(item.getAttribute('Id') ?? '', path.join('/'))
  }
  return map
}

const IMAGE_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' }

export function parseDocx(bytes: Uint8Array): ParsedDocument {
  const files = openPackage(bytes)
  const main = parseXml(files['word/document.xml'])
  const body = main?.documentElement ? kid(main.documentElement, 'body') : undefined
  if (!body) throw new Error(tr("Word 문서(.docx)가 아니거나 내용이 손상되었습니다."))
  const rels = relationships(files, 'word/document.xml')
  const warnings = new Set<string>()

  // 스타일에서 제목 단계와 글자 모양을 읽습니다.
  type Style = { heading?: number; align?: Align; run: Run; based?: string }
  const styles = new Map<string, Style>()
  const styleRoot = parseXml(files['word/styles.xml'])?.documentElement
  const readRun = (props: Element | undefined): Run => {
    const run: Run = { text: '' }
    if (!props) return run
    if (kid(props, 'b')) run.bold = isOn(kid(props, 'b'))
    if (kid(props, 'i')) run.italic = isOn(kid(props, 'i'))
    if (kid(props, 'u')) run.underline = isOn(kid(props, 'u'))
    if (kid(props, 'strike')) run.strike = isOn(kid(props, 'strike'))
    const size = Number(attr(kid(props, 'sz'), 'val'))
    if (size) run.size = size / 2
    const color = attr(kid(props, 'color'), 'val')
    if (color && /^[0-9a-f]{6}$/i.test(color) && color !== '000000') run.color = `#${color}`
    return run
  }
  const readAlign = (props: Element | undefined): Align | undefined => {
    const value = attr(kid(props, 'jc'), 'val')
    return value === 'center' ? 'center' : value === 'right' || value === 'end' ? 'right' : value === 'both' || value === 'distribute' ? 'justify' : value ? 'left' : undefined
  }
  const defaults = readRun(kid(kid(kid(styleRoot, 'docDefaults'), 'rPrDefault'), 'rPr'))
  for (const style of kids(styleRoot, 'style')) {
    const name = attr(kid(style, 'name'), 'val') ?? ''
    const level = name.match(/^heading (\d)/i)?.[1] ?? (/^title$/i.test(name) ? '1' : undefined)
    styles.set(attr(style, 'styleId') ?? '', {
      heading: level ? Number(level) : undefined, align: readAlign(kid(style, 'pPr')), run: readRun(kid(style, 'rPr')), based: attr(kid(style, 'basedOn'), 'val') ?? undefined,
    })
  }
  const resolve = (id: string | null, depth = 0): Style => {
    const style = id ? styles.get(id) : undefined
    if (!style || depth > 10) return { run: {} as Run }
    const parent = resolve(style.based ?? null, depth + 1)
    return { heading: style.heading ?? parent.heading, align: style.align ?? parent.align, run: { ...parent.run, ...style.run } }
  }

  // 번호 매기기
  const numbering = parseXml(files['word/numbering.xml'])?.documentElement
  const abstracts = new Map(kids(numbering, 'abstractNum').map((item) => [attr(item, 'abstractNumId'), item]))
  const numbers = new Map(kids(numbering, 'num').map((item) => [attr(item, 'numId'), abstracts.get(attr(kid(item, 'abstractNumId'), 'val'))]))
  const counters = new Map<string, number[]>()
  const listLabel = (props: Element | undefined): string | undefined => {
    const numPr = kid(props, 'numPr')
    const id = attr(kid(numPr, 'numId'), 'val')
    if (!numPr || !id || id === '0') return undefined
    const level = Number(attr(kid(numPr, 'ilvl'), 'val') ?? 0)
    const definition = kids(numbers.get(id), 'lvl').find((item) => Number(attr(item, 'ilvl')) === level)
    const format = attr(kid(definition, 'numFmt'), 'val') ?? 'bullet'
    if (format === 'bullet') return level === 0 ? '•' : '-'
    const count = counters.get(id) ?? []
    count[level] = (count[level] ?? Number(attr(kid(definition, 'start'), 'val') ?? 1) - 1) + 1
    count.length = level + 1
    counters.set(id, count)
    const label = (value: number) =>
      format === 'ganada' ? '가나다라마바사아자차카타파하'[(value - 1) % 14] : format === 'upperLetter' ? String.fromCharCode(64 + value) : format === 'lowerLetter' ? String.fromCharCode(96 + value) : format === 'decimalEnclosedCircle' ? String.fromCodePoint(0x245f + value) : String(value)
    return (attr(kid(definition, 'lvlText'), 'val') ?? '%1.').replace(/%(\d)/g, (_, index) => label(count[Number(index) - 1] ?? 1))
  }

  const readParagraph = (node: Element): Block[] => {
    const props = kid(node, 'pPr')
    const style = resolve(attr(kid(props, 'pStyle'), 'val'))
    const result: Block[] = []
    let current: Paragraph = { type: 'p', runs: [], align: readAlign(props) ?? style.align, heading: style.heading, list: listLabel(props) }
    const base = current
    const push = () => {
      if (current.runs.length > 0 || result.length === 0) result.push(current)
      current = { type: 'p', runs: [], align: base.align, heading: base.heading }
    }
    const walk = (parent: Element) => {
      for (const child of kids(parent)) {
        if (child.localName === 'r') {
          const format = { ...defaults, ...style.run, ...readRun(kid(child, 'rPr')) }
          let text = ''
          const flush = () => {
            if (text) current.runs.push({ ...format, text })
            text = ''
          }
          for (const part of kids(child)) {
            if (part.localName === 't') text += part.textContent ?? ''
            else if (part.localName === 'tab') text += '    '
            else if (part.localName === 'br' && attr(part, 'type') === 'page') {
              flush()
              push()
              result.push({ type: 'break' })
            } else if (part.localName === 'br' || part.localName === 'cr') text += '\n'
            else if (part.localName === 'noBreakHyphen') text += '-'
            else if (part.localName === 'sym') {
              text += '□'
              warnings.add(tr("Symbol 글꼴 기호는 □로 바꿨습니다."))
            } else if (part.localName === 'drawing' || part.localName === 'pict' || part.localName === 'AlternateContent') {
              flush()
              const picture = readPicture(part)
              if (picture) {
                push()
                result.push(picture)
              }
            } else if (part.localName === 'footnoteReference' || part.localName === 'endnoteReference') warnings.add(tr("각주·미주는 옮기지 않았습니다."))
            else if (part.localName === 'object') warnings.add(tr("삽입된 개체(차트, 수식 등)는 옮기지 않았습니다."))
          }
          flush()
        } else if (['hyperlink', 'ins', 'smartTag', 'fldSimple'].includes(child.localName)) walk(child)
        else if (child.localName === 'sdt') walk(kid(child, 'sdtContent') ?? child)
        else if (child.localName === 'oMath' || child.localName === 'oMathPara') warnings.add(tr("삽입된 개체(차트, 수식 등)는 옮기지 않았습니다."))
      }
    }
    walk(node)
    push()
    if (kid(props, 'pageBreakBefore') && isOn(kid(props, 'pageBreakBefore'))) result.unshift({ type: 'break' })
    return result
  }

  const readPicture = (node: Element): Block | null => {
    const all = Array.from(node.getElementsByTagName('*'))
    const texts = all.filter((item) => item.localName === 'txbxContent')
    if (texts.length > 0) warnings.add(tr("글상자·도형은 옮기지 않았습니다."))
    const blip = all.find((item) => item.localName === 'blip')
    const target = blip ? rels.get(attr(blip, 'embed') ?? '') : undefined
    if (!target || !files[target]) {
      if (!blip) warnings.add(tr("글상자·도형은 옮기지 않았습니다."))
      return null
    }
    const mime = IMAGE_TYPES[target.split('.').pop()!.toLowerCase()]
    if (!mime) {
      warnings.add(tr("지원하지 않는 형식의 그림(EMF, WMF 등)은 옮기지 않았습니다."))
      return null
    }
    const extent = all.find((item) => item.localName === 'extent') ?? all.find((item) => item.localName === 'ext' && attr(item, 'cx'))
    if (all.some((item) => item.localName === 'anchor')) warnings.add(tr("떠 있는 그림은 본문 흐름 안으로 옮겨 위치가 달라질 수 있습니다."))
    return { type: 'image', bytes: files[target], mime, width: Number(attr(extent, 'cx') ?? 0) / 12700 || 200, height: Number(attr(extent, 'cy') ?? 0) / 12700 || 150 }
  }

  const readTable = (node: Element): Table => {
    const widths = kids(kid(node, 'tblGrid'), 'gridCol').map((item) => Number(attr(item, 'w') ?? 0))
    const rows: Cell[][] = []
    const open = new Map<number, Cell>()
    for (const row of kids(node, 'tr')) {
      const cells: Cell[] = []
      let column = Number(attr(kid(kid(row, 'trPr'), 'gridBefore'), 'val') ?? 0)
      for (const item of kids(row).flatMap((child) => (child.localName === 'tc' ? [child] : child.localName === 'sdt' ? kids(kid(child, 'sdtContent'), 'tc') : []))) {
        const props = kid(item, 'tcPr')
        const colSpan = Number(attr(kid(props, 'gridSpan'), 'val') ?? 1)
        const merge = kid(props, 'vMerge')
        if (merge && attr(merge, 'val') !== 'restart' && open.has(column)) {
          open.get(column)!.rowSpan += 1
        } else {
          const fill = attr(kid(props, 'shd'), 'fill')
          const cell: Cell = { blocks: readBlocks(item), colSpan, rowSpan: 1, fill: fill && /^[0-9a-f]{6}$/i.test(fill) ? `#${fill}` : undefined }
          cells.push(cell)
          if (merge) open.set(column, cell)
          else open.delete(column)
        }
        column += colSpan
      }
      rows.push(cells)
    }
    return { type: 'table', rows, widths: widths.some((width) => width > 0) ? widths : undefined }
  }

  const readBlocks = (parent: Element): Block[] =>
    kids(parent).flatMap((child): Block[] => {
      if (child.localName === 'p') return readParagraph(child)
      if (child.localName === 'tbl') return [readTable(child)]
      if (child.localName === 'sdt') return readBlocks(kid(child, 'sdtContent') ?? child)
      return []
    })

  const blocks = readBlocks(body)
  if (Object.keys(files).some((name) => /^word\/(header|footer)\d*\.xml$/.test(name))) warnings.add(tr("머리말·꼬리말은 옮기지 않았습니다."))
  return { blocks, warnings: [...warnings] }
}

// ---------- 쓰기 ----------

const TWIP = 20
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'

export function writeDocx(doc: ParsedDocument, title: string): Uint8Array {
  const media: { name: string; bytes: Uint8Array }[] = []
  const page = doc.page ?? { width: 595.3, height: 841.9, margin: 56 }
  const contentWidth = page.width - page.margin * 2

  const runXml = (run: Run): string => {
    const props = [
      run.bold ? '<w:b/>' : '', run.italic ? '<w:i/>' : '', run.strike ? '<w:strike/>' : '', run.color ? `<w:color w:val="${run.color.slice(1)}"/>` : '',
      run.size ? `<w:sz w:val="${Math.round(run.size * 2)}"/><w:szCs w:val="${Math.round(run.size * 2)}"/>` : '', run.underline ? '<w:u w:val="single"/>' : '',
    ].join('')
    const text = run.text.split('\n').map((line) => `<w:t xml:space="preserve">${escapeXml(line)}</w:t>`).join('<w:br/>')
    return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${text}</w:r>`
  }
  const paragraphXml = (item: Paragraph): string => {
    const props = `${item.heading ? `<w:pStyle w:val="Heading${Math.min(3, item.heading)}"/>` : ''}${item.align && item.align !== 'left' ? `<w:jc w:val="${item.align === 'justify' ? 'both' : item.align}"/>` : ''}`
    return `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${item.list ? runXml({ text: `${item.list} ` }) : ''}${item.runs.map(runXml).join('')}</w:p>`
  }
  const tableXml = (table: Table, width: number): string => {
    const placed = gridOf(table)
    const columns = Math.max(1, ...placed.map(({ cell, column }) => column + cell.colSpan))
    const total = table.widths?.length === columns ? table.widths.reduce((sum, item) => sum + item, 0) : 0
    const widths = Array.from({ length: columns }, (_, index) => Math.max(200, Math.round((total ? table.widths![index] / total : 1 / columns) * width * TWIP)))
    const rows = table.rows.map((_, rowIndex) => {
      let xml = ''
      for (let column = 0; column < columns; ) {
        const owner = placed.find(({ cell, row, column: start }) => row <= rowIndex && rowIndex < row + cell.rowSpan && start <= column && column < start + cell.colSpan)
        if (!owner) {
          xml += `<w:tc><w:tcPr><w:tcW w:w="${widths[column]}" w:type="dxa"/></w:tcPr><w:p/></w:tc>`
          column += 1
          continue
        }
        const { cell, row } = owner
        const cellWidth = widths.slice(column, column + cell.colSpan).reduce((sum, item) => sum + item, 0)
        const merge = cell.rowSpan > 1 ? (row === rowIndex ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>') : ''
        const inner = row === rowIndex ? blocksXml(cell.blocks, cellWidth / TWIP) : ''
        const props = `<w:tcW w:w="${cellWidth}" w:type="dxa"/>${cell.colSpan > 1 ? `<w:gridSpan w:val="${cell.colSpan}"/>` : ''}${merge}${cell.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${cell.fill.slice(1)}"/>` : ''}<w:vAlign w:val="center"/>`
        // Word는 칸이 문단으로 끝나야 파일을 엽니다.
        xml += `<w:tc><w:tcPr>${props}</w:tcPr>${/<\/w:p>$|<w:p\/>$/.test(inner) ? inner : `${inner}<w:p/>`}</w:tc>`
        column += cell.colSpan
      }
      return `<w:tr>${xml}</w:tr>`
    })
    const borders = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="444444"/>`).join('')
    return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((sum, item) => sum + item, 0)}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((item) => `<w:gridCol w:w="${item}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`
  }
  const imageXml = (block: Extract<Block, { type: 'image' }>, width: number): string => {
    const scale = Math.min(1, width / block.width)
    const [cx, cy] = [Math.round(block.width * scale * 12700), Math.round(block.height * scale * 12700)]
    const id = media.length + 1
    media.push({ name: `image${id}.${block.mime === 'image/jpeg' ? 'jpg' : block.mime.split('/')[1]}`, bytes: block.bytes })
    return `<w:p><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="image${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="image${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdImg${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`
  }
  const blocksXml = (blocks: Block[], width: number): string =>
    blocks.map((block) => (block.type === 'p' ? paragraphXml(block) : block.type === 'table' ? tableXml(block, width) : block.type === 'image' ? imageXml(block, width) : '<w:p><w:r><w:br w:type="page"/></w:r></w:p>')).join('')

  const body = blocksXml(doc.blocks, contentWidth)
  const size = (value: number) => Math.round(value * TWIP)
  const heading = (level: number, points: number) => `<w:style w:type="paragraph" w:styleId="Heading${level}"><w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:pPr><w:outlineLvl w:val="${level - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${points * 2}"/></w:rPr></w:style>`
  const files: Zippable = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Default Extension="bmp" ContentType="image/bmp"/><Default Extension="webp" ContentType="image/webp"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'),
    'docProps/core.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${escapeXml(title)}</dc:title></cp:coreProperties>`),
    'word/styles.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Malgun Gothic" w:eastAsia="맑은 고딕" w:hAnsi="Malgun Gothic"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-US" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${heading(1, 18)}${heading(2, 15)}${heading(3, 13)}</w:styles>`),
    'word/_rels/document.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>${media.map((item, index) => `<Relationship Id="rIdImg${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${item.name}"/>`).join('')}</Relationships>`),
    'word/document.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${NS}><w:body>${body}<w:sectPr><w:pgSz w:w="${size(page.width)}" w:h="${size(page.height)}"${page.width > page.height ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${size(page.margin)}" w:right="${size(page.margin)}" w:bottom="${size(page.margin)}" w:left="${size(page.margin)}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`),
  }
  for (const item of media) files[`word/media/${item.name}`] = item.bytes
  return zipSync(files)
}
