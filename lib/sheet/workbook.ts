import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate'
import { parseInput, type CellInput } from './input'
import {
  absoluteName, cellName, columnIndex, contains, inside, intersects, mapReferences, mentionsSheet, moveFormula, moveIndex, moveRange, parseCell, parseRange, quoteSheet, rangeName, renameInFormula,
  restructureFormula, toFileFormula, toShownFormula, type Range, type Structure,
} from './refs'
import { tr } from '@/lib/i18n'

/**
 * 원본을 지키는 XLSX 편집기.
 *
 * 파일을 새로 만들지 않습니다. 원본 묶음에서 바뀐 부분의 XML만 고치고 나머지(차트, 그림, 조건부 서식, 인쇄 설정 등)는
 * 바이트까지 그대로 다시 묶습니다. 안전하게 맞출 수 없는 작업은 하지 않고 이유를 알립니다.
 */
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const ORDER = [
  'sheetPr', 'dimension', 'sheetViews', 'sheetFormatPr', 'cols', 'sheetData', 'sheetCalcPr', 'sheetProtection', 'protectedRanges', 'scenarios', 'autoFilter', 'sortState', 'dataConsolidate',
  'customSheetViews', 'mergeCells', 'phoneticPr', 'conditionalFormatting', 'dataValidations', 'hyperlinks', 'printOptions', 'pageMargins', 'pageSetup', 'headerFooter', 'rowBreaks', 'colBreaks',
  'customProperties', 'cellWatches', 'ignoredErrors', 'smartTags', 'drawing', 'legacyDrawing', 'legacyDrawingHF', 'drawingHF', 'picture', 'oleObjects', 'controls', 'webPublishItems', 'tableParts', 'extLst',
]
const STYLE_ORDER = ['numFmts', 'fonts', 'fills', 'borders', 'cellStyleXfs', 'cellXfs', 'cellStyles', 'dxfs', 'tableStyles', 'colors', 'extLst']

export type Edge = 'left' | 'right' | 'top' | 'bottom'
export type Border = { style: string; color: string | null }
export type CellStyle = {
  font: { name: string; size: number; bold: boolean; italic: boolean; underline: boolean; strike: boolean; color: string | null }
  fill: string | null
  borders: Partial<Record<Edge, Border>>
  align: { horizontal: string | null; vertical: string; wrap: boolean; indent: number; rotation: number }
  format: string
}
export type StylePatch = {
  bold?: boolean; italic?: boolean; underline?: boolean; size?: number; color?: string | null; fill?: string | null; format?: string
  horizontal?: 'left' | 'center' | 'right' | null; vertical?: 'top' | 'center' | 'bottom'; wrap?: boolean
  borders?: Partial<Record<Edge, 'thin' | 'medium' | 'double' | null>>
}
export type CellValue = { type: 'empty' | 'text' | 'number' | 'boolean' | 'error'; value: string | number | boolean | null }
export type PrintSetup = { area: string; landscape: boolean; paper: number; fitWidth: boolean; scale: number; titleRows: string; margins: { left: number; right: number; top: number; bottom: number }; header: string; footer: string; centered: boolean; rowBreaks: number[]; columnBreaks: number[] }

export class SheetRefusal extends Error {}
const refuse = (message: string): never => {
  throw new SheetRefusal(message)
}

const children = (node: Element | null | undefined, name?: string) => (node ? Array.from(node.children).filter((child) => !name || child.localName === name) : [])
const child = (node: Element | null | undefined, name: string) => children(node, name)[0] as Element | undefined
const isTrue = (value: string | null) => value === '1' || value === 'true'

const INDEXED = '000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF 000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333'.split(' ')
export const BUILTIN_FORMATS: Record<number, string> = {
  0: 'General', 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00', 12: '# ?/?', 13: '# ??/??', 14: 'yyyy-mm-dd', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM',
  19: 'h:mm:ss AM/PM', 20: 'h:mm', 21: 'h:mm:ss', 22: 'yyyy-mm-dd h:mm', 37: '#,##0;(#,##0)', 38: '#,##0;[Red](#,##0)', 39: '#,##0.00;(#,##0.00)', 40: '#,##0.00;[Red](#,##0.00)', 41: '_-* #,##0_-;-* #,##0_-;_-* "-"_-;_-@_-',
  42: '_-"₩"* #,##0_-;-"₩"* #,##0_-;_-"₩"* "-"_-;_-@_-', 43: '_-* #,##0.00_-;-* #,##0.00_-;_-* "-"??_-;_-@_-', 44: '_-"₩"* #,##0.00_-;-"₩"* #,##0.00_-;_-"₩"* "-"??_-;_-@_-', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0', 48: '##0.0E+0', 49: '@',
}

const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)))
/** 테마 색의 밝기 조절(HSL 기준) */
function tinted(hex: string, tint: number): string {
  if (!tint) return hex
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  let l = (max + min) / 2
  const d = max - min
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const h = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  l = tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs((h % 2) - 1))
  const [p, q, t] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x]
  return [p, q, t].map((value) => clamp((value + l - c / 2) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()
}

function parseXml(bytes: Uint8Array | undefined, name: string): Document {
  const doc = bytes ? new DOMParser().parseFromString(strFromU8(bytes).replace(/^\uFEFF/, ''), 'application/xml') : null
  if (!doc || doc.getElementsByTagName('parsererror').length > 0) throw new Error(tr("Excel 문서의 내용이 손상되었습니다: {0}", [name]))
  return doc
}

/** 규격이 정한 순서에 맞게 새 요소를 넣습니다. 순서가 틀리면 Excel이 파일을 복구하려 합니다. */
function ensure(root: Element, name: string, order: string[]): Element {
  const found = child(root, name)
  if (found) return found
  const doc = root.ownerDocument
  const node = doc.createElementNS(root.namespaceURI, root.prefix ? `${root.prefix}:${name}` : name)
  const rank = order.indexOf(name)
  const next = children(root).find((item) => order.indexOf(item.localName === 'AlternateContent' ? 'controls' : item.localName) > rank)
  root.insertBefore(node, next ?? null)
  return node
}
const make = (parent: Element, name: string, attributes: Record<string, string | number> = {}): Element => {
  const node = parent.ownerDocument.createElementNS(parent.namespaceURI, parent.prefix ? `${parent.prefix}:${name}` : name)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value))
  return node
}

export class SheetPart {
  readonly root: Element
  private data: Element
  private rows = new Map<number, Element>()
  private cells = new Map<number, Map<number, Element>>()
  private plain = false
  constructor(readonly book: XlsxBook, public name: string, readonly path: string, readonly doc: Document) {
    this.root = doc.documentElement
    this.data = child(this.root, 'sheetData') ?? ensure(this.root, 'sheetData', ORDER)
    let nextRow = 0
    for (const row of children(this.data, 'row')) {
      const index = row.hasAttribute('r') ? Number(row.getAttribute('r')) - 1 : nextRow
      row.setAttribute('r', String(index + 1))
      nextRow = index + 1
      this.rows.set(index, row)
      const map = new Map<number, Element>()
      let nextColumn = 0
      for (const cell of children(row, 'c')) {
        const column = parseCell(cell.getAttribute('r') ?? '')?.column ?? nextColumn
        nextColumn = column + 1
        map.set(column, cell)
      }
      this.cells.set(index, map)
    }
  }

  touch() {
    this.book.touch(this.path)
  }
  get hidden(): boolean {
    return this.book.sheetNode(this.path)?.getAttribute('state')?.includes('idden') ?? false
  }
  get locked(): boolean {
    return isTrue(child(this.root, 'sheetProtection')?.getAttribute('sheet') ?? null)
  }

  /** 내용이나 서식이 있는 범위 */
  used(): Range {
    let [bottom, right] = [0, 0]
    for (const [row, map] of this.cells) for (const column of map.keys()) {
      if (row > bottom) bottom = row
      if (column > right) right = column
    }
    for (const merge of this.merges()) [bottom, right] = [Math.max(bottom, merge.bottom), Math.max(right, merge.right)]
    return { top: 0, left: 0, bottom, right }
  }
  /** 값이 있는 범위 */
  filled(): Range | null {
    let result: Range | null = null
    for (const [row, map] of this.cells) for (const [column, cell] of map) {
      if (this.read(cell).type === 'empty' && !child(cell, 'f')) continue
      result = result ? { top: Math.min(result.top, row), left: Math.min(result.left, column), bottom: Math.max(result.bottom, row), right: Math.max(result.right, column) } : { top: row, left: column, bottom: row, right: column }
    }
    return result
  }
  *each(): Generator<{ row: number; column: number; cell: Element }> {
    for (const [row, map] of this.cells) for (const [column, cell] of map) yield { row, column, cell }
  }

  cell(row: number, column: number): Element | undefined {
    return this.cells.get(row)?.get(column)
  }
  private read(cell: Element | undefined): CellValue {
    if (!cell) return { type: 'empty', value: null }
    const type = cell.getAttribute('t') ?? 'n'
    const raw = child(cell, 'v')?.textContent ?? null
    if (type === 'inlineStr') return { type: 'text', value: this.book.richText(child(cell, 'is')) }
    if (raw === null) return { type: 'empty', value: null }
    if (type === 's') return { type: 'text', value: this.book.sharedString(Number(raw)) }
    if (type === 'str') return { type: 'text', value: raw }
    if (type === 'b') return { type: 'boolean', value: raw === '1' }
    if (type === 'e') return { type: 'error', value: raw }
    if (type === 'd') return { type: 'text', value: raw }
    return raw === '' ? { type: 'empty', value: null } : { type: 'number', value: Number(raw) }
  }
  /** 파일에 저장된 값. 수식이면 마지막 계산 결과입니다. */
  value(row: number, column: number): CellValue {
    return this.read(this.cell(row, column))
  }
  formula(row: number, column: number): string | null {
    const node = child(this.cell(row, column), 'f')
    if (!node) return null
    if (node.getAttribute('t') === 'shared' && !node.textContent) {
      const master = this.sharedMaster(node.getAttribute('si') ?? '')
      return master ? moveFormula(master.text, row - master.row, column - master.column) : null
    }
    return node.textContent || null
  }
  private masters: Map<string, { row: number; column: number; text: string }> | null = null
  private sharedMaster(id: string) {
    if (!this.masters) {
      this.masters = new Map()
      for (const { row, column, cell } of this.each()) {
        const node = child(cell, 'f')
        if (node?.getAttribute('t') === 'shared' && node.textContent) this.masters.set(node.getAttribute('si') ?? '', { row, column, text: node.textContent })
      }
    }
    return this.masters.get(id)
  }
  /** 여러 셀이 나눠 쓰는 수식을 각자의 수식으로 풉니다. 한 셀을 고쳐도 다른 셀이 깨지지 않게 합니다. */
  private unshare(): void {
    if (this.plain) return
    const list: { node: Element; text: string | null }[] = []
    for (const { row, column, cell } of this.each()) {
      const node = child(cell, 'f')
      if (node?.getAttribute('t') === 'shared') list.push({ node, text: this.formula(row, column) })
    }
    for (const { node, text } of list) {
      if (text === null) continue
      for (const name of ['t', 'si', 'ref']) node.removeAttribute(name)
      node.textContent = text
    }
    this.masters = null
    this.plain = true
  }
  isArray(row: number, column: number): boolean {
    return this.arrays().some((range) => inside(range, row, column))
  }
  private arrayList: Range[] | null = null
  arrays(): Range[] {
    return (this.arrayList ??= [...this.each()].flatMap(({ cell }) => {
      const node = child(cell, 'f')
      const range = node && ['array', 'dataTable'].includes(node.getAttribute('t') ?? '') ? parseRange(node.getAttribute('ref') ?? '') : null
      return range ? [range] : []
    }))
  }

  private lastRow = -1
  private rowNode(row: number): Element {
    const known = this.rows.get(row)
    if (known) return known
    const node = make(this.data, 'row', { r: row + 1 })
    let next: Element | null = null
    let best = Infinity
    if (this.lastRow < 0) for (const index of this.rows.keys()) this.lastRow = Math.max(this.lastRow, index)
    if (row > this.lastRow) this.lastRow = row
    else for (const [index, item] of this.rows) if (index > row && index < best) [best, next] = [index, item]
    this.data.insertBefore(node, next)
    this.rows.set(row, node)
    this.cells.set(row, new Map())
    return node
  }
  private cellNode(row: number, column: number): Element {
    const known = this.cell(row, column)
    if (known) return known
    const line = this.rowNode(row)
    const map = this.cells.get(row)!
    const node = make(line, 'c', { r: cellName(row, column) })
    // 새 셀은 행이나 열에 정해 둔 서식을 물려받습니다.
    const inherited = line.getAttribute('customFormat') === '1' ? line.getAttribute('s') : this.columnNode(column)?.getAttribute('style')
    if (inherited && inherited !== '0') node.setAttribute('s', inherited)
    let next: Element | null = null
    let best = Infinity
    for (const [index, item] of map) if (index > column && index < best) [best, next] = [index, item]
    line.insertBefore(node, next)
    line.removeAttribute('spans')
    map.set(column, node)
    return node
  }

  private guard(): void {
    if (this.locked) refuse(tr("보호된 시트입니다. 보호를 해제한 파일로 다시 시도해 주세요."))
  }

  set(row: number, column: number, input: CellInput): void {
    this.guard()
    const merge = this.merges().find((range) => inside(range, row, column))
    if (merge && (merge.top !== row || merge.left !== column)) refuse(tr("병합된 칸은 왼쪽 위 칸에만 입력할 수 있습니다."))
    if (this.isArray(row, column)) refuse(tr("배열 수식의 일부라 고칠 수 없습니다."))
    if (input.type === 'empty' && !this.cell(row, column)) return
    this.unshare()
    const node = this.cellNode(row, column)
    const hadFormula = Boolean(child(node, 'f'))
    for (const item of children(node)) if (['v', 'f', 'is'].includes(item.localName)) item.remove()
    for (const name of ['t', 'cm', 'vm']) node.removeAttribute(name)
    const put = (name: string, text: string) => {
      const item = make(node, name)
      item.textContent = text
      node.insertBefore(item, child(node, 'extLst') ?? null)
    }
    if (input.type === 'text') {
      node.setAttribute('t', 's')
      put('v', String(this.book.addString(input.value)))
    } else if (input.type === 'number') {
      put('v', String(input.value))
      if (input.format && this.book.style(this.styleId(row, column)).format === 'General') this.format({ top: row, left: column, bottom: row, right: column }, { format: input.format })
    } else if (input.type === 'boolean') {
      node.setAttribute('t', 'b')
      put('v', input.value ? '1' : '0')
    } else if (input.type === 'formula') put('f', toFileFormula(toShownFormula(input.value)))
    if (hadFormula || input.type === 'formula') this.book.formulasChanged()
    this.touch()
  }
  /** 사람이 친 글자를 해석해 넣습니다. */
  type(row: number, column: number, raw: string): void {
    this.set(row, column, parseInput(raw, { textFormat: this.book.style(this.styleId(row, column)).format === '@', date1904: this.book.date1904 }))
  }
  /** 수식의 계산 결과를 적습니다. null이면 비워서 Excel이 열 때 계산하게 합니다. */
  cache(row: number, column: number, result: CellValue | null): void {
    const node = this.cell(row, column)
    if (!node || !child(node, 'f')) return
    child(node, 'v')?.remove()
    node.removeAttribute('t')
    if (!result || result.type === 'empty') return
    const item = make(node, 'v')
    item.textContent = result.type === 'boolean' ? (result.value ? '1' : '0') : String(result.value)
    if (result.type !== 'number') node.setAttribute('t', result.type === 'text' ? 'str' : result.type === 'boolean' ? 'b' : 'e')
    child(node, 'f')!.after(item)
  }

  // ---------- 서식 ----------
  styleId(row: number, column: number): number {
    const own = this.cell(row, column)?.getAttribute('s')
    if (own) return Number(own)
    if (this.cell(row, column)) return 0
    const line = this.rows.get(row)
    if (line?.getAttribute('customFormat') === '1') return Number(line.getAttribute('s') ?? 0)
    return Number(this.columnNode(column)?.getAttribute('style') ?? 0)
  }
  format(range: Range, patch: StylePatch): void {
    this.guard()
    if ((range.bottom - range.top + 1) * (range.right - range.left + 1) > 200_000) refuse(tr("한 번에 바꾸기에는 범위가 너무 큽니다."))
    for (let row = range.top; row <= range.bottom; row += 1) {
      for (let column = range.left; column <= range.right; column += 1) {
        const id = this.book.derive(this.styleId(row, column), patch)
        this.cellNode(row, column).setAttribute('s', String(id))
      }
    }
    this.touch()
  }
  /** 범위 바깥 테두리와 안쪽 선 */
  outline(range: Range, kind: 'all' | 'outer' | 'none', style: 'thin' | 'medium' = 'thin'): void {
    for (let row = range.top; row <= range.bottom; row += 1) {
      for (let column = range.left; column <= range.right; column += 1) {
        const at = { top: row, left: column, bottom: row, right: column }
        if (kind !== 'outer') {
          const value = kind === 'all' ? style : null
          this.format(at, { borders: { left: value, right: value, top: value, bottom: value } })
        } else {
          const borders: StylePatch['borders'] = {}
          if (row === range.top) borders.top = style
          if (row === range.bottom) borders.bottom = style
          if (column === range.left) borders.left = style
          if (column === range.right) borders.right = style
          if (Object.keys(borders).length > 0) this.format(at, { borders })
        }
      }
    }
  }

  copyStyle(fromRow: number, fromColumn: number, row: number, column: number): void {
    const id = this.styleId(fromRow, fromColumn)
    if (id !== this.styleId(row, column)) this.cellNode(row, column).setAttribute('s', String(id))
    this.touch()
  }
  moved = moveFormula

  // ---------- 병합 ----------
  merges(): Range[] {
    return children(child(this.root, 'mergeCells'), 'mergeCell').flatMap((node) => parseRange(node.getAttribute('ref') ?? '') ?? [])
  }
  private writeMerges(list: Range[]): void {
    const holder = child(this.root, 'mergeCells')
    if (list.length === 0) holder?.remove()
    else {
      const node = holder ?? ensure(this.root, 'mergeCells', ORDER)
      node.replaceChildren(...list.map((range) => make(node, 'mergeCell', { ref: rangeName(range) })))
      node.setAttribute('count', String(list.length))
    }
    this.touch()
  }
  /** 왼쪽 위가 아닌 칸에 값이 있으면 지워지므로, 먼저 몇 개인지 알려 줍니다. */
  mergeLoss(range: Range): number {
    let count = 0
    for (const { row, column, cell } of this.each()) if (inside(range, row, column) && (row !== range.top || column !== range.left) && (this.read(cell).type !== 'empty' || child(cell, 'f'))) count += 1
    return count
  }
  merge(range: Range): void {
    this.guard()
    if (range.top === range.bottom && range.left === range.right) refuse(tr("두 칸 이상을 골라 주세요."))
    if (this.arrays().some((item) => intersects(item, range)) || this.tables().some((item) => intersects(item, range))) refuse(tr("표나 배열 수식이 있는 곳은 병합할 수 없습니다."))
    const rest = this.merges().filter((item) => !contains(range, item))
    if (rest.some((item) => intersects(item, range))) refuse(tr("일부만 겹치는 병합이 있습니다. 먼저 병합을 풀어 주세요."))
    for (let row = range.top; row <= range.bottom; row += 1) for (let column = range.left; column <= range.right; column += 1) if (row !== range.top || column !== range.left) this.set(row, column, { type: 'empty' })
    this.writeMerges([...rest, range])
  }
  unmerge(range: Range): number {
    this.guard()
    const all = this.merges()
    const rest = all.filter((item) => !intersects(item, range))
    if (rest.length !== all.length) this.writeMerges(rest)
    return all.length - rest.length
  }

  // ---------- 크기 ----------
  private columnNode(column: number): Element | undefined {
    return children(child(this.root, 'cols'), 'col').find((node) => Number(node.getAttribute('min')) - 1 <= column && column <= Number(node.getAttribute('max')) - 1)
  }
  columnWidth(column: number): number {
    const node = this.columnNode(column)
    if (node && isTrue(node.getAttribute('hidden'))) return 0
    const format = child(this.root, 'sheetFormatPr')
    return Number(node?.getAttribute('width') ?? format?.getAttribute('defaultColWidth') ?? Number(format?.getAttribute('baseColWidth') ?? 8) + 0.71)
  }
  rowHeight(row: number): { height: number; fixed: boolean; hidden: boolean } {
    const node = this.rows.get(row)
    const base = Number(child(this.root, 'sheetFormatPr')?.getAttribute('defaultRowHeight') ?? 15)
    return { height: Number(node?.getAttribute('ht') ?? base), fixed: node?.hasAttribute('ht') ?? false, hidden: isTrue(node?.getAttribute('hidden') ?? null) }
  }
  setColumnWidth(column: number, width: number): void {
    this.guard()
    const holder = ensure(this.root, 'cols', ORDER)
    const node = this.columnNode(column)
    const value = String(Math.max(0, Math.min(255, Math.round(width * 100) / 100)))
    if (!node) {
      const next = children(holder, 'col').find((item) => Number(item.getAttribute('min')) - 1 > column)
      holder.insertBefore(make(holder, 'col', { min: column + 1, max: column + 1, width: value, customWidth: 1 }), next ?? null)
    } else {
      // 여러 열을 묶은 설정이면 나눠서 이 열만 바꿉니다.
      const [min, max] = [Number(node.getAttribute('min')), Number(node.getAttribute('max'))]
      const piece = (from: number, to: number) => {
        const copy = node.cloneNode(true) as Element
        copy.setAttribute('min', String(from))
        copy.setAttribute('max', String(to))
        return copy
      }
      const own = piece(column + 1, column + 1)
      own.setAttribute('width', value)
      own.setAttribute('customWidth', '1')
      if (min <= column) holder.insertBefore(piece(min, column), node)
      holder.insertBefore(own, node)
      if (max > column + 1) holder.insertBefore(piece(column + 2, max), node)
      node.remove()
    }
    this.touch()
  }

  // ---------- 필터 ----------
  filter(): { range: Range; columns: Map<number, string[]> } | null {
    const node = child(this.root, 'autoFilter')
    const range = parseRange(node?.getAttribute('ref') ?? '')
    if (!node || !range) return null
    const columns = new Map<number, string[]>()
    for (const item of children(node, 'filterColumn')) {
      const filters = child(item, 'filters')
      columns.set(range.left + Number(item.getAttribute('colId')), [...children(filters, 'filter').map((value) => value.getAttribute('val') ?? ''), ...(isTrue(filters?.getAttribute('blank') ?? null) ? [''] : [])])
    }
    return { range, columns }
  }
  /** shown: 열 번호 → 남길 표시값. 빈 문자열은 빈칸입니다. */
  setFilter(range: Range, shown: Map<number, string[]>, display: (row: number, column: number) => string): number {
    this.guard()
    if (this.tables().some((item) => intersects(item, range))) refuse(tr("Excel 표 안의 필터는 여기서 바꿀 수 없습니다."))
    const before = this.filter()
    if (before) this.showRows(before.range)
    const node = child(this.root, 'autoFilter') ?? ensure(this.root, 'autoFilter', ORDER)
    node.replaceChildren()
    for (const item of children(this.root, 'sortState')) item.remove()
    node.setAttribute('ref', rangeName(range))
    for (const [column, values] of [...shown].sort(([a], [b]) => a - b)) {
      const holder = make(node, 'filterColumn', { colId: column - range.left })
      const filters = make(holder, 'filters', values.includes('') ? { blank: 1 } : {})
      for (const value of values) if (value !== '') filters.appendChild(make(filters, 'filter', { val: value }))
      holder.appendChild(filters)
      node.appendChild(holder)
    }
    let visible = 0
    const sets = [...shown].map(([column, values]) => [column, new Set(values)] as const)
    for (let row = range.top + 1; row <= range.bottom; row += 1) {
      const keep = sets.every(([column, values]) => values.has(display(row, column)))
      if (keep) visible += 1
      else this.rowNode(row).setAttribute('hidden', '1')
    }
    this.book.setName('_xlnm._FilterDatabase', this, `${quoteSheet(this.name)}!${absoluteName(range)}`, true)
    this.touch()
    return visible
  }
  private showRows(range: Range): void {
    for (let row = range.top + 1; row <= range.bottom; row += 1) this.rows.get(row)?.removeAttribute('hidden')
  }
  clearFilter(): void {
    this.guard()
    const current = this.filter()
    if (!current) return
    this.showRows(current.range)
    child(this.root, 'autoFilter')?.remove()
    this.book.setName('_xlnm._FilterDatabase', this, null)
    this.touch()
  }

  // ---------- 정렬과 중복 제거 ----------
  tables(): Range[] {
    return this.book.related(this.path, 'table').flatMap((path) => parseRange(this.book.xml(path).documentElement.getAttribute('ref') ?? '') ?? [])
  }
  private rearrangeable(range: Range): void {
    this.guard()
    if (this.merges().some((item) => intersects(item, range))) refuse(tr("병합된 칸이 있는 범위는 정렬하거나 줄일 수 없습니다. 병합을 먼저 풀어 주세요."))
    if (this.arrays().some((item) => intersects(item, range))) refuse(tr("배열 수식이 있는 범위는 정렬하거나 줄일 수 없습니다."))
    if (this.book.related(this.path, 'comments').length > 0) refuse(tr("메모가 있는 시트는 메모가 다른 줄에 남을 수 있어 정렬하거나 줄일 수 없습니다."))
    for (let row = range.top; row <= range.bottom; row += 1) if (isTrue(this.rows.get(row)?.getAttribute('hidden') ?? null)) refuse(tr("숨겨진 줄이 있습니다. 필터를 풀거나 숨기기를 취소한 뒤 다시 시도해 주세요."))
  }
  /** order[i] = 새 i번째 줄에 올 원래 줄. 줄 수보다 짧으면 남는 줄은 비웁니다. */
  private rearrange(range: Range, order: number[]): void {
    this.unshare()
    const taken = new Map<number, Map<number, Element>>()
    for (let row = range.top; row <= range.bottom; row += 1) {
      const line = new Map<number, Element>()
      for (let column = range.left; column <= range.right; column += 1) {
        const node = this.cell(row, column)
        if (!node) continue
        line.set(column, node)
        node.remove()
        this.cells.get(row)!.delete(column)
      }
      taken.set(row, line)
    }
    order.forEach((source, index) => {
      const row = range.top + index
      for (const [column, node] of taken.get(source)!) {
        const line = this.rowNode(row)
        const map = this.cells.get(row)!
        node.setAttribute('r', cellName(row, column))
        const formula = child(node, 'f')
        if (formula?.textContent) formula.textContent = moveFormula(formula.textContent, row - source, 0)
        let next: Element | null = null
        let best = Infinity
        for (const [at, item] of map) if (at > column && at < best) [best, next] = [at, item]
        line.insertBefore(node, next)
        map.set(column, node)
      }
    })
    this.book.formulasChanged()
    this.touch()
  }
  sort(range: Range, keys: { column: number; descending: boolean }[], value: (row: number, column: number) => CellValue): void {
    this.rearrangeable(range)
    const rank = { number: 0, text: 1, boolean: 2, error: 3, empty: 4 }
    const collator = new Intl.Collator('ko', { sensitivity: 'base', numeric: false })
    const rows = Array.from({ length: range.bottom - range.top + 1 }, (_, index) => range.top + index)
    const values = new Map(rows.map((row) => [row, keys.map((key) => value(row, key.column))]))
    const order = [...rows].sort((a, b) => {
      for (let index = 0; index < keys.length; index += 1) {
        const [x, y] = [values.get(a)![index], values.get(b)![index]]
        // 빈칸은 오름·내림차순과 관계없이 끝에 둡니다.
        if (x.type === 'empty' || y.type === 'empty') {
          if (x.type !== y.type) return x.type === 'empty' ? 1 : -1
          continue
        }
        const result = x.type !== y.type ? rank[x.type] - rank[y.type] : x.type === 'text' ? collator.compare(String(x.value), String(y.value)) : Number(x.value) - Number(y.value) || 0
        if (result !== 0) return keys[index].descending ? -result : result
      }
      return a - b
    })
    this.rearrange(range, order)
  }
  /** 고른 열의 값이 모두 같은 줄은 첫 줄만 남깁니다. */
  removeDuplicates(range: Range, columns: number[], value: (row: number, column: number) => CellValue): number {
    this.rearrangeable(range)
    const seen = new Set<string>()
    const keep: number[] = []
    for (let row = range.top; row <= range.bottom; row += 1) {
      const key = JSON.stringify(columns.map((column) => {
        const item = value(row, column)
        return [item.type, typeof item.value === 'string' ? item.value.toLowerCase() : item.value]
      }))
      if (seen.has(key)) continue
      seen.add(key)
      keep.push(row)
    }
    const removed = range.bottom - range.top + 1 - keep.length
    if (removed > 0) this.rearrange(range, keep)
    return removed
  }

  // ---------- 행·열 ----------
  restructure(change: Structure): void {
    this.guard()
    const { book } = this
    if (this.tables().length > 0 || book.related(this.path, 'pivotTable').length > 0) refuse(tr("Excel 표나 피벗이 있는 시트는 줄과 칸을 넣거나 지울 수 없습니다. 원본 구조가 깨질 수 있습니다."))
    if (book.related(this.path, 'comments').length > 0) refuse(tr("메모가 있는 시트는 줄과 칸을 넣거나 지울 수 없습니다. 메모 위치가 어긋날 수 있습니다."))
    const cut = (item: Range) => change.axis === 'row' ? item.top < change.at + (change.remove ? change.count : 0) && item.bottom >= change.at && !(change.remove && item.top >= change.at && item.bottom < change.at + change.count) && (change.remove || item.top < change.at) : item.left < change.at + (change.remove ? change.count : 0) && item.right >= change.at && !(change.remove && item.left >= change.at && item.right < change.at + change.count) && (change.remove || item.left < change.at)
    if (this.arrays().some(cut)) refuse(tr("배열 수식을 가로지르는 줄이나 칸은 바꿀 수 없습니다."))
    for (const sheet of book.sheets) sheet.unshare()

    // 셀 위치
    const oldRows = [...this.rows].sort(([a], [b]) => a - b)
    const oldCells = this.cells
    this.lastRow = -1
    this.arrayList = null
    this.rows = new Map()
    this.cells = new Map()
    for (const [row, node] of oldRows) {
      const nextRow = change.axis === 'row' ? moveIndex(row, change) : row
      if (nextRow === null) {
        node.remove()
        continue
      }
      node.setAttribute('r', String(nextRow + 1))
      node.removeAttribute('spans')
      const map = new Map<number, Element>()
      for (const [column, cell] of oldCells.get(row) ?? []) {
        const nextColumn = change.axis === 'column' ? moveIndex(column, change) : column
        if (nextColumn === null) {
          cell.remove()
          continue
        }
        cell.setAttribute('r', cellName(nextRow, nextColumn))
        const formula = child(cell, 'f')
        const span = parseRange(formula?.getAttribute('ref') ?? '')
        if (formula && span) formula.setAttribute('ref', rangeName(moveRange(span, change) ?? span))
        map.set(nextColumn, cell)
      }
      this.rows.set(nextRow, node)
      this.cells.set(nextRow, map)
    }
    if (change.axis === 'column') this.moveColumns(change)
    if (!change.remove) this.inherit(change)

    // 시트 안의 범위
    this.writeMerges(this.merges().flatMap((range) => {
      const next = moveRange(range, change)
      return next && (next.top !== next.bottom || next.left !== next.right) ? [next] : []
    }))
    const ranges = (node: Element, name: string) => {
      const next = (node.getAttribute(name) ?? '').split(/\s+/).flatMap((item) => {
        const range = parseRange(item)
        if (!range) return item ? [item] : []
        const moved = moveRange(range, change)
        return moved ? [rangeName(moved)] : []
      })
      if (next.length === 0) node.remove()
      else node.setAttribute(name, next.join(' '))
    }
    for (const node of children(this.root, 'conditionalFormatting')) ranges(node, 'sqref')
    for (const node of children(child(this.root, 'dataValidations'), 'dataValidation')) ranges(node, 'sqref')
    const validations = child(this.root, 'dataValidations')
    if (validations && children(validations).length === 0) validations.remove()
    else validations?.setAttribute('count', String(children(validations).length))
    for (const node of children(child(this.root, 'hyperlinks'), 'hyperlink')) ranges(node, 'ref')
    if (child(this.root, 'hyperlinks') && children(child(this.root, 'hyperlinks')).length === 0) child(this.root, 'hyperlinks')!.remove()
    for (const name of ['autoFilter', 'sortState']) for (const node of children(this.root, name)) ranges(node, 'ref')
    for (const node of children(child(this.root, 'ignoredErrors'), 'ignoredError')) ranges(node, 'sqref')
    for (const node of children(child(this.root, 'protectedRanges'), 'protectedRange')) ranges(node, 'sqref')
    for (const view of children(child(this.root, 'sheetViews'), 'sheetView')) {
      for (const node of children(view, 'selection')) {
        node.setAttribute('sqref', 'A1')
        node.setAttribute('activeCell', 'A1')
      }
    }
    const breaks = child(this.root, change.axis === 'row' ? 'rowBreaks' : 'colBreaks')
    for (const node of children(breaks, 'brk')) {
      const next = moveIndex(Number(node.getAttribute('id')), change)
      if (next === null || next <= 0) node.remove()
      else node.setAttribute('id', String(next))
    }
    if (breaks) {
      const count = String(children(breaks, 'brk').length)
      breaks.setAttribute('count', count)
      if (breaks.hasAttribute('manualBreakCount')) breaks.setAttribute('manualBreakCount', String(children(breaks, 'brk').filter((node) => isTrue(node.getAttribute('man'))).length))
    }
    // 그림과 차트의 위치
    for (const path of book.related(this.path, 'drawing')) {
      for (const anchor of children(book.xml(path).documentElement)) {
        if (anchor.getAttribute('editAs') === 'absolute') continue
        for (const corner of [child(anchor, 'from'), child(anchor, 'to')]) {
          const node = child(corner, change.axis === 'row' ? 'row' : 'col')
          if (!node) continue
          const index = Number(node.textContent)
          node.textContent = String(moveIndex(index, change) ?? change.at)
        }
      }
      book.touch(path)
    }
    child(this.root, 'dimension')?.setAttribute('ref', rangeName(this.used()))
    book.rewriteFormulas((formula, owner) => restructureFormula(formula, this.name, owner === this, change), change, this)
    this.touch()
    book.formulasChanged()
  }
  /** 새로 넣은 줄·칸은 바로 앞의 서식을 물려받습니다(값은 비움). */
  private inherit(change: Structure): void {
    if (change.at === 0) return
    if (change.axis === 'row') {
      const source = this.cells.get(change.at - 1)
      const line = this.rows.get(change.at - 1)
      if (!source || !line) return
      for (let row = change.at; row < change.at + change.count; row += 1) {
        const node = this.rowNode(row)
        for (const name of ['ht', 'customHeight', 's', 'customFormat']) if (line.hasAttribute(name)) node.setAttribute(name, line.getAttribute(name)!)
        for (const [column, cell] of source) if (cell.hasAttribute('s')) this.cellNode(row, column).setAttribute('s', cell.getAttribute('s')!)
      }
    } else {
      for (const [row, map] of this.cells) {
        const style = map.get(change.at - 1)?.getAttribute('s')
        if (style) for (let column = change.at; column < change.at + change.count; column += 1) this.cellNode(row, column).setAttribute('s', style)
      }
    }
  }
  private moveColumns(change: Structure): void {
    const holder = child(this.root, 'cols')
    for (const node of children(holder, 'col')) {
      const next = moveRange({ top: 0, bottom: 0, left: Number(node.getAttribute('min')) - 1, right: Number(node.getAttribute('max')) - 1 }, change)
      if (!next) node.remove()
      else {
        node.setAttribute('min', String(next.left + 1))
        node.setAttribute('max', String(Math.min(16_384, next.right + 1)))
      }
    }
    if (holder && children(holder).length === 0) holder.remove()
  }

  // ---------- 인쇄 ----------
  print(): PrintSetup {
    const setup = child(this.root, 'pageSetup')
    const margins = child(this.root, 'pageMargins')
    const number = (name: string, fallback: number) => Number(margins?.getAttribute(name) ?? fallback)
    const fit = isTrue(child(child(this.root, 'sheetPr'), 'pageSetUpPr')?.getAttribute('fitToPage') ?? null)
    const text = child(this.root, 'headerFooter')
    const list = (name: string) => children(child(this.root, name), 'brk').map((node) => Number(node.getAttribute('id')))
    const local = (name: string) => (this.book.name(name, this) ?? '').split(',').map((item) => item.slice(item.lastIndexOf('!') + 1).replace(/\$/g, '')).join(',')
    return {
      area: local('_xlnm.Print_Area'), titleRows: local('_xlnm.Print_Titles').split(',').find((item) => /^\d+:\d+$/.test(item)) ?? '',
      landscape: setup?.getAttribute('orientation') === 'landscape', paper: Number(setup?.getAttribute('paperSize') ?? 9), scale: Number(setup?.getAttribute('scale') ?? 100),
      fitWidth: fit && setup?.getAttribute('fitToWidth') !== '0',
      margins: { left: number('left', 0.7), right: number('right', 0.7), top: number('top', 0.75), bottom: number('bottom', 0.75) },
      header: child(text, 'oddHeader')?.textContent ?? '', footer: child(text, 'oddFooter')?.textContent ?? '',
      centered: isTrue(child(this.root, 'printOptions')?.getAttribute('horizontalCentered') ?? null), rowBreaks: list('rowBreaks'), columnBreaks: list('colBreaks'),
    }
  }
  setPrint(next: { area?: string; landscape?: boolean; fitWidth?: boolean; titleRows?: string; paper?: number }): void {
    this.guard()
    if (next.area !== undefined) {
      const ranges = next.area.split(',').map((item) => item.trim()).filter(Boolean).map((item) => parseRange(item) ?? refuse(tr("인쇄 영역은 A1:F40처럼 적어 주세요.")))
      this.book.setName('_xlnm.Print_Area', this, ranges.length > 0 ? ranges.map((range) => `${quoteSheet(this.name)}!${absoluteName(range)}`).join(',') : null)
    }
    if (next.titleRows !== undefined) {
      const match = /^(\d+)(?::(\d+))?$/.exec(next.titleRows.trim())
      if (next.titleRows.trim() && !match) refuse(tr("반복할 줄은 1 또는 1:2처럼 적어 주세요."))
      const columns = (this.book.name('_xlnm.Print_Titles', this) ?? '').split(',').filter((item) => /\$[A-Z]+:\$[A-Z]+$/.test(item))
      const parts = [...columns, ...(match ? [`${quoteSheet(this.name)}!$${match[1]}:$${match[2] ?? match[1]}`] : [])]
      this.book.setName('_xlnm.Print_Titles', this, parts.length > 0 ? parts.join(',') : null)
    }
    const setup = () => {
      if (!child(this.root, 'pageMargins')) for (const [name, value] of Object.entries({ left: 0.7, right: 0.7, top: 0.75, bottom: 0.75, header: 0.3, footer: 0.3 })) ensure(this.root, 'pageMargins', ORDER).setAttribute(name, String(value))
      const node = ensure(this.root, 'pageSetup', ORDER)
      // 프린터 전용 설정이 남아 있으면 방향을 덮어쓰므로 연결을 끊습니다.
      node.removeAttributeNS(REL, 'id')
      return node
    }
    if (next.landscape !== undefined) setup().setAttribute('orientation', next.landscape ? 'landscape' : 'portrait')
    if (next.paper !== undefined) setup().setAttribute('paperSize', String(next.paper))
    if (next.fitWidth !== undefined) {
      const node = setup()
      const properties = ensure(this.root, 'sheetPr', ORDER)
      const flag = child(properties, 'pageSetUpPr') ?? properties.appendChild(make(properties, 'pageSetUpPr'))
      if (next.fitWidth) {
        flag.setAttribute('fitToPage', '1')
        node.setAttribute('fitToWidth', '1')
        node.setAttribute('fitToHeight', '0')
      } else flag.removeAttribute('fitToPage')
    }
    this.touch()
  }
}

type Relation = { id: string; type: string; target: string; external: boolean }

export class XlsxBook {
  private docs = new Map<string, Document>()
  private dirty = new Set<string>()
  private strings: string[] = []
  private stringIndex = new Map<string, number>()
  private styleCache = new Map<number, CellStyle>()
  private derived = new Map<string, number>()
  private theme: string[] = []
  sheets: SheetPart[] = []
  date1904 = false
  recalculate = false

  private constructor(private files: Record<string, Uint8Array>) {}

  static open(bytes: Uint8Array): XlsxBook {
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error(tr("암호가 걸렸거나 예전 형식(.doc, .xls, .ppt)인 문서입니다. 암호를 풀고 .docx, .xlsx, .pptx로 저장한 파일을 사용해 주세요."))
    let files: Record<string, Uint8Array>
    try {
      let total = 0
      files = unzipSync(bytes, { filter: (file) => {
        total += file.originalSize
        if (total > 400 * 1024 * 1024) throw new Error('too large')
        return true
      } })
    } catch {
      throw new Error(tr("Excel 문서(.xlsx)가 아니거나 내용이 손상되었습니다."))
    }
    const book = new XlsxBook(files)
    book.load()
    return book
  }

  private load(): void {
    if (!this.files['xl/workbook.xml']) throw new Error(tr("Excel 문서(.xlsx)가 아니거나 내용이 손상되었습니다."))
    const root = this.xml('xl/workbook.xml').documentElement
    this.date1904 = isTrue(child(root, 'workbookPr')?.getAttribute('date1904') ?? null)
    if (this.files['xl/sharedStrings.xml']) {
      this.strings = children(this.xml('xl/sharedStrings.xml').documentElement, 'si').map((node) => this.richText(node))
      children(this.xml('xl/sharedStrings.xml').documentElement, 'si').forEach((node, index) => {
        // 부분 서식이 있는 문자열은 새 셀에 다시 쓰지 않습니다.
        if (!child(node, 'r') && !this.stringIndex.has(this.strings[index])) this.stringIndex.set(this.strings[index], index)
      })
    }
    const themePath = Object.keys(this.files).find((name) => /^xl\/theme\/theme\d*\.xml$/.test(name))
    if (themePath) {
      const scheme = Array.from(this.xml(themePath).getElementsByTagName('*')).find((node) => node.localName === 'clrScheme')
      const colors = children(scheme).map((node) => {
        const color = node.firstElementChild
        return (color?.getAttribute('lastClr') ?? color?.getAttribute('val') ?? '000000').toUpperCase()
      })
      // 테마 번호는 밝은 색·어두운 색의 순서가 파일과 서로 바뀌어 있습니다.
      this.theme = [colors[1], colors[0], colors[3], colors[2], ...colors.slice(4)]
    }
    const relations = this.relations('xl/workbook.xml')
    for (const node of children(child(root, 'sheets'), 'sheet')) {
      const target = relations.find((item) => item.id === node.getAttributeNS(REL, 'id'))
      // 차트 시트 등은 건드리지 않고 그대로 둡니다.
      if (!target || !/\/worksheet$/.test(target.type) || !this.files[target.target]) continue
      this.sheets.push(new SheetPart(this, node.getAttribute('name') ?? 'Sheet', target.target, this.xml(target.target)))
    }
    if (this.sheets.length === 0) throw new Error(tr("편집할 수 있는 시트가 없습니다."))
  }

  // ---------- 묶음 ----------
  xml(path: string): Document {
    let doc = this.docs.get(path)
    if (!doc) {
      doc = parseXml(this.files[path], path)
      this.docs.set(path, doc)
    }
    return doc
  }
  touch(path: string): void {
    this.dirty.add(path)
  }
  get changedParts(): string[] {
    return [...this.dirty]
  }
  private relationPath = (path: string) => path.replace(/([^/]+)$/, '_rels/$1.rels')
  relations(path: string): Relation[] {
    const file = this.relationPath(path)
    if (!this.files[file]) return []
    const folder = path.split('/').slice(0, -1)
    return children(this.xml(file).documentElement, 'Relationship').map((node) => {
      const target = node.getAttribute('Target') ?? ''
      const parts = target.startsWith('/') ? [] : [...folder]
      for (const step of target.replace(/^\//, '').split('/')) {
        if (step === '..') parts.pop()
        else if (step !== '.') parts.push(step)
      }
      return { id: node.getAttribute('Id') ?? '', type: node.getAttribute('Type') ?? '', target: parts.join('/'), external: node.getAttribute('TargetMode') === 'External' }
    })
  }
  related(path: string, kind: string): string[] {
    return this.relations(path).filter((item) => !item.external && item.type.endsWith(`/${kind}`) && this.files[item.target]).map((item) => item.target)
  }
  sheetNode(path: string): Element | undefined {
    const id = this.relations('xl/workbook.xml').find((item) => item.target === path)?.id
    return children(child(this.xml('xl/workbook.xml').documentElement, 'sheets'), 'sheet').find((node) => node.getAttributeNS(REL, 'id') === id)
  }

  // ---------- 문자열 ----------
  richText(node: Element | null | undefined): string {
    if (!node) return ''
    return Array.from(node.getElementsByTagName('*')).filter((item) => item.localName === 't' && item.parentElement?.localName !== 'rPh').map((item) => item.textContent ?? '').join('')
      .replace(/_x([0-9A-Fa-f]{4})_/g, (_, code: string) => String.fromCharCode(parseInt(code, 16)))
  }
  sharedString(index: number): string {
    return this.strings[index] ?? ''
  }
  addString(value: string): number {
    const known = this.stringIndex.get(value)
    if (known !== undefined) return known
    const path = 'xl/sharedStrings.xml'
    if (!this.files[path]) {
      this.files[path] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<sst xmlns="${MAIN}"></sst>`)
      this.addPart(path, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml', 'sharedStrings', 'sharedStrings.xml')
    }
    const root = this.xml(path).documentElement
    const item = make(root, 'si')
    const text = make(item, 't')
    // XML에 쓸 수 없는 제어 문자는 뺍니다.
    // eslint-disable-next-line no-control-regex
    const safe = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    text.textContent = safe
    if (/^\s|\s$|\n|\s{2}/.test(safe)) text.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve')
    item.appendChild(text)
    root.appendChild(item)
    root.removeAttribute('count')
    root.removeAttribute('uniqueCount')
    this.strings.push(safe)
    this.stringIndex.set(value, this.strings.length - 1)
    this.touch(path)
    return this.strings.length - 1
  }
  private addPart(path: string, contentType: string, relation: string, target: string): string {
    const types = this.xml('[Content_Types].xml').documentElement
    types.appendChild(make(types, 'Override', { PartName: `/${path}`, ContentType: contentType }))
    this.touch('[Content_Types].xml')
    const file = 'xl/_rels/workbook.xml.rels'
    const root = this.xml(file).documentElement
    const ids = new Set(children(root).map((node) => node.getAttribute('Id')))
    let number = 1
    while (ids.has(`rId${number}`)) number += 1
    root.appendChild(make(root, 'Relationship', { Id: `rId${number}`, Type: `${REL}/${relation}`, Target: target }))
    this.touch(file)
    return `rId${number}`
  }

  // ---------- 서식 ----------
  private get styleRoot(): Element {
    if (!this.files['xl/styles.xml']) {
      this.files['xl/styles.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="${MAIN}"><fonts count="1"><font><sz val="11"/><name val="맑은 고딕"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs></styleSheet>`)
      this.addPart('xl/styles.xml', 'application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml', 'styles', 'styles.xml')
      this.touch('xl/styles.xml')
    }
    return this.xml('xl/styles.xml').documentElement
  }
  private color(node: Element | undefined): string | null {
    if (!node || isTrue(node.getAttribute('auto'))) return null
    const tint = Number(node.getAttribute('tint') ?? 0)
    const rgb = node.getAttribute('rgb')
    if (rgb) return tinted(rgb.slice(-6).toUpperCase(), tint)
    if (node.hasAttribute('theme')) return tinted(this.theme[Number(node.getAttribute('theme'))] ?? '000000', tint)
    const index = Number(node.getAttribute('indexed') ?? 64)
    const custom = children(child(child(this.styleRoot, 'colors'), 'indexedColors'), 'rgbColor')[index]?.getAttribute('rgb')
    return index >= 64 ? null : (custom?.slice(-6) ?? INDEXED[index] ?? null)
  }
  style(id: number): CellStyle {
    const known = this.styleCache.get(id)
    if (known) return known
    const root = this.styleRoot
    const xf = children(child(root, 'cellXfs'), 'xf')[id] ?? children(child(root, 'cellXfs'), 'xf')[0]
    const pick = (holder: string, name: string, attribute: string) => children(child(root, holder), name)[Number(xf?.getAttribute(attribute) ?? 0)]
    const font = pick('fonts', 'font', 'fontId')
    const flag = (name: string) => {
      const node = child(font, name)
      return Boolean(node) && !['0', 'false', 'none'].includes(node!.getAttribute('val') ?? '1')
    }
    const pattern = child(pick('fills', 'fill', 'fillId'), 'patternFill')
    const border = pick('borders', 'border', 'borderId')
    const align = child(xf, 'alignment')
    const format = Number(xf?.getAttribute('numFmtId') ?? 0)
    const borders: CellStyle['borders'] = {}
    for (const edge of ['left', 'right', 'top', 'bottom'] as const) {
      const node = child(border, edge) ?? child(border, edge === 'left' ? 'start' : edge === 'right' ? 'end' : edge)
      const style = node?.getAttribute('style')
      if (style && style !== 'none') borders[edge] = { style, color: this.color(child(node, 'color')) }
    }
    const result: CellStyle = {
      font: { name: child(font, 'name')?.getAttribute('val') ?? '맑은 고딕', size: Number(child(font, 'sz')?.getAttribute('val') ?? 11), bold: flag('b'), italic: flag('i'), underline: flag('u'), strike: flag('strike'), color: this.color(child(font, 'color')) },
      fill: pattern && !['none', null].includes(pattern.getAttribute('patternType')) ? (this.color(child(pattern, 'fgColor')) ?? (pattern.getAttribute('patternType') === 'gray125' ? 'F0F0F0' : null)) : null,
      borders,
      align: { horizontal: align?.getAttribute('horizontal') ?? null, vertical: align?.getAttribute('vertical') ?? 'bottom', wrap: isTrue(align?.getAttribute('wrapText') ?? null), indent: Number(align?.getAttribute('indent') ?? 0), rotation: Number(align?.getAttribute('textRotation') ?? 0) },
      format: children(child(root, 'numFmts'), 'numFmt').find((node) => Number(node.getAttribute('numFmtId')) === format)?.getAttribute('formatCode') ?? BUILTIN_FORMATS[format] ?? 'General',
    }
    this.styleCache.set(id, result)
    return result
  }
  /** 기존 서식을 바탕으로 일부만 바꾼 서식을 만듭니다. 기존 서식은 고치지 않으므로 다른 셀에 번지지 않습니다. */
  derive(id: number, patch: StylePatch): number {
    const key = `${id}|${JSON.stringify(patch)}`
    const known = this.derived.get(key)
    if (known !== undefined) return known
    const root = this.styleRoot
    const list = child(root, 'cellXfs')!
    const source = children(list, 'xf')[id] ?? children(list, 'xf')[0]
    const xf = source.cloneNode(true) as Element
    const append = (holder: string, name: string, attribute: string, change: (node: Element) => void, flag: string) => {
      const parent = ensure(root, holder, STYLE_ORDER)
      const node = (children(parent, name)[Number(xf.getAttribute(attribute) ?? 0)]?.cloneNode(true) as Element | undefined) ?? make(parent, name)
      change(node)
      const text = new XMLSerializer().serializeToString(node)
      let index = children(parent, name).findIndex((item) => new XMLSerializer().serializeToString(item) === text)
      if (index < 0) {
        parent.appendChild(node)
        index = children(parent, name).length - 1
        parent.setAttribute('count', String(index + 1))
      }
      xf.setAttribute(attribute, String(index))
      xf.setAttribute(flag, '1')
    }
    const FONT = ['b', 'i', 'strike', 'condense', 'extend', 'outline', 'shadow', 'u', 'vertAlign', 'sz', 'color', 'name', 'family', 'charset', 'scheme']
    if (['bold', 'italic', 'underline', 'size', 'color'].some((name) => name in patch)) {
      append('fonts', 'font', 'fontId', (node) => {
        const toggle = (name: string, on: boolean | undefined) => {
          if (on === undefined) return
          child(node, name)?.remove()
          if (on) ensure(node, name, FONT)
        }
        toggle('b', patch.bold)
        toggle('i', patch.italic)
        toggle('u', patch.underline)
        if (patch.size) ensure(node, 'sz', FONT).setAttribute('val', String(patch.size))
        if (patch.color !== undefined) {
          child(node, 'color')?.remove()
          if (patch.color) ensure(node, 'color', FONT).setAttribute('rgb', `FF${patch.color.replace('#', '').toUpperCase()}`)
        }
      }, 'applyFont')
    }
    if (patch.fill !== undefined) {
      append('fills', 'fill', 'fillId', (node) => {
        const pattern = make(node, 'patternFill', { patternType: patch.fill ? 'solid' : 'none' })
        if (patch.fill) pattern.append(make(pattern, 'fgColor', { rgb: `FF${patch.fill.replace('#', '').toUpperCase()}` }), make(pattern, 'bgColor', { indexed: 64 }))
        node.replaceChildren(pattern)
      }, 'applyFill')
    }
    if (patch.borders) {
      append('borders', 'border', 'borderId', (node) => {
        for (const [edge, style] of Object.entries(patch.borders!)) {
          const side = ensure(node, edge, ['start', 'end', 'left', 'right', 'top', 'bottom', 'diagonal', 'vertical', 'horizontal'])
          side.replaceChildren()
          side.removeAttribute('style')
          if (style) {
            side.setAttribute('style', style)
            side.appendChild(make(side, 'color', { auto: 1 }))
          }
        }
      }, 'applyBorder')
    }
    if (patch.format !== undefined) {
      const builtin = Object.entries(BUILTIN_FORMATS).find(([number, code]) => code === patch.format && ![14, 22, 41, 42, 43, 44].includes(Number(number)))?.[0]
      let number = builtin
      if (number === undefined) {
        const holder = ensure(root, 'numFmts', STYLE_ORDER)
        const same = children(holder, 'numFmt').find((node) => node.getAttribute('formatCode') === patch.format)
        number = same?.getAttribute('numFmtId') ?? String(Math.max(163, ...children(holder, 'numFmt').map((node) => Number(node.getAttribute('numFmtId')))) + 1)
        if (!same) holder.appendChild(make(holder, 'numFmt', { numFmtId: number, formatCode: patch.format }))
        holder.setAttribute('count', String(children(holder, 'numFmt').length))
      }
      xf.setAttribute('numFmtId', number)
      xf.setAttribute('applyNumberFormat', '1')
    }
    if (patch.horizontal !== undefined || patch.vertical !== undefined || patch.wrap !== undefined) {
      const node = child(xf, 'alignment') ?? xf.insertBefore(make(xf, 'alignment'), xf.firstElementChild)
      if (patch.horizontal !== undefined) {
        if (patch.horizontal) node.setAttribute('horizontal', patch.horizontal)
        else node.removeAttribute('horizontal')
      }
      if (patch.vertical !== undefined) node.setAttribute('vertical', patch.vertical)
      if (patch.wrap !== undefined) {
        if (patch.wrap) node.setAttribute('wrapText', '1')
        else node.removeAttribute('wrapText')
      }
      xf.setAttribute('applyAlignment', '1')
    }
    const text = new XMLSerializer().serializeToString(xf)
    let index = children(list, 'xf').findIndex((node) => new XMLSerializer().serializeToString(node) === text)
    if (index < 0) {
      list.appendChild(xf)
      index = children(list, 'xf').length - 1
      list.setAttribute('count', String(index + 1))
    }
    this.derived.set(key, index)
    this.touch('xl/styles.xml')
    return index
  }

  // ---------- 이름 ----------
  private nameNodes(): Element[] {
    return children(child(this.xml('xl/workbook.xml').documentElement, 'definedNames'), 'definedName')
  }
  /** 통합 문서 안에서의 시트 차례(숨은 차트 시트 포함) */
  private position(sheet: SheetPart): number {
    const node = this.sheetNode(sheet.path)
    return node ? children(node.parentElement, 'sheet').indexOf(node) : -1
  }
  name(name: string, sheet: SheetPart | null): string | null {
    const local = sheet ? String(this.position(sheet)) : null
    return this.nameNodes().find((node) => node.getAttribute('name') === name && node.getAttribute('localSheetId') === local)?.textContent ?? null
  }
  names(): { name: string; text: string; sheet: number | null }[] {
    return this.nameNodes().map((node) => ({ name: node.getAttribute('name') ?? '', text: node.textContent ?? '', sheet: node.hasAttribute('localSheetId') ? Number(node.getAttribute('localSheetId')) : null }))
  }
  setName(name: string, sheet: SheetPart, text: string | null, hidden = false): void {
    const root = this.xml('xl/workbook.xml').documentElement
    const local = String(this.position(sheet))
    const found = this.nameNodes().find((node) => node.getAttribute('name') === name && node.getAttribute('localSheetId') === local)
    if (text === null) {
      found?.remove()
      const holder = child(root, 'definedNames')
      if (holder && children(holder).length === 0) holder.remove()
    } else if (found) found.textContent = text
    else {
      const holder = ensure(root, 'definedNames', ['fileVersion', 'fileSharing', 'workbookPr', 'workbookProtection', 'bookViews', 'sheets', 'functionGroups', 'externalReferences', 'definedNames', 'calcPr', 'oleSize', 'customWorkbookViews', 'pivotCaches', 'smartTagPr', 'smartTagTypes', 'webPublishing', 'fileRecoveryPr', 'webPublishObjects', 'extLst'])
      const node = make(holder, 'definedName', { name, localSheetId: local, ...(hidden ? { hidden: 1 } : {}) })
      node.textContent = text
      // Excel은 이름순으로 적습니다.
      const next = children(holder, 'definedName').find((item) => (item.getAttribute('name') ?? '').toLowerCase() > name.toLowerCase())
      holder.insertBefore(node, next ?? null)
    }
    this.touch('xl/workbook.xml')
  }

  formulasChanged(): void {
    this.recalculate = true
  }
  /** 셀, 조건부 서식, 유효성 검사, 이름, 차트에 있는 수식을 모두 훑습니다. */
  rewriteFormulas(change: (formula: string, owner: SheetPart | null) => string, structure?: Structure, moved?: SheetPart): void {
    const apply = (node: Element, owner: SheetPart | null, path: string) => {
      const before = node.textContent ?? ''
      const after = change(before, owner)
      if (after !== before) {
        node.textContent = after
        this.touch(path)
      }
    }
    for (const sheet of this.sheets) {
      for (const node of Array.from(sheet.root.getElementsByTagName('*'))) {
        if (['f', 'formula', 'formula1', 'formula2'].includes(node.localName) && node.textContent) apply(node, sheet, sheet.path)
        // 확장 영역(최신 조건부 서식, 스파크라인)의 적용 범위
        if (node.localName === 'sqref' && node.children.length === 0 && structure && sheet === moved) {
          const next = (node.textContent ?? '').split(/\s+/).flatMap((item) => {
            const range = parseRange(item)
            const result = range && moveRange(range, structure)
            return result ? [rangeName(result)] : []
          }).join(' ')
          if (next) node.textContent = next
        }
        if (node.localName === 'hyperlink' && node.hasAttribute('location')) {
          const before = node.getAttribute('location')!
          const after = change(before, sheet)
          if (after !== before && !after.includes('#REF!')) {
            node.setAttribute('location', after)
            this.touch(sheet.path)
          }
        }
      }
    }
    for (const node of this.nameNodes()) apply(node, null, 'xl/workbook.xml')
    for (const path of Object.keys(this.files)) {
      if (!/^xl\/charts\/chart[^/]*\.xml$/.test(path)) continue
      for (const node of Array.from(this.xml(path).getElementsByTagName('*'))) if (node.localName === 'f' && node.children.length === 0) apply(node, null, path)
    }
  }

  // ---------- 시트 ----------
  private checkName(name: string, except?: SheetPart): string {
    const value = name.trim()
    if (!value || value.length > 31 || /[\\/?*[\]:]/.test(value) || /^'|'$/.test(value)) refuse(tr("시트 이름은 31자 이하이고 \\ / ? * [ ] : 를 쓸 수 없습니다."))
    if (children(child(this.xml('xl/workbook.xml').documentElement, 'sheets'), 'sheet').some((node) => node.getAttribute('name')?.toLowerCase() === value.toLowerCase() && node.getAttribute('name') !== except?.name)) refuse(tr("같은 이름의 시트가 이미 있습니다."))
    return value
  }
  private structureLocked(): void {
    if (isTrue(child(this.xml('xl/workbook.xml').documentElement, 'workbookProtection')?.getAttribute('lockStructure') ?? null)) refuse(tr("시트 구성이 보호된 문서입니다."))
  }
  addSheet(name: string): SheetPart {
    this.structureLocked()
    const value = this.checkName(name)
    let number = 1
    while (this.files[`xl/worksheets/sheet${number}.xml`]) number += 1
    const path = `xl/worksheets/sheet${number}.xml`
    this.files[path] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="${MAIN}" xmlns:r="${REL}"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="16.5"/><sheetData/><pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/></worksheet>`)
    const id = this.addPart(path, 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml', 'worksheet', `worksheets/sheet${number}.xml`)
    const holder = child(this.xml('xl/workbook.xml').documentElement, 'sheets')!
    const node = make(holder, 'sheet', { name: value, sheetId: Math.max(0, ...children(holder, 'sheet').map((item) => Number(item.getAttribute('sheetId')))) + 1 })
    node.setAttributeNS(REL, 'r:id', id)
    holder.appendChild(node)
    const sheet = new SheetPart(this, value, path, this.xml(path))
    this.sheets.push(sheet)
    this.touch('xl/workbook.xml')
    this.touch(path)
    return sheet
  }
  renameSheet(sheet: SheetPart, name: string): void {
    this.structureLocked()
    const value = this.checkName(name, sheet)
    const before = sheet.name
    if (value === before) return
    this.sheetNode(sheet.path)!.setAttribute('name', value)
    sheet.name = value
    this.rewriteFormulas((formula) => renameInFormula(formula, before, value))
    this.touch('xl/workbook.xml')
    this.formulasChanged()
  }
  removeSheet(sheet: SheetPart): void {
    this.structureLocked()
    if (this.sheets.filter((item) => !item.hidden).length <= 1 && !sheet.hidden) refuse(tr("보이는 시트가 하나는 있어야 합니다."))
    if (this.related(sheet.path, 'pivotTable').length > 0) refuse(tr("피벗이 있는 시트는 지울 수 없습니다."))
    const users = new Set<string>()
    for (const other of this.sheets) if (other !== sheet) for (const node of Array.from(other.root.getElementsByTagName('*'))) if (['f', 'formula', 'formula1', 'formula2'].includes(node.localName) && mentionsSheet(node.textContent ?? '', sheet.name)) users.add(other.name)
    if (users.size > 0) refuse(tr("다른 시트({0})의 수식이 이 시트를 쓰고 있어 지울 수 없습니다.", [[...users].join(', ')]))
    const position = this.position(sheet)
    const root = this.xml('xl/workbook.xml').documentElement
    this.sheetNode(sheet.path)!.remove()
    for (const node of this.nameNodes()) {
      const local = node.getAttribute('localSheetId')
      if (local === String(position) || (local === null && mentionsSheet(node.textContent ?? '', sheet.name))) node.remove()
      else if (local !== null && Number(local) > position) node.setAttribute('localSheetId', String(Number(local) - 1))
    }
    const names = child(root, 'definedNames')
    if (names && children(names).length === 0) names.remove()
    for (const view of children(child(root, 'bookViews'), 'workbookView')) {
      for (const attribute of ['activeTab', 'firstSheet']) if (view.hasAttribute(attribute)) view.setAttribute(attribute, String(Math.max(0, Math.min(Number(view.getAttribute(attribute)) - (Number(view.getAttribute(attribute)) > position ? 1 : 0), children(child(root, 'sheets')).length - 1))))
    }
    // 이 시트만 쓰던 그림·차트까지 함께 뺍니다.
    const drop = (path: string) => {
      const own = this.relations(path).filter((item) => !item.external).map((item) => item.target)
      for (const file of [path, this.relationPath(path)]) {
        delete this.files[file]
        this.docs.delete(file)
        this.dirty.delete(file)
      }
      for (const node of children(this.xml('[Content_Types].xml').documentElement, 'Override')) if (node.getAttribute('PartName') === `/${path}`) node.remove()
      for (const target of own) {
        const used = Object.keys(this.files).filter((file) => file.endsWith('.rels')).some((file) => this.relations(file.replace('_rels/', '').replace(/\.rels$/, '')).some((item) => item.target === target))
        if (!used && this.files[target]) drop(target)
      }
    }
    const relation = children(this.xml('xl/_rels/workbook.xml.rels').documentElement).find((node) => this.relations('xl/workbook.xml').find((item) => item.id === node.getAttribute('Id'))?.target === sheet.path)
    relation?.remove()
    drop(sheet.path)
    this.sheets = this.sheets.filter((item) => item !== sheet)
    this.touch('[Content_Types].xml')
    this.touch('xl/_rels/workbook.xml.rels')
    this.touch('xl/workbook.xml')
    this.formulasChanged()
  }

  /** 되돌리기용 복사본. 바뀐 부분의 글자만 새로 만들고 나머지는 함께 씁니다. */
  snapshot(): { files: Record<string, Uint8Array>; dirty: string[]; recalculate: boolean } {
    const files = { ...this.files }
    for (const path of this.dirty) files[path] = this.serialize(path)
    return { files, dirty: [...this.dirty], recalculate: this.recalculate }
  }
  static restore(state: { files: Record<string, Uint8Array>; dirty: string[]; recalculate: boolean }): XlsxBook {
    const book = new XlsxBook({ ...state.files })
    book.load()
    state.dirty.forEach((path) => book.touch(path))
    book.recalculate = state.recalculate
    return book
  }
  part(path: string): Uint8Array | undefined {
    return this.files[path]
  }
  get paths(): string[] {
    return Object.keys(this.files)
  }
  private serialize(path: string): Uint8Array {
    const text = new XMLSerializer().serializeToString(this.xml(path)).replace(/^<\?xml[^>]*\?>\s*/, '')
    return strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${text}`)
  }

  /** 바뀐 부분만 다시 써서 묶습니다. */
  save(): Uint8Array {
    if (this.recalculate) {
      const root = this.xml('xl/workbook.xml').documentElement
      const node = ensure(root, 'calcPr', ['fileVersion', 'fileSharing', 'workbookPr', 'workbookProtection', 'bookViews', 'sheets', 'functionGroups', 'externalReferences', 'definedNames', 'calcPr', 'oleSize', 'customWorkbookViews', 'pivotCaches', 'extLst'])
      node.setAttribute('fullCalcOnLoad', '1')
      this.touch('xl/workbook.xml')
      // 계산 순서 기록은 수식이 바뀌면 틀려지므로 지웁니다. Excel이 새로 만듭니다.
      if (this.files['xl/calcChain.xml']) {
        delete this.files['xl/calcChain.xml']
        for (const item of children(this.xml('[Content_Types].xml').documentElement, 'Override')) if (item.getAttribute('PartName') === '/xl/calcChain.xml') item.remove()
        for (const item of children(this.xml('xl/_rels/workbook.xml.rels').documentElement)) if (/\/calcChain$/.test(item.getAttribute('Type') ?? '')) item.remove()
        this.touch('[Content_Types].xml')
        this.touch('xl/_rels/workbook.xml.rels')
      }
    }
    for (const path of this.dirty) this.files[path] = this.serialize(path)
    const output: Zippable = {}
    const names = Object.keys(this.files)
    for (const name of ['[Content_Types].xml', ...names.filter((item) => item !== '[Content_Types].xml')]) output[name] = [this.files[name], { level: /\.(png|jpe?g|gif)$/i.test(name) ? 0 : 6 }]
    return zipSync(output)
  }
}

/** 수식이 쓰는 주소 목록. 어떤 셀이 바뀌면 어떤 수식이 영향을 받는지 볼 때 씁니다. */
export function referencesOf(formula: string): { sheet: string | null; range: Range }[] {
  const list: { sheet: string | null; range: Range }[] = []
  mapReferences(formula, (reference) => {
    const to = reference.to ?? reference.from
    list.push({
      sheet: reference.sheet,
      range: {
        top: reference.kind === 'columns' ? 0 : Math.min(reference.from.row, to.row), bottom: reference.kind === 'columns' ? 1_048_575 : Math.max(reference.from.row, to.row),
        left: reference.kind === 'rows' ? 0 : Math.min(reference.from.column, to.column), right: reference.kind === 'rows' ? 16_383 : Math.max(reference.from.column, to.column),
      },
    })
    return undefined
  })
  return list
}
export { columnIndex }
