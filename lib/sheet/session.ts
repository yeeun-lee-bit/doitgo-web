import { Calculator, loadParser, type Computed } from './calc'
import { displayText, loadFormats } from './display'
import { parseInput, type CellInput } from './input'
import { cellName, inside, intersects, moveIndex, parseRange, rangeName, toShownFormula, type Range, type Structure } from './refs'
import { referencesOf, SheetRefusal, XlsxBook, type SheetPart, type StylePatch } from './workbook'
import { decodeText, parseCsv, writeCsv } from '@/lib/convert/sheet'
import { tr } from '@/lib/i18n'

type State = ReturnType<XlsxBook['snapshot']> & { doubts: Set<string>; changed: Map<string, Set<string>>; everything: boolean; active: number }
export type SheetReport = { bytes: Uint8Array; notes: string[]; changedParts: string[]; keptParts: number }

/** 열려 있는 Excel 문서 하나. 화면과 시험이 같은 코드를 씁니다. */
export class SheetSession {
  active = 0
  private undoList: State[] = []
  private redoList: State[] = []
  /** 이용자가 고친 셀. 어떤 수식이 영향을 받는지 볼 때 씁니다. */
  private changed = new Map<string, Set<string>>()
  private everything = false

  private constructor(readonly name: string, private original: Uint8Array, private Parser: Awaited<ReturnType<typeof loadParser>>, public book: XlsxBook, public calc: Calculator) {}

  static async open(name: string, bytes: Uint8Array): Promise<SheetSession> {
    const [Parser] = await Promise.all([loadParser(), loadFormats()])
    const isCsv = /\.(csv|tsv|txt)$/i.test(name)
    const book = XlsxBook.open(isCsv ? await csvToXlsx(name, bytes) : bytes)
    const session = new SheetSession(name, bytes, Parser, book, new Calculator(book, Parser))
    session.active = Math.max(0, book.sheets.findIndex((sheet) => !sheet.hidden))
    return session
  }

  get sheet(): SheetPart {
    return this.book.sheets[this.active] ?? this.book.sheets[0]
  }
  get canUndo() {
    return this.undoList.length > 0
  }
  get canRedo() {
    return this.redoList.length > 0
  }
  private state(): State {
    return { ...this.book.snapshot(), doubts: this.calc.doubts, changed: new Map([...this.changed].map(([key, value]) => [key, new Set(value)])), everything: this.everything, active: this.active }
  }
  private restore(state: State): void {
    this.book = XlsxBook.restore(state)
    this.calc = new Calculator(this.book, this.Parser, state.doubts)
    this.changed = new Map([...state.changed].map(([key, value]) => [key, new Set(value)]))
    this.everything = state.everything
    this.active = Math.min(state.active, this.book.sheets.length - 1)
  }
  private step(from: State[], to: State[]): boolean {
    const state = from.pop()
    if (!state) return false
    to.push(this.state())
    this.restore(state)
    return true
  }
  undo() {
    return this.step(this.undoList, this.redoList)
  }
  redo() {
    return this.step(this.redoList, this.undoList)
  }

  /** 실패하면 처음 상태로 되돌립니다. 반쯤 적용된 상태가 남지 않습니다. */
  apply<T>(action: (sheet: SheetPart, book: XlsxBook) => T): T {
    const before = this.state()
    try {
      const result = action(this.sheet, this.book)
      this.calc.invalidate()
      this.undoList.push(before)
      this.undoList.splice(0, Math.max(0, this.undoList.length - 25))
      this.redoList = []
      return result
    } catch (error) {
      this.restore(before)
      throw error instanceof SheetRefusal ? error : new Error(tr("이 작업을 적용하지 못해 되돌렸습니다."), { cause: error })
    }
  }
  private mark(sheet: SheetPart, range: Range): void {
    if ((range.bottom - range.top + 1) * (range.right - range.left + 1) > 5000) {
      this.everything = true
      return
    }
    const set = this.changed.get(sheet.path) ?? new Set<string>()
    for (let row = range.top; row <= range.bottom; row += 1) for (let column = range.left; column <= range.right; column += 1) set.add(`${row},${column}`)
    this.changed.set(sheet.path, set)
  }

  value(row: number, column: number, sheet = this.sheet): Computed {
    return this.calc.value(sheet, row, column)
  }
  display(row: number, column: number, sheet = this.sheet): { text: string; color: string | null; value: Computed } {
    const value = this.value(row, column, sheet)
    // 여기서 계산할 수 없고 저장된 결과도 없는 수식입니다. 빈칸으로 오해하지 않게 표시합니다.
    if (!value.trusted && value.type === 'empty' && sheet.formula(row, column) !== null) return { text: tr("Excel에서 계산"), color: '888888', value }
    return { ...displayText(value, this.book.style(sheet.styleId(row, column)).format, this.book.date1904), value }
  }
  /** 입력 칸에 보일 원래 내용 */
  source(row: number, column: number, sheet = this.sheet): string {
    const formula = sheet.formula(row, column)
    if (formula !== null) return `=${toShownFormula(formula)}`
    const value = sheet.value(row, column)
    if (value.type === 'empty') return ''
    const format = this.book.style(sheet.styleId(row, column)).format
    if (value.type === 'number' && /[yd]/i.test(format.replace(/"[^"]*"|\[[^\]]*\]/g, '')) && !/general/i.test(format)) return displayText(value, Number(value.value) % 1 ? 'yyyy-mm-dd hh:mm:ss' : 'yyyy-mm-dd', this.book.date1904).text
    if (value.type === 'number') return String(Number(Number(value.value).toPrecision(15)))
    const text = value.type === 'boolean' ? (value.value ? 'TRUE' : 'FALSE') : String(value.value)
    // 숫자나 수식처럼 보이는 글자는 '를 붙여 그대로 다시 넣을 수 있게 합니다.
    return value.type === 'text' && format !== '@' && parseInput(text).type !== 'text' ? `'${text}` : text
  }

  type(row: number, column: number, raw: string): void {
    this.apply((sheet) => {
      sheet.type(row, column, raw)
      this.mark(sheet, { top: row, left: column, bottom: row, right: column })
    })
  }
  /** 표 모양 글자(다른 프로그램에서 복사한 것)를 붙입니다. */
  paste(row: number, column: number, text: string): Range {
    const rows = parseCsv(text.replace(/\r\n?/g, '\n').replace(/\n$/, ''), '\t')
    const range = { top: row, left: column, bottom: row + rows.length - 1, right: column + Math.max(...rows.map((line) => line.length)) - 1 }
    this.apply((sheet) => {
      rows.forEach((line, r) => line.forEach((value, c) => sheet.type(row + r, column + c, value)))
      this.mark(sheet, range)
    })
    return range
  }
  clear(range: Range): void {
    this.apply((sheet) => {
      const used = sheet.used()
      for (let row = range.top; row <= Math.min(range.bottom, used.bottom); row += 1) for (let column = range.left; column <= Math.min(range.right, used.right); column += 1) if (sheet.cell(row, column) && !sheet.merges().some((item) => inside(item, row, column) && (item.top !== row || item.left !== column))) sheet.set(row, column, { type: 'empty' })
      this.mark(sheet, range)
    })
  }
  /** 첫 칸의 내용과 서식을 범위 전체에 채웁니다. 수식의 상대 주소는 함께 움직입니다. */
  fill(range: Range, direction: 'down' | 'right'): void {
    this.apply((sheet) => {
      const input = (row: number, column: number): CellInput => {
        const formula = sheet.formula(row, column)
        if (formula !== null) return { type: 'formula', value: formula }
        const value = sheet.value(row, column)
        return value.type === 'number' ? { type: 'number', value: Number(value.value) } : value.type === 'boolean' ? { type: 'boolean', value: Boolean(value.value) } : value.type === 'empty' ? { type: 'empty' } : { type: 'text', value: String(value.value) }
      }
      for (let row = range.top + (direction === 'down' ? 1 : 0); row <= range.bottom; row += 1) {
        for (let column = range.left + (direction === 'right' ? 1 : 0); column <= range.right; column += 1) {
          const [r, c] = direction === 'down' ? [range.top, column] : [row, range.left]
          const source = input(r, c)
          sheet.set(row, column, source.type === 'formula' ? { type: 'formula', value: sheet.moved(source.value, row - r, column - c) } : source)
          sheet.copyStyle(r, c, row, column)
        }
      }
      this.mark(sheet, range)
    })
  }
  format(range: Range, patch: StylePatch): void {
    this.apply((sheet) => sheet.format(range, patch))
  }

  /** 머리글 한 줄과 그 아래 자료. 선택한 칸이 하나면 이어진 자료 범위를 찾습니다. */
  region(at: Range): Range {
    if (at.top !== at.bottom || at.left !== at.right) return at
    const { sheet } = this
    const has = (row: number, column: number) => row >= 0 && column >= 0 && (sheet.value(row, column).type !== 'empty' || sheet.formula(row, column) !== null)
    const range = { ...at }
    for (let grown = true; grown; ) {
      grown = false
      const line = (row: number) => Array.from({ length: range.right - range.left + 3 }, (_, index) => range.left - 1 + index).some((column) => has(row, column))
      const pole = (column: number) => Array.from({ length: range.bottom - range.top + 3 }, (_, index) => range.top - 1 + index).some((row) => has(row, column))
      if (range.top > 0 && line(range.top - 1)) [range.top, grown] = [range.top - 1, true]
      if (line(range.bottom + 1)) [range.bottom, grown] = [range.bottom + 1, true]
      if (range.left > 0 && pole(range.left - 1)) [range.left, grown] = [range.left - 1, true]
      if (pole(range.right + 1)) [range.right, grown] = [range.right + 1, true]
    }
    return range
  }
  headers(range: Range): { column: number; label: string }[] {
    return Array.from({ length: range.right - range.left + 1 }, (_, index) => ({ column: range.left + index, label: this.display(range.top, range.left + index).text || cellName(range.top, range.left + index).replace(/\d+$/, '') }))
  }
  private spreadDoubts(sheet: SheetPart, range: Range): void {
    // 줄이 섞이면 어느 수식이 불확실했는지 위치로 알 수 없으므로 같은 열을 모두 불확실로 봅니다.
    const columns = new Set([...this.calc.doubts].flatMap((key) => {
      const [path, row, column] = key.split('|')
      return path === sheet.path && inside(range, Number(row), Number(column)) ? [Number(column)] : []
    }))
    for (const column of columns) for (let row = range.top; row <= range.bottom; row += 1) if (sheet.formula(row, column) !== null) this.calc.doubt(sheet, row, column)
  }
  sort(range: Range, keys: { column: number; descending: boolean }[]): void {
    this.apply((sheet) => {
      const body = { ...range, top: range.top + 1 }
      this.spreadDoubts(sheet, body)
      sheet.sort(body, keys, (row, column) => this.value(row, column, sheet))
      this.mark(sheet, body)
    })
  }
  removeDuplicates(range: Range, columns: number[]): number {
    return this.apply((sheet) => {
      const body = { ...range, top: range.top + 1 }
      this.spreadDoubts(sheet, body)
      const removed = sheet.removeDuplicates(body, columns, (row, column) => this.value(row, column, sheet))
      this.mark(sheet, body)
      return removed
    })
  }
  filterValues(range: Range, column: number): string[] {
    const found = new Set<string>()
    for (let row = range.top + 1; row <= range.bottom; row += 1) found.add(this.display(row, column).text)
    return [...found].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }))
  }
  filter(range: Range, shown: Map<number, string[]>): number {
    return this.apply((sheet) => sheet.setFilter(range, shown, (row, column) => this.display(row, column, sheet).text))
  }
  clearFilter(): void {
    this.apply((sheet) => sheet.clearFilter())
  }

  restructure(change: Structure): void {
    this.apply((sheet) => {
      sheet.restructure(change)
      this.calc.relocate((path, row, column) => {
        if (path !== sheet.path) return [row, column]
        const next = moveIndex(change.axis === 'row' ? row : column, change)
        return next === null ? null : change.axis === 'row' ? [next, column] : [row, next]
      })
      this.everything = true
    })
  }

  /**
   * 다른 파일의 자료를 합칩니다.
   * append: 머리글이 같은 열끼리 맞춰 아래에 붙입니다. lookup: 기준 열의 값이 같은 줄에 새 열을 붙입니다.
   */
  combine(target: Range, other: SheetSession, source: Range, mode: 'append' | 'lookup', key?: { own: number; other: number }): { rows: number; columns: number; unmatched: number; repeated: number } {
    const clean = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
    const mine = this.headers(target)
    const theirs = other.headers(source)
    const names = theirs.map((item) => clean(item.label))
    if (new Set(names).size !== names.length) throw new SheetRefusal(tr("합칠 파일의 머리글에 같은 이름이 두 번 이상 있습니다."))
    const read = (row: number, column: number): { input: CellInput; format: string } => {
      const value = other.value(row, column)
      const format = other.book.style(other.sheet.styleId(row, column)).format
      const input: CellInput = value.type === 'number' ? { type: 'number', value: Number(value.value) + (other.book.date1904 !== this.book.date1904 && /[yd]/i.test(format) ? (other.book.date1904 ? 1462 : -1462) : 0) } : value.type === 'boolean' ? { type: 'boolean', value: Boolean(value.value) } : value.type === 'empty' ? { type: 'empty' } : { type: 'text', value: String(value.value) }
      return { input, format }
    }
    return this.apply((sheet) => {
      const put = (row: number, column: number, from: { row: number; column: number }) => {
        const { input, format } = read(from.row, from.column)
        if (input.type === 'empty') return
        sheet.set(row, column, input)
        if (format !== 'General' && this.book.style(sheet.styleId(row, column)).format === 'General') sheet.format({ top: row, left: column, bottom: row, right: column }, { format })
      }
      let right = target.right
      const newColumn = (label: string) => {
        right += 1
        const used = sheet.used()
        for (let row = target.top; row <= Math.min(used.bottom, target.bottom); row += 1) if (sheet.value(row, right).type !== 'empty') throw new SheetRefusal(tr("자료 오른쪽에 다른 내용이 있어 열을 더할 수 없습니다."))
        sheet.set(target.top, right, { type: 'text', value: label })
        sheet.copyStyle(target.top, target.right, target.top, right)
        return right
      }
      if (mode === 'append') {
        const count = source.bottom - source.top
        const below = { top: target.bottom + 1, left: target.left, bottom: target.bottom + count, right: target.right }
        for (let row = below.top; row <= below.bottom; row += 1) for (let column = below.left; column <= below.right; column += 1) if (sheet.value(row, column).type !== 'empty' || sheet.formula(row, column) !== null) throw new SheetRefusal(tr("자료 바로 아래에 다른 내용이 있어 붙일 수 없습니다."))
        if (sheet.merges().some((item) => intersects(item, below)) || sheet.tables().some((item) => intersects(item, target))) throw new SheetRefusal(tr("병합된 칸이나 Excel 표가 있어 자료를 붙일 수 없습니다."))
        const map = theirs.map((item, index) => ({ from: item.column, to: mine.find((own) => clean(own.label) === names[index])?.column ?? null, label: item.label }))
        if (!map.some((item) => item.to !== null)) throw new SheetRefusal(tr("두 자료에 같은 머리글이 하나도 없습니다."))
        const columns = map.map((item) => ({ from: item.from, to: item.to ?? newColumn(item.label) }))
        for (let index = 1; index <= count; index += 1) {
          for (const item of columns) {
            if (item.to <= target.right) sheet.copyStyle(target.bottom, item.to, target.bottom + index, item.to)
            put(target.bottom + index, item.to, { row: source.top + index, column: item.from })
          }
        }
        this.mark(sheet, { ...below, right })
        return { rows: count, columns: right - target.right, unmatched: 0, repeated: 0 }
      }
      if (!key) throw new SheetRefusal(tr("기준이 되는 열을 골라 주세요."))
      const index = new Map<string, number>()
      let repeated = 0
      for (let row = source.top + 1; row <= source.bottom; row += 1) {
        const id = clean(other.display(row, key.other).text)
        if (!id) continue
        if (index.has(id)) repeated += 1
        else index.set(id, row)
      }
      const additions = theirs.filter((item) => item.column !== key.other).map((item) => ({ from: item.column, to: newColumn(mine.some((own) => clean(own.label) === clean(item.label)) ? `${item.label} (2)` : item.label) }))
      let unmatched = 0
      let rows = 0
      for (let row = target.top + 1; row <= target.bottom; row += 1) {
        const found = index.get(clean(this.display(row, key.own, sheet).text))
        if (found === undefined) {
          unmatched += 1
          continue
        }
        rows += 1
        for (const item of additions) put(row, item.to, { row: found, column: item.from })
      }
      this.mark(sheet, { ...target, right })
      return { rows, columns: additions.length, unmatched, repeated }
    })
  }

  /** 고친 셀을 직접 또는 거쳐서 쓰는 수식 */
  private affected(): (sheet: SheetPart, row: number, column: number) => boolean {
    if (this.everything) return () => true
    const points = [...this.changed].flatMap(([path, set]) => [...set].map((item) => ({ path, row: Number(item.split(',')[0]), column: Number(item.split(',')[1]) })))
    const formulas = this.book.sheets.flatMap((sheet) => [...sheet.each()].flatMap(({ row, column }) => {
      const formula = sheet.formula(row, column)
      return formula === null ? [] : [{ sheet, row, column, references: referencesOf(formula).map((item) => ({ path: item.sheet === null ? sheet.path : this.book.sheets.find((other) => other.name.toLowerCase() === item.sheet!.toLowerCase())?.path, range: item.range })) }]
    }))
    if (formulas.length * (points.length + 1) > 20_000_000) return () => true
    const hit = new Set<string>()
    let front = points
    while (front.length > 0) {
      const next: typeof points = []
      for (const item of formulas) {
        const key = `${item.sheet.path}|${item.row}|${item.column}`
        if (hit.has(key) || !item.references.some((reference) => front.some((point) => point.path === reference.path && inside(reference.range, point.row, point.column)))) continue
        hit.add(key)
        next.push({ path: item.sheet.path, row: item.row, column: item.column })
      }
      front = next
    }
    const direct = new Set(points.map((point) => `${point.path}|${point.row}|${point.column}`))
    return (sheet, row, column) => hit.has(`${sheet.path}|${row}|${column}`) || direct.has(`${sheet.path}|${row}|${column}`)
  }

  /** 저장할 파일을 만들고, 다시 열어 화면의 내용과 모두 같은지 확인한 뒤에만 돌려줍니다. */
  save(): SheetReport {
    // 바꾼 것이 없으면 원본을 그대로 돌려줍니다.
    if (this.book.changedParts.length === 0 && !/\.(csv|tsv|txt)$/i.test(this.name)) return { bytes: this.original, notes: [], changedParts: [], keptParts: this.book.paths.length }
    const { left } = this.calc.writeBack(this.affected())
    const bytes = this.book.save()
    const again = XlsxBook.open(bytes)
    const fail = (where: string): never => {
      throw new Error(tr("저장한 파일을 다시 열어 비교했더니 내용이 달라 저장을 멈췄습니다: {0}", [where]))
    }
    if (again.sheets.map((sheet) => sheet.name).join('\u0001') !== this.book.sheets.map((sheet) => sheet.name).join('\u0001')) fail(tr("시트 목록"))
    this.book.sheets.forEach((sheet, index) => {
      const other = again.sheets[index]
      const seen = new Set<string>()
      for (const part of [sheet, other]) {
        for (const { row, column } of part.each()) {
          const key = `${row},${column}`
          if (seen.has(key)) continue
          seen.add(key)
          const [a, b] = [sheet.value(row, column), other.value(row, column)]
          if (a.type !== b.type || a.value !== b.value || sheet.formula(row, column) !== other.formula(row, column) || JSON.stringify(this.book.style(sheet.styleId(row, column))) !== JSON.stringify(again.style(other.styleId(row, column)))) fail(`${sheet.name}!${cellName(row, column)}`)
        }
      }
      if (sheet.merges().map(rangeName).join() !== other.merges().map(rangeName).join()) fail(`${sheet.name}: ${tr("병합")}`)
      if (JSON.stringify(sheet.print()) !== JSON.stringify(other.print())) fail(`${sheet.name}: ${tr("인쇄 설정")}`)
    })
    const changedParts = this.book.changedParts
    const notes: string[] = []
    if (left > 0) notes.push(tr("여기서 계산할 수 없는 수식 {0}개는 Excel에서 열 때 계산됩니다.", [left]))
    return { bytes, notes, changedParts, keptParts: this.book.paths.filter((path) => !changedParts.includes(path)).length }
  }
  /** 비정상 종료에 대비한 초안 */
  draft(): Uint8Array {
    return XlsxBook.restore(this.book.snapshot()).save()
  }
  get source0(): Uint8Array {
    return this.original
  }

  csv(): Uint8Array {
    const range = this.sheet.filled()
    if (!range) return writeCsv([])
    return writeCsv(Array.from({ length: range.bottom + 1 }, (_, row) => Array.from({ length: range.right + 1 }, (_, column) => this.display(row, column).text.trim())))
  }
}

/** CSV를 새 통합 문서로 엽니다. 앞자리 0과 긴 번호는 글자로 지킵니다. */
async function csvToXlsx(name: string, bytes: Uint8Array): Promise<Uint8Array> {
  const { text } = decodeText(bytes)
  const rows = parseCsv(text.replace(/^\uFEFF/, ''))
  const { writeXlsx } = await import('@/lib/convert/sheet')
  const title = name.replace(/\.[^.]+$/, '').replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet1'
  const book = XlsxBook.open(writeXlsx([{ name: title, rows: [['']], merges: [] }]))
  const [sheet] = book.sheets
  rows.forEach((line, row) => line.forEach((value, column) => {
    if (value !== '') sheet.set(row, column, value.startsWith('=') || value.startsWith("'") ? { type: 'text', value } : parseInput(value))
  }))
  return book.save()
}
export { parseRange }
