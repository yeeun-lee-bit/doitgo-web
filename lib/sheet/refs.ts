/** 셀 주소와 수식 안의 주소를 다룹니다. 행·열은 0부터 셉니다. */
export type Range = { top: number; left: number; bottom: number; right: number }
export const MAX_ROWS = 1_048_576
export const MAX_COLUMNS = 16_384

export const columnName = (index: number): string => (index < 26 ? '' : columnName(Math.floor(index / 26) - 1)) + String.fromCharCode(65 + (index % 26))
export const columnIndex = (name: string): number => [...name.toUpperCase()].reduce((sum, char) => sum * 26 + char.charCodeAt(0) - 64, 0) - 1
export const cellName = (row: number, column: number): string => `${columnName(column)}${row + 1}`
export const rangeName = (range: Range): string => {
  const [from, to] = [cellName(range.top, range.left), cellName(range.bottom, range.right)]
  return from === to ? from : `${from}:${to}`
}
export function parseCell(name: string): { row: number; column: number } | null {
  const match = /^\$?([A-Za-z]{1,3})\$?(\d{1,7})$/.exec(name.trim())
  if (!match) return null
  const [row, column] = [Number(match[2]) - 1, columnIndex(match[1])]
  return row >= 0 && row < MAX_ROWS && column < MAX_COLUMNS ? { row, column } : null
}
export function parseRange(name: string): Range | null {
  const [from, to] = name.split(':')
  const [a, b] = [parseCell(from), parseCell(to ?? from)]
  if (!a || !b) return null
  return { top: Math.min(a.row, b.row), left: Math.min(a.column, b.column), bottom: Math.max(a.row, b.row), right: Math.max(a.column, b.column) }
}
/** $A$1:$B$2 */
export const absoluteName = (range: Range): string => rangeName(range).split(':').map((item) => item.replace(/^([A-Z]+)(\d+)$/, (_, column: string, row: string) => `$${column}$${row}`)).join(':')
export const intersects = (a: Range, b: Range) => a.top <= b.bottom && b.top <= a.bottom && a.left <= b.right && b.left <= a.right
export const contains = (outer: Range, inner: Range) => outer.top <= inner.top && outer.left <= inner.left && outer.bottom >= inner.bottom && outer.right >= inner.right
export const inside = (range: Range, row: number, column: number) => row >= range.top && row <= range.bottom && column >= range.left && column <= range.right

export const quoteSheet = (name: string): string => (/^[A-Za-z_\u3131-\uD79D][\w.\u3131-\uD79D]*$/.test(name) && !parseCell(name) && !/^R\d*C\d*$/i.test(name) ? name : `'${name.replace(/'/g, "''")}'`)

type Reference = {
  sheet: string | null
  kind: 'cell' | 'rows' | 'columns'
  from: { row: number; column: number; rowFixed: boolean; columnFixed: boolean }
  to: { row: number; column: number; rowFixed: boolean; columnFixed: boolean } | null
}

const SHEET = String.raw`(?:'(?:[^']|'')+'|[A-Za-z0-9_.\u3131-\uD79D\u4E00-\u9FFF]+)`
const TOKEN = new RegExp(
  [
    String.raw`"(?:[^"]|"")*"`, // 문자열
    String.raw`\[[^\]]*\](?:'[^']*')?`, // 표 구조 참조, 다른 파일 번호
    String.raw`(?:(${SHEET}(?::${SHEET})?)!)?(\$?[A-Za-z]{1,3}\$?\d{1,7})(?::(\$?[A-Za-z]{1,3}\$?\d{1,7}))?(?![\w.(\u3131-\uD79D!])`,
    String.raw`(?:(${SHEET})!)?(\$?[A-Za-z]{1,3}):(\$?[A-Za-z]{1,3})(?![\w.(\u3131-\uD79D!])`,
    String.raw`(?:(${SHEET})!)?(\$?\d{1,7}):(\$?\d{1,7})(?![\w.])`,
    String.raw`[A-Za-z_\u3131-\uD79D\\][\w.\u3131-\uD79D]*`, // 함수와 이름
    String.raw`\d+(?:\.\d+)?(?:[eE][+-]?\d+)?`,
  ].join('|'),
  'gu',
)

const part = (text: string) => {
  const match = /^(\$?)([A-Za-z]*)(\$?)(\d*)$/.exec(text)!
  // '$5'처럼 행만 있으면 앞의 $는 행에 붙은 것입니다.
  const rowOnly = !match[2]
  return { row: match[4] ? Number(match[4]) - 1 : 0, column: match[2] ? columnIndex(match[2]) : 0, columnFixed: !rowOnly && match[1] === '$', rowFixed: rowOnly ? match[1] === '$' : match[3] === '$' }
}
const plainSheet = (name: string | undefined): string | null => (name === undefined ? null : name.startsWith("'") ? name.slice(1, -1).replace(/''/g, "'") : name)

function write(reference: Reference, prefix: string): string {
  const one = (at: Reference['from']) =>
    reference.kind === 'rows' ? `${at.rowFixed ? '$' : ''}${at.row + 1}`
    : reference.kind === 'columns' ? `${at.columnFixed ? '$' : ''}${columnName(at.column)}`
    : `${at.columnFixed ? '$' : ''}${columnName(at.column)}${at.rowFixed ? '$' : ''}${at.row + 1}`
  return `${prefix}${one(reference.from)}${reference.to ? `:${one(reference.to)}` : ''}`
}

/** 수식 안의 셀 주소만 바꿉니다. 문자열, 함수 이름, 표 이름은 그대로 둡니다. null을 돌려주면 #REF!가 됩니다. */
export function mapReferences(formula: string, change: (reference: Reference) => Reference | null | undefined): string {
  return formula.replace(TOKEN, (whole: string, ...groups: (string | undefined)[]) => {
    const [cellSheet, cellFrom, cellTo, columnSheet, columnFrom, columnTo, rowSheet, rowFrom, rowTo] = groups
    let reference: Reference
    let sheet: string | undefined
    if (cellFrom) {
      const [from, to] = [part(cellFrom), cellTo ? part(cellTo) : null]
      if (from.column >= MAX_COLUMNS || from.row >= MAX_ROWS || from.row < 0) return whole
      sheet = cellSheet
      reference = { sheet: plainSheet(cellSheet), kind: 'cell', from, to }
    } else if (columnFrom && columnTo) {
      sheet = columnSheet
      reference = { sheet: plainSheet(columnSheet), kind: 'columns', from: part(columnFrom), to: part(columnTo) }
    } else if (rowFrom && rowTo) {
      sheet = rowSheet
      reference = { sheet: plainSheet(rowSheet), kind: 'rows', from: part(rowFrom), to: part(rowTo) }
    } else return whole
    const next = change(reference)
    if (next === undefined) return whole
    if (next === null) return '#REF!'
    const prefix = next.sheet === reference.sheet ? (sheet ? `${sheet}!` : '') : next.sheet === null ? '' : `${quoteSheet(next.sheet)}!`
    return write(next, prefix)
  })
}

/** 수식 안의 이름을 바꿉니다. 문자열과 함수 이름은 건드리지 않습니다. */
export function mapNames(formula: string, change: (name: string) => string | undefined): string {
  return formula.replace(TOKEN, (whole: string, ...rest: unknown[]) => {
    const offset = rest.find((item) => typeof item === 'number') as number
    if (!/^[A-Za-z_\u3131-\uD79D\\]/.test(whole) || /[!:]/.test(whole)) return whole
    const next = formula[offset + whole.length]
    return next === '(' || next === '!' || formula[offset - 1] === '!' ? whole : (change(whole) ?? whole)
  })
}

/** 셀을 옮겨 적을 때처럼 상대 주소만 움직입니다. */
export function moveFormula(formula: string, rows: number, columns: number): string {
  if (rows === 0 && columns === 0) return formula
  return mapReferences(formula, (reference) => {
    const shift = (at: Reference['from']) => ({ ...at, row: at.rowFixed || reference.kind === 'columns' ? at.row : at.row + rows, column: at.columnFixed || reference.kind === 'rows' ? at.column : at.column + columns })
    const [from, to] = [shift(reference.from), reference.to ? shift(reference.to) : null]
    if ([from, to].some((at) => at && (at.row < 0 || at.column < 0 || at.row >= MAX_ROWS || at.column >= MAX_COLUMNS))) return null
    return { ...reference, from, to }
  })
}

export type Structure = { axis: 'row' | 'column'; at: number; count: number; remove: boolean }

/** 행·열을 넣거나 지운 뒤의 위치. 지워진 구간은 null */
export function moveIndex(index: number, change: Structure): number | null {
  if (index < change.at) return index
  if (!change.remove) return index + change.count
  return index < change.at + change.count ? null : index - change.count
}
export function moveSpan(from: number, to: number, change: Structure): [number, number] | null {
  if (!change.remove) return [from >= change.at ? from + change.count : from, to >= change.at ? to + change.count : to]
  const end = change.at + change.count - 1
  if (from >= change.at && to <= end) return null
  const start = from > end ? from - change.count : from >= change.at ? change.at : from
  const finish = to > end ? to - change.count : to >= change.at ? change.at - 1 : to
  return [start, finish]
}
export function moveRange(range: Range, change: Structure): Range | null {
  const span = change.axis === 'row' ? moveSpan(range.top, range.bottom, change) : moveSpan(range.left, range.right, change)
  if (!span) return null
  return change.axis === 'row' ? { ...range, top: span[0], bottom: span[1] } : { ...range, left: span[0], right: span[1] }
}

/** 행·열을 넣거나 지울 때 수식을 맞춥니다. own: 수식이 있는 시트가 바뀌는 시트인지 */
export function restructureFormula(formula: string, sheet: string, own: boolean, change: Structure): string {
  return mapReferences(formula, (reference) => {
    if (reference.sheet === null ? !own : reference.sheet.toLowerCase() !== sheet.toLowerCase()) return undefined
    if ((change.axis === 'row' && reference.kind === 'columns') || (change.axis === 'column' && reference.kind === 'rows')) return undefined
    const key = change.axis
    const to = reference.to ?? reference.from
    const span = moveSpan(Math.min(reference.from[key], to[key]), Math.max(reference.from[key], to[key]), change)
    if (!span) return null
    return { ...reference, from: { ...reference.from, [key]: span[0] }, to: reference.to ? { ...reference.to, [key]: span[1] } : null }
  })
}

export const renameInFormula = (formula: string, from: string, to: string): string =>
  mapReferences(formula, (reference) => (reference.sheet?.toLowerCase() === from.toLowerCase() ? { ...reference, sheet: to } : undefined))

export function mentionsSheet(formula: string, name: string): boolean {
  let found = false
  mapReferences(formula, (reference) => {
    if (reference.sheet?.toLowerCase() === name.toLowerCase()) found = true
    return undefined
  })
  return found
}

/** 2010년 이후 함수는 파일에 _xlfn. 표시를 붙여 적어야 Excel이 알아봅니다. */
const MODERN = new Set(['IFS', 'SWITCH', 'MAXIFS', 'MINIFS', 'CONCAT', 'TEXTJOIN', 'XLOOKUP', 'XMATCH', 'IFNA', 'XOR', 'DAYS', 'STDEV.S', 'STDEV.P', 'VAR.S', 'VAR.P', 'RANK.EQ', 'RANK.AVG', 'PERCENTILE.INC', 'PERCENTILE.EXC', 'QUARTILE.INC', 'QUARTILE.EXC', 'MODE.SNGL', 'MODE.MULT', 'CEILING.MATH', 'FLOOR.MATH', 'NUMBERVALUE', 'ISFORMULA', 'FORMULATEXT', 'SHEET', 'SHEETS', 'ISOWEEKNUM', 'UNIQUE', 'SEQUENCE', 'SORTBY', 'RANDARRAY', 'LET', 'LAMBDA', 'TEXTSPLIT', 'TEXTBEFORE', 'TEXTAFTER', 'VSTACK', 'HSTACK', 'TOCOL', 'TOROW', 'TAKE', 'DROP', 'CHOOSECOLS', 'CHOOSEROWS', 'NORM.DIST', 'NORM.INV', 'NORM.S.DIST', 'NORM.S.INV', 'T.DIST', 'T.INV', 'T.TEST', 'CHISQ.DIST', 'F.DIST', 'BINOM.DIST', 'POISSON.DIST', 'CONFIDENCE.NORM', 'COVARIANCE.P', 'COVARIANCE.S', 'FORECAST.LINEAR'])
const outsideText = (formula: string, change: (part: string) => string) => formula.replace(/"(?:[^"]|"")*"|'(?:[^']|'')*'|[^"']+/g, (part) => (/^["']/.test(part) ? part : change(part)))
export const toFileFormula = (formula: string): string =>
  outsideText(formula, (part) => part.replace(/(?<![\w.])([A-Za-z][A-Za-z0-9.]*)(?=\s*\()/g, (name: string) => (/^(FILTER|SORT)$/i.test(name) ? `_xlfn._xlws.${name.toUpperCase()}` : MODERN.has(name.toUpperCase()) ? `_xlfn.${name.toUpperCase()}` : name)))
export const toShownFormula = (formula: string): string => outsideText(formula, (part) => part.replace(/_xlfn\.(_xlws\.)?|_xlpm\./g, ''))
