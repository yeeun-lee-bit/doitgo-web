import { extraFunctions } from './functions'
import { inside, mapNames, type Range } from './refs'
import { referencesOf, type SheetPart, type XlsxBook, type CellValue } from './workbook'

/**
 * 수식 계산. Excel과 계산 결과가 같은 함수만 믿습니다.
 * 파일을 열 때 저장돼 있던 결과와 먼저 견줘 보고, 다르게 계산되는 수식은 값을 바꾸지 않고 Excel에 맡깁니다.
 */
type Parser = { parse(formula: string, position: { row: number; col: number; sheet: string }): unknown }
type ParserClass = new (config: {
  functions?: Record<string, unknown>
  onCell: (at: { sheet?: string; row: number; col: number }) => unknown
  onRange: (at: { sheet?: string; from: { row: number; col: number }; to: { row: number; col: number } }) => unknown[][]
}) => Parser
const VOLATILE = /\b(NOW|TODAY|RAND|RANDBETWEEN|OFFSET|INDIRECT|CELL|INFO)\s*\(/i
const MAX_RANGE = 400_000
const AREA = String.raw`(?:(?:'[^']+'|[\w.\u3131-\uD79D]+)!)?\$?[A-Za-z]{1,3}\$?\d+:\$?[A-Za-z]{1,3}\$?\d+`
/** (B2:B6="총무")*1 처럼 범위를 통째로 셈하는 수식. 계산기가 첫 칸만 보므로 직접 계산하지 않습니다. */
const ARRAY_MATH = new RegExp(`[=<>+\\-*/&^]\\s*${AREA}|${AREA}\\s*[=<>+\\-*/&^]`)
/** 계산기가 모르는 함수나 내부 오류. Excel의 오류값이 아닙니다. */
const UNKNOWN = new Set(['#NAME?', '#ERROR!'])
const hasFormula = (cell: Element | undefined) => {
  for (let node = cell?.firstElementChild; node; node = node.nextElementSibling) if (node.localName === 'f') return true
  return false
}

export async function loadParser(): Promise<ParserClass> {
  const module = (await import('fast-formula-parser')) as unknown as { default?: ParserClass } & ParserClass
  return module.default ?? module
}

export type Computed = CellValue & { trusted: boolean }

export class Calculator {
  private parser: Parser
  private memo = new Map<string, Computed>()
  private running = new Set<string>()
  /** 우리 계산이 Excel의 저장값과 다른 수식 */
  private distrusted = new Set<string>()
  private baseline = new Map<string, CellValue>()
  private uncertain = false

  constructor(private book: XlsxBook, private Parser: ParserClass, known?: Set<string>) {
    const at = (sheet: string | undefined) => this.sheet(sheet)
    const { FormulaError } = Parser as unknown as { FormulaError: Parameters<typeof extraFunctions>[0] }
    this.parser = new Parser({
      functions: extraFunctions(FormulaError),
      onCell: ({ sheet, row, col }) => this.plain(at(sheet), row - 1, col - 1),
      onRange: ({ sheet, from, to }) => {
        const part = at(sheet)
        const used = part.used()
        const [bottom, right] = [Math.min(to.row - 1, Math.max(used.bottom, from.row - 1)), Math.min(to.col - 1, Math.max(used.right, from.col - 1))]
        if ((bottom - from.row + 2) * (right - from.col + 2) > MAX_RANGE) throw new Error('range too large')
        return Array.from({ length: bottom - from.row + 2 }, (_, r) => Array.from({ length: right - from.col + 2 }, (_, c) => this.plain(part, from.row - 1 + r, from.col - 1 + c)))
      },
    })
    if (known) {
      this.distrusted = new Set(known)
      return
    }
    for (const sheet of book.sheets) {
      for (const { row, column, cell } of sheet.each()) {
        if (!hasFormula(cell)) continue
        this.baseline.set(this.key(sheet, row, column), sheet.value(row, column))
      }
    }
    // 저장값이 있는 수식만 견줄 수 있습니다. 처음 상태에서 한 번에 확인합니다.
    for (const sheet of book.sheets) {
      for (const { row, column } of sheet.each()) {
        const key = this.key(sheet, row, column)
        const saved = this.baseline.get(key)
        if (!saved || saved.type === 'empty') continue
        const formula = sheet.formula(row, column) ?? ''
        if (VOLATILE.test(formula) || sheet.isArray(row, column) || !same(saved, this.value(sheet, row, column))) this.distrusted.add(key)
      }
    }
    this.memo.clear()
  }

  private key = (sheet: SheetPart, row: number, column: number) => `${sheet.path}|${row}|${column}`
  private sheet(name: string | undefined): SheetPart {
    const found = this.book.sheets.find((item) => item.name.toLowerCase() === String(name).toLowerCase())
    if (!found) throw new Error('sheet')
    return found
  }
  private plain(sheet: SheetPart, row: number, column: number): unknown {
    const result = this.value(sheet, row, column)
    if (!result.trusted) this.uncertain = true
    return result.type === 'error' ? this.error(String(result.value)) : result.value
  }
  private error(name: string): unknown {
    return new (this.Parser as unknown as { FormulaError: new (code: string) => unknown }).FormulaError(name)
  }

  private compute(sheet: SheetPart, row: number, column: number): Computed {
    const formula = sheet.formula(row, column)
    if (formula === null) return { ...sheet.value(row, column), trusted: false }
    if (ARRAY_MATH.test(formula.replace(/"(?:[^"]|"")*"/g, '""'))) return { type: 'empty', value: null, trusted: false }
    const before = this.uncertain
    this.uncertain = false
    let result: Computed
    try {
      // 한글 이름은 계산기가 읽지 못하므로 가리키는 곳으로 바꿔 넣습니다.
      const raw = this.parser.parse(mapNames(formula, (name) => this.named(name, sheet)), { row: row + 1, col: column + 1, sheet: sheet.name })
      result = { ...normalize(raw), trusted: !this.uncertain }
    } catch (error) {
      const code = (error as { sheetError?: string }).sheetError ?? (/^#[A-Z/0]+[!?]?$/.test(String((error as { error?: string }).error)) ? String((error as { error: string }).error) : null)
      result = code && !UNKNOWN.has(code) ? { type: 'error', value: code, trusted: !this.uncertain } : { type: 'empty', value: null, trusted: false }
    }
    this.uncertain = before
    return result
  }

  private named(name: string, sheet: SheetPart): string | undefined {
    const own = this.book.sheets.indexOf(sheet)
    const list = this.book.names().filter((item) => item.name.toLowerCase() === name.toLowerCase())
    const text = (list.find((item) => item.sheet === own) ?? list.find((item) => item.sheet === null))?.text
    return text && !text.includes('#REF!') ? (/^[^+\-*/^&=<>,(]+$/.test(text) ? text : `(${text})`) : undefined
  }

  /** 이 수식이 쓰는 다른 수식 셀 */
  private precedents(sheet: SheetPart, row: number, column: number): { sheet: SheetPart; row: number; column: number }[] {
    const formula = sheet.formula(row, column) ?? ''
    const list = referencesOf(formula)
    for (const { name, text } of this.book.names()) if (!name.startsWith('_xlnm') && formula.includes(name)) list.push(...referencesOf(text))
    return list.flatMap(({ sheet: name, range }) => {
      const part = name === null ? sheet : this.book.sheets.find((item) => item.name.toLowerCase() === name.toLowerCase())
      return part ? this.formulasIn(part, range) : []
    })
  }
  private index: Map<SheetPart, { row: number; column: number }[]> | null = null
  private formulasIn(sheet: SheetPart, range: Range) {
    this.index ??= new Map(this.book.sheets.map((item) => [item, [...item.each()].filter(({ cell }) => hasFormula(cell)).map(({ row, column }) => ({ row, column }))]))
    if (range.top === range.bottom && range.left === range.right) return hasFormula(sheet.cell(range.top, range.left)) ? [{ sheet, row: range.top, column: range.left }] : []
    return (this.index.get(sheet) ?? []).filter((item) => inside(range, item.row, item.column)).map((item) => ({ sheet, ...item }))
  }

  /** 셀의 현재 값. 수식이면 계산 결과입니다. */
  value(sheet: SheetPart, row: number, column: number): Computed {
    if (!hasFormula(sheet.cell(row, column))) return { ...sheet.value(row, column), trusted: true }
    const known = this.memo.get(this.key(sheet, row, column))
    if (known) return known
    // 계산기는 계산 도중에 다시 부를 수 없으므로, 앞선 수식부터 차례로 계산합니다.
    if (this.running.size > 0) return { ...sheet.value(row, column), trusted: false }
    const stack: { sheet: SheetPart; row: number; column: number; open: boolean }[] = [{ sheet, row, column, open: false }]
    const path = new Set<string>()
    while (stack.length > 0) {
      const item = stack[stack.length - 1]
      const key = this.key(item.sheet, item.row, item.column)
      if (this.memo.has(key)) {
        stack.pop()
        continue
      }
      if (!item.open) {
        item.open = true
        path.add(key)
        for (const next of this.precedents(item.sheet, item.row, item.column)) {
          const id = this.key(next.sheet, next.row, next.column)
          if (path.has(id) || this.memo.has(id)) continue // 서로 물고 물리는 수식은 저장값을 씁니다.
          stack.push({ ...next, open: false })
        }
        continue
      }
      this.running.add(key)
      let result = this.compute(item.sheet, item.row, item.column)
      this.running.delete(key)
      // 믿을 수 없는 수식은 파일에 저장된 값을 보여 주되, 확실하지 않다고 표시합니다.
      if (this.distrusted.has(key) || item.sheet.isArray(item.row, item.column) || (!result.trusted && result.type === 'empty')) result = { ...item.sheet.value(item.row, item.column), trusted: false }
      this.memo.set(key, result)
      path.delete(key)
      stack.pop()
    }
    return this.memo.get(this.key(sheet, row, column))!
  }

  /** 값을 고친 뒤 부릅니다. */
  invalidate(): void {
    this.index = null
    this.memo.clear()
  }
  /** 줄·시트 구성이 바뀌어 셀 위치가 달라졌을 때, 위치로 기억한 불신 목록을 옮길 수 없으므로 다시 확인합니다. */
  relocate(find: (path: string, row: number, column: number) => [number, number] | null): void {
    const next = new Set<string>()
    for (const key of this.distrusted) {
      const [path, row, column] = key.split('|')
      const at = find(path, Number(row), Number(column))
      if (at) next.add(`${path}|${at[0]}|${at[1]}`)
    }
    this.distrusted = next
    this.invalidate()
  }
  get doubts(): Set<string> {
    return new Set(this.distrusted)
  }
  doubt(sheet: SheetPart, row: number, column: number): void {
    this.distrusted.add(this.key(sheet, row, column))
  }
  get distrustedCount(): number {
    return this.distrusted.size
  }

  /**
   * 저장 직전에 수식 결과를 파일에 적습니다.
   * 확실한 결과는 새로 적고, 영향을 받았지만 계산할 수 없는 수식은 비워 Excel이 열 때 계산하게 합니다.
   */
  writeBack(affected: (sheet: SheetPart, row: number, column: number) => boolean): { updated: number; left: number } {
    let updated = 0
    let left = 0
    this.memo.clear()
    for (const sheet of this.book.sheets) {
      for (const { row, column, cell } of [...sheet.each()]) {
        if (!hasFormula(cell) || sheet.isArray(row, column)) continue
        const result = this.value(sheet, row, column)
        const saved = sheet.value(row, column)
        if (result.trusted) {
          if (!same(saved, result)) {
            sheet.cache(row, column, result)
            sheet.touch()
            updated += 1
          }
        } else if (affected(sheet, row, column)) {
          sheet.cache(row, column, null)
          sheet.touch()
          left += 1
        }
      }
    }
    return { updated, left }
  }
}

function normalize(raw: unknown): CellValue {
  const value = Array.isArray(raw) ? (Array.isArray(raw[0]) ? raw[0][0] : raw[0]) : raw
  if (value === null || value === undefined) return { type: 'number', value: 0 }
  if (typeof value === 'number') return Number.isFinite(value) ? { type: 'number', value } : { type: 'error', value: '#NUM!' }
  if (typeof value === 'boolean') return { type: 'boolean', value }
  if (typeof value === 'string') return { type: 'text', value }
  if (value instanceof Date) return { type: 'number', value: value.getTime() / 86_400_000 + 25_569 }
  const code = (value as { sheetError?: string; error?: string; name?: string }).sheetError ?? (value as { error?: string }).error ?? (value as { name?: string }).name ?? ''
  if (/^#[A-Z/0]+[!?]?$/.test(code) && !UNKNOWN.has(code)) return { type: 'error', value: code }
  throw new Error('unsupported')
}

function same(a: CellValue, b: CellValue): boolean {
  if (a.type === 'number' && b.type === 'number') {
    const [x, y] = [Number(a.value), Number(b.value)]
    return x === y || Math.abs(x - y) <= Math.max(1e-9, Math.abs(x) * 1e-9)
  }
  if (a.type === 'empty' && b.type === 'text') return b.value === ''
  return a.type === b.type && a.value === b.value
}
