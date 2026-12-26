import { strToU8, zipSync, type Zippable } from 'fflate'
import { attr, kid, kids, openPackage, parseXml, relationships } from './docx'
import { blocksToText, escapeXml, gridOf, paragraph, type Block, type ParsedDocument, type Table } from './blocks'
import { tr } from '@/lib/i18n'

export type Sheet = { name: string; rows: string[][]; merges: { row: number; column: number; rows: number; columns: number }[]; widths?: number[] }
export type Workbook = { sheets: Sheet[]; warnings: string[] }

const columnIndex = (ref: string) => [...ref.replace(/[^A-Z]/g, '')].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1
const columnName = (index: number): string => (index < 26 ? '' : columnName(Math.floor(index / 26) - 1)) + String.fromCharCode(65 + (index % 26))

const DATE_IDS = new Set([14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 36, 50, 57, 58])

function formatNumber(value: number, id: number, code: string | undefined, date1904: boolean): string {
  const pattern = (code ?? '').replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '')
  if (DATE_IDS.has(id) || (code && /[yd]/i.test(pattern) && !/general/i.test(pattern))) {
    const date = new Date(Math.round((value - (date1904 ? 24107 : 25569)) * 86400000))
    const pad = (item: number) => String(item).padStart(2, '0')
    const day = `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
    return value % 1 ? `${day} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}` : day
  }
  if ((id >= 18 && id <= 21) || (code && /h.*m|m.*s/i.test(pattern))) {
    const minutes = Math.round((value % 1) * 1440)
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  }
  const digits = pattern.match(/\.(0+)/)?.[1].length ?? (id === 2 || id === 4 || id === 10 ? 2 : id === 1 || id === 3 || id === 9 ? 0 : undefined)
  if (id === 9 || id === 10 || pattern.includes('%')) return `${(value * 100).toFixed(digits ?? 0)}%`
  if (id === 3 || id === 4 || pattern.includes('#,##')) return value.toLocaleString('en-US', { minimumFractionDigits: digits ?? 0, maximumFractionDigits: digits ?? 0 })
  if (digits !== undefined) return value.toFixed(digits)
  return String(Number(value.toPrecision(15)))
}

export function parseXlsx(bytes: Uint8Array): Workbook {
  const files = openPackage(bytes)
  const book = parseXml(files['xl/workbook.xml'])?.documentElement
  if (!book) throw new Error(tr("Excel 문서(.xlsx)가 아니거나 내용이 손상되었습니다."))
  const warnings = new Set<string>()
  const rels = relationships(files, 'xl/workbook.xml')
  const date1904 = ['1', 'true'].includes(attr(kid(book, 'workbookPr'), 'date1904') ?? '')
  const strings = kids(parseXml(files['xl/sharedStrings.xml'])?.documentElement, 'si').map((item) =>
    // 후리가나(rPh)는 본문이 아니므로 뺍니다.
    Array.from(item.getElementsByTagName('*')).filter((node) => node.localName === 't' && node.parentElement?.localName !== 'rPh').map((node) => node.textContent ?? '').join(''),
  )
  const styles = parseXml(files['xl/styles.xml'])?.documentElement
  const codes = new Map(kids(kid(styles, 'numFmts'), 'numFmt').map((item) => [Number(attr(item, 'numFmtId')), attr(item, 'formatCode') ?? '']))
  const formats = kids(kid(styles, 'cellXfs'), 'xf').map((item) => Number(attr(item, 'numFmtId') ?? 0))

  const sheets = kids(kid(book, 'sheets'), 'sheet').flatMap((item): Sheet[] => {
    const root = parseXml(files[rels.get(attr(item, 'id') ?? '') ?? ''])?.documentElement
    if (!root) return []
    if (attr(item, 'state') && attr(item, 'state') !== 'visible') warnings.add(tr("숨긴 시트도 함께 옮겼습니다: {0}", [attr(item, 'name')]))
    const rows: string[][] = []
    let nextRow = 0
    for (const row of kids(kid(root, 'sheetData'), 'row')) {
      const rowIndex = attr(row, 'r') ? Number(attr(row, 'r')) - 1 : nextRow
      nextRow = rowIndex + 1
      if (rowIndex > 100_000) break
      const cells: string[] = []
      let nextColumn = 0
      for (const cell of kids(row, 'c')) {
        const ref = attr(cell, 'r')
        const column = ref ? columnIndex(ref) : nextColumn
        nextColumn = column + 1
        const type = attr(cell, 't') ?? 'n'
        const value = kid(cell, 'v')?.textContent ?? ''
        if (!value && kid(cell, 'f') && type !== 'str') warnings.add(tr("계산 결과가 저장되지 않은 수식은 빈칸으로 옮겼습니다. Excel에서 한 번 저장한 뒤 다시 시도해 주세요."))
        const id = formats[Number(attr(cell, 's') ?? 0)] ?? 0
        cells[column] =
          type === 's' ? (strings[Number(value)] ?? '')
          : type === 'inlineStr' ? Array.from(cell.getElementsByTagName('*')).filter((node) => node.localName === 't').map((node) => node.textContent ?? '').join('')
          : type === 'b' ? (value === '1' ? 'TRUE' : 'FALSE')
          : type === 'n' && value !== '' ? formatNumber(Number(value), id, codes.get(id), date1904)
          : type === 'd' ? value.slice(0, 10)
          : value
      }
      rows[rowIndex] = Array.from(cells, (value) => value ?? '')
    }
    const width = Math.max(0, ...rows.map((row) => row?.length ?? 0))
    const filled = Array.from(rows, (row) => Array.from({ length: width }, (_, index) => row?.[index] ?? ''))
    const merges = kids(kid(root, 'mergeCells'), 'mergeCell').map((merge) => {
      const [from, to] = (attr(merge, 'ref') ?? 'A1:A1').split(':')
      const [r1, r2] = [Number(from.replace(/\D/g, '')) - 1, Number((to ?? from).replace(/\D/g, '')) - 1]
      return { row: r1, column: columnIndex(from), rows: r2 - r1 + 1, columns: columnIndex(to ?? from) - columnIndex(from) + 1 }
    })
    const widths = Array.from({ length: width }, () => 8.5)
    for (const col of kids(kid(root, 'cols'), 'col')) {
      for (let index = Number(attr(col, 'min')) - 1; index < Math.min(width, Number(attr(col, 'max'))); index += 1) widths[index] = Number(attr(col, 'width') ?? 8.5)
    }
    return [{ name: attr(item, 'name') ?? 'Sheet', rows: filled, merges, widths }]
  })
  if (Object.keys(files).some((name) => name.startsWith('xl/charts/'))) warnings.add(tr("차트는 옮기지 않았습니다."))
  if (Object.keys(files).some((name) => name.startsWith('xl/media/'))) warnings.add(tr("시트 위의 그림은 옮기지 않았습니다."))
  return { sheets, warnings: [...warnings] }
}

/** UTF-8이 아니면 국내에서 흔한 CP949로 읽습니다. */
export function decodeText(bytes: Uint8Array): { text: string; encoding: string } {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: new TextDecoder('utf-16le').decode(bytes), encoding: 'UTF-16' }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: new TextDecoder('utf-16be').decode(bytes), encoding: 'UTF-16' }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'UTF-8' }
  } catch {
    return { text: new TextDecoder('euc-kr').decode(bytes), encoding: 'CP949' }
  }
}

export function parseCsv(text: string, only?: string): string[][] {
  const first = text.slice(0, text.indexOf('\n') < 0 ? undefined : text.indexOf('\n'))
  const separator = only ?? [',', '\t', ';'].sort((a, b) => first.split(b).length - first.split(a).length)[0]
  const rows: string[][] = [[]]
  let value = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (quoted) {
      if (char !== '"') value += char
      else if (text[index + 1] === '"') {
        value += '"'
        index += 1
      } else quoted = false
    } else if (char === '"' && value === '') quoted = true
    else if (char === separator) {
      rows[rows.length - 1].push(value)
      value = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1
      rows[rows.length - 1].push(value)
      value = ''
      rows.push([])
    } else value += char
  }
  if (value || rows[rows.length - 1].length > 0) rows[rows.length - 1].push(value)
  else rows.pop()
  return rows
}

/** Excel이 한글을 바로 알아보도록 BOM을 붙입니다. */
export function writeCsv(rows: string[][]): Uint8Array {
  return strToU8(`\ufeff${rows.map((row) => row.map((value) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value)).join(',')).join('\r\n')}\r\n`)
}

export function writeXlsx(sheets: Sheet[]): Uint8Array {
  const used = new Set<string>()
  const names = sheets.map((sheet, index) => {
    const base = sheet.name.replace(/[\\/*?:[\]]/g, ' ').trim().slice(0, 28) || `Sheet${index + 1}`
    let name = base
    for (let count = 2; used.has(name.toLowerCase()); count += 1) name = `${base.slice(0, 26)} ${count}`
    used.add(name.toLowerCase())
    return name
  })
  const cellXml = (value: string, row: number, column: number) => {
    if (value === '') return ''
    const ref = `${columnName(column)}${row + 1}`
    // 앞자리 0, 긴 번호, 쉼표가 있는 금액이 바뀌지 않도록 안전한 숫자만 숫자로 저장합니다.
    if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(value)) return `<c r="${ref}"><v>${value}</v></c>`
    if (/^-?[1-9]\d{0,2}(,\d{3})+$/.test(value)) return `<c r="${ref}" s="1"><v>${value.replace(/,/g, '')}</v></c>`
    return `<c r="${ref}" s="2" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value.slice(0, 32767))}</t></is></c>`
  }
  const files: Zippable = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((name, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
    'xl/styles.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="1"><font><sz val="10"/><name val="맑은 고딕"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf numFmtId="3" applyNumberFormat="1" xfId="0"/><xf numFmtId="49" applyNumberFormat="1" applyAlignment="1" xfId="0"><alignment vertical="center" wrapText="1"/></xf></cellXfs></styleSheet>'),
  }
  sheets.forEach((sheet, index) => {
    const rows = sheet.rows.map((row, rowIndex) => `<row r="${rowIndex + 1}">${row.map((value, column) => cellXml(value, rowIndex, column)).join('')}</row>`).join('')
    const count = Math.max(1, ...sheet.rows.map((row) => row.length))
    const widths = Array.from({ length: count }, (_, column) => {
      const longest = Math.max(4, ...sheet.rows.slice(0, 200).map((row) => [...(row[column] ?? '')].reduce((sum, char) => sum + (char > '\u2000' ? 2 : 1), 0)))
      return Math.min(60, longest + 2)
    })
    const merges = sheet.merges.filter((item) => item.rows > 1 || item.columns > 1)
    files[`xl/worksheets/sheet${index + 1}.xml`] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((width, column) => `<col min="${column + 1}" max="${column + 1}" width="${width}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${merges.length > 0 ? `<mergeCells count="${merges.length}">${merges.map((item) => `<mergeCell ref="${columnName(item.column)}${item.row + 1}:${columnName(item.column + item.columns - 1)}${item.row + item.rows}"/>`).join('')}</mergeCells>` : ''}</worksheet>`)
  })
  return zipSync(files)
}

export function sheetToTable(sheet: Sheet): Table {
  const covered = new Set<string>()
  const spans = new Map<string, { rows: number; columns: number }>()
  for (const merge of sheet.merges) {
    spans.set(`${merge.row}:${merge.column}`, merge)
    for (let r = 0; r < merge.rows; r += 1) for (let c = 0; c < merge.columns; c += 1) if (r || c) covered.add(`${merge.row + r}:${merge.column + c}`)
  }
  return {
    type: 'table', widths: sheet.widths,
    rows: sheet.rows.map((row, rowIndex) =>
      row.flatMap((value, column) => {
        if (covered.has(`${rowIndex}:${column}`)) return []
        const span = spans.get(`${rowIndex}:${column}`)
        return [{ blocks: value.split('\n').map((line) => paragraph(line, { runs: line ? [{ text: line, size: 9 }] : [] })), colSpan: span?.columns ?? 1, rowSpan: span?.rows ?? 1 }]
      }),
    ),
  }
}

export function sheetsToDocument(book: Workbook): ParsedDocument {
  const blocks: Block[] = book.sheets.flatMap((sheet, index): Block[] => [
    ...(index > 0 ? [{ type: 'break' } as const] : []),
    ...(book.sheets.length > 1 ? [paragraph(sheet.name, { heading: 2 })] : []),
    ...(sheet.rows.length > 0 ? [sheetToTable(sheet)] : []),
  ])
  const wide = book.sheets.some((sheet) => (sheet.widths ?? []).reduce((sum, width) => sum + width, 0) > 95)
  return { blocks, warnings: book.warnings, page: wide ? { width: 841.9, height: 595.3, margin: 36 } : undefined }
}

/** 문서 안의 표를 시트로, 나머지 글은 첫 시트로 옮깁니다. */
export function documentToSheets(doc: ParsedDocument): Sheet[] {
  const sheets: Sheet[] = []
  const text: string[][] = []
  for (const block of doc.blocks) {
    if (block.type === 'table') {
      const placed = gridOf(block)
      const columns = Math.max(1, ...placed.map(({ cell, column }) => column + cell.colSpan))
      const rows = block.rows.map(() => Array.from({ length: columns }, () => ''))
      for (const { cell, row, column } of placed) rows[row][column] = blocksToText(cell.blocks).trim()
      sheets.push({
        name: tr("표 {0}", [sheets.length + 1]), rows,
        merges: placed.filter(({ cell }) => cell.colSpan > 1 || cell.rowSpan > 1).map(({ cell, row, column }) => ({ row, column, rows: cell.rowSpan, columns: cell.colSpan })),
      })
    } else if (block.type === 'p') {
      const line = blocksToText([block])
      if (line.trim()) text.push(line.split('\t'))
    }
  }
  if (text.length > 0) sheets.push({ name: tr("본문"), rows: text, merges: [] })
  return sheets.length > 0 ? sheets : [{ name: 'Sheet1', rows: [['']], merges: [] }]
}
