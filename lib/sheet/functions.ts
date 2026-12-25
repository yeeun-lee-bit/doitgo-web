/** 계산기에 없는 함수. Excel의 규칙(범위 안의 글자·빈칸은 무시 등)을 따릅니다. */
type Argument = { value: unknown; isArray: boolean; isRangeRef?: boolean; isCellRef?: boolean; omitted?: boolean }
type ErrorClass = { new (code: string): Error; NA: Error; VALUE: Error; DIV0: Error; NUM: Error }

export function extraFunctions(FormulaError: ErrorClass): Record<string, (...args: Argument[]) => unknown> {
  const isError = (value: unknown) => value instanceof (FormulaError as unknown as new () => Error)
  const fail = (code: 'NA' | 'VALUE' | 'DIV0' | 'NUM'): never => {
    throw FormulaError[code]
  }
  const grid = (argument: Argument): unknown[][] => (Array.isArray(argument.value) ? (Array.isArray(argument.value[0]) ? (argument.value as unknown[][]) : [argument.value as unknown[]]) : [[argument.value]])
  const flat = (argument: Argument) => grid(argument).flat()
  const check = <T>(value: T): T => {
    if (isError(value)) throw value
    return value
  }
  const single = (argument: Argument | undefined): unknown => {
    if (!argument || argument.omitted) return null
    return check(Array.isArray(argument.value) ? grid(argument)[0]?.[0] : argument.value)
  }
  const number = (argument: Argument | undefined, fallback?: number): number => {
    const value = single(argument)
    if (value === null || value === undefined || value === '') return fallback ?? (value === '' ? fail('VALUE') : 0)
    const result = typeof value === 'boolean' ? Number(value) : typeof value === 'string' ? Number(value.replace(/,/g, '')) : Number(value)
    return Number.isFinite(result) ? result : fail('VALUE')
  }
  const text = (argument: Argument | undefined): string => {
    const value = single(argument)
    return value === null || value === undefined ? '' : typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : String(value)
  }
  /** 범위에서는 숫자만, 직접 적은 값은 숫자로 바꿔 모읍니다. */
  const numbers = (list: Argument[]): number[] =>
    list.flatMap((argument) => (argument.isArray || argument.isRangeRef || argument.isCellRef || Array.isArray(argument.value) ? flat(argument).filter((value) => (check(value), typeof value === 'number')) as number[] : argument.omitted ? [0] : [number(argument)]))
  const blank = (value: unknown) => value === null || value === undefined || value === ''

  const wildcard = (pattern: string) => new RegExp(`^${pattern.replace(/~([*?~])|[.*+?^${}()|[\]\\]/g, (whole, escaped: string) => (escaped ? `\\${escaped}` : whole === '*' ? '[\\s\\S]*' : whole === '?' ? '[\\s\\S]' : `\\${whole}`))}$`, 'i')
  /** SUMIFS 등의 조건 */
  const criterion = (argument: Argument): ((value: unknown) => boolean) => {
    const raw = single(argument)
    if (typeof raw === 'number' || typeof raw === 'boolean') return (value) => value === raw || (typeof raw === 'number' && typeof value === 'string' && value.trim() !== '' && Number(value) === raw)
    const [, operator = '', operand = ''] = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(raw === null ? '=0' : String(raw))!
    const numeric = operand.trim() !== '' && Number.isFinite(Number(operand)) ? Number(operand) : null
    if (['<', '>', '<=', '>='].includes(operator)) {
      return (value) => {
        if (numeric !== null ? typeof value !== 'number' : typeof value !== 'string') return false
        const order = numeric !== null ? (value as number) - numeric : String(value).localeCompare(operand, 'ko')
        return operator === '<' ? order < 0 : operator === '>' ? order > 0 : operator === '<=' ? order <= 0 : order >= 0
      }
    }
    const matcher = wildcard(operand)
    const equal = (value: unknown) => (operand === '' ? (operator === '' ? value === '' || value === null : value === null || value === undefined) : numeric !== null ? value === numeric || (typeof value === 'string' && value.trim() !== '' && Number(value) === numeric) : typeof value === 'boolean' ? operand.toUpperCase() === String(value).toUpperCase() : typeof value === 'string' && matcher.test(value))
    return operator === '<>' ? (value) => !equal(value) : equal
  }
  const matching = (pairs: Argument[]): boolean[][] => {
    const first = grid(pairs[0])
    const result = first.map((row) => row.map(() => true))
    for (let index = 0; index + 1 < pairs.length; index += 2) {
      const area = grid(pairs[index])
      if (area.length !== first.length || area[0].length !== first[0].length) fail('VALUE')
      const test = criterion(pairs[index + 1])
      area.forEach((row, r) => row.forEach((value, c) => { if (!test(value)) result[r][c] = false }))
    }
    return result
  }
  const chosen = (area: Argument, pairs: Argument[]): number[] => {
    const mask = matching(pairs)
    const values = grid(area)
    if (values.length !== mask.length || values[0].length !== mask[0].length) fail('VALUE')
    return values.flatMap((row, r) => row.filter((value, c) => mask[r][c] && (check(value), typeof value === 'number'))) as number[]
  }
  const sum = (list: number[]) => list.reduce((total, value) => total + value, 0)
  const mean = (list: number[]) => (list.length > 0 ? sum(list) / list.length : fail('DIV0'))
  const top = (list: number[]) => list.reduce((best, value) => Math.max(best, value), -Infinity)
  const low = (list: number[]) => list.reduce((best, value) => Math.min(best, value), Infinity)
  const variance = (list: number[], sample: boolean) => {
    if (list.length < (sample ? 2 : 1)) fail('DIV0')
    const middle = mean(list)
    return sum(list.map((value) => (value - middle) ** 2)) / (list.length - (sample ? 1 : 0))
  }
  const sorted = (list: number[]) => [...list].sort((a, b) => a - b)
  const percentile = (list: number[], k: number) => {
    const values = sorted(list)
    if (values.length === 0 || k < 0 || k > 1) fail('NUM')
    const at = k * (values.length - 1)
    const base = Math.floor(at)
    return values[base] + (at - base) * ((values[base + 1] ?? values[base]) - values[base])
  }
  const nth = (area: Argument, k: Argument, descending: boolean) => {
    const values = sorted(numbers([{ ...area, isArray: true }]))
    const index = Math.ceil(number(k))
    if (index < 1 || index > values.length) fail('NUM')
    return descending ? values[values.length - index] : values[index - 1]
  }
  const rank = (value: Argument, area: Argument, order: Argument | undefined, average: boolean) => {
    const target = number(value)
    const values = numbers([{ ...area, isArray: true }])
    if (!values.includes(target)) fail('NA')
    const ahead = values.filter((item) => (number(order, 0) ? item < target : item > target)).length
    return ahead + 1 + (average ? (values.filter((item) => item === target).length - 1) / 2 : 0)
  }
  const kind = (value: unknown) => (typeof value === 'number' ? 0 : typeof value === 'string' ? 1 : 2)
  const compare = (a: unknown, b: unknown) => (kind(a) !== kind(b) ? kind(a) - kind(b) : typeof a === 'string' ? a.toLowerCase().localeCompare(String(b).toLowerCase(), 'ko') : Number(a) - Number(b))
  /** 0 정확히, 1 이하 중 가장 큰 값, -1 이상 중 가장 작은 값, 2 와일드카드 */
  const find = (value: unknown, list: unknown[], mode: number): number => {
    if (mode === 0 || mode === 2) {
      const test = typeof value === 'string' && mode === 2 ? wildcard(value) : null
      return list.findIndex((item) => !blank(item) && (test ? typeof item === 'string' && test.test(item) : kind(item) === kind(value) && compare(item, value) === 0))
    }
    let best = -1
    list.forEach((item, index) => {
      if (blank(item) || kind(item) !== kind(value)) return
      const order = compare(item, value)
      if (mode === 1 ? order <= 0 && (best < 0 || compare(item, list[best]) >= 0) : order >= 0 && (best < 0 || compare(item, list[best]) < 0)) best = index
    })
    return best
  }
  const subtotal = (code: number, areas: Argument[]) => {
    // 숨긴 줄이나 안쪽 소계를 가려내야 하는 경우는 여기서 알 수 없으므로 Excel에 맡깁니다.
    void code
    void areas
    throw new FormulaError('#NAME?')
  }

  const table: Record<string, (...args: Argument[]) => unknown> = {
    MAX: (...args) => { const list = numbers(args); return list.length > 0 ? top(list) : 0 },
    MIN: (...args) => { const list = numbers(args); return list.length > 0 ? low(list) : 0 },
    MEDIAN: (...args) => { const list = numbers(args); return list.length > 0 ? percentile(list, 0.5) : fail('NUM') },
    COUNTA: (...args) => args.flatMap(flat).filter((value) => value !== null && value !== undefined).length,
    COUNTBLANK: (area) => flat(area).filter(blank).length,
    MODE: (...args) => {
      const counts = new Map<number, number>()
      for (const value of numbers(args)) counts.set(value, (counts.get(value) ?? 0) + 1)
      const best = Math.max(0, ...counts.values())
      return best > 1 ? [...counts].find(([, count]) => count === best)![0] : fail('NA')
    },
    STDEV: (...args) => Math.sqrt(variance(numbers(args), true)),
    STDEVP: (...args) => Math.sqrt(variance(numbers(args), false)),
    VAR: (...args) => variance(numbers(args), true),
    VARP: (...args) => variance(numbers(args), false),
    LARGE: (area, k) => nth(area, k, true),
    SMALL: (area, k) => nth(area, k, false),
    RANK: (value, area, order) => rank(value, area, order, false),
    'RANK.AVG': (value, area, order) => rank(value, area, order, true),
    PERCENTILE: (area, k) => percentile(numbers([{ ...area, isArray: true }]), number(k)),
    QUARTILE: (area, k) => percentile(numbers([{ ...area, isArray: true }]), Math.trunc(number(k)) / 4),
    SUMIFS: (area, ...pairs) => sum(chosen(area, pairs)),
    COUNTIFS: (...pairs) => matching(pairs).flat().filter(Boolean).length,
    AVERAGEIFS: (area, ...pairs) => mean(chosen(area, pairs)),
    MAXIFS: (area, ...pairs) => { const list = chosen(area, pairs); return list.length > 0 ? top(list) : 0 },
    MINIFS: (area, ...pairs) => { const list = chosen(area, pairs); return list.length > 0 ? low(list) : 0 },
    SUBTOTAL: (code, ...areas) => subtotal(number(code), areas),
    MATCH: (value, area, mode) => {
      const list = flat(area)
      const wanted = single(value)
      const type = mode === undefined ? 1 : Math.sign(number(mode))
      const index = find(wanted, list, type === 0 ? (typeof wanted === 'string' ? 2 : 0) : type)
      return index < 0 ? fail('NA') : index + 1
    },
    XMATCH: (value, area, mode) => { const code = number(mode, 0); const index = find(single(value), flat(area), code === -1 ? 1 : code === 1 ? -1 : code); return index < 0 ? fail('NA') : index + 1 },
    LOOKUP: (value, area, result) => {
      const cells = grid(area)
      const tall = cells.length >= cells[0].length
      const index = find(single(value), result ? cells.flat() : tall ? cells.map((row) => row[0]) : cells[0], 1)
      if (index < 0) fail('NA')
      return check(result ? flat(result)[index] : tall ? cells[index][cells[0].length - 1] : cells[cells.length - 1][index]) ?? 0
    },
    XLOOKUP: (value, area, result, missing, mode) => {
      const code = number(mode, 0)
      const index = find(single(value), flat(area), code === -1 ? 1 : code === 1 ? -1 : code)
      if (index < 0) return missing && !missing.omitted ? single(missing) : fail('NA')
      const cells = grid(result)
      return check(cells.length === flat(area).length ? cells[index][0] : cells[0][index]) ?? 0
    },
    CHOOSE: (index, ...list) => { const at = Math.trunc(number(index)); return at < 1 || at > list.length ? fail('VALUE') : single(list[at - 1]) },
    SWITCH: (value, ...list) => {
      const wanted = single(value)
      for (let index = 0; index + 1 < list.length; index += 2) if (compare(single(list[index]), wanted) === 0) return single(list[index + 1])
      return list.length % 2 === 1 ? single(list[list.length - 1]) : fail('NA')
    },
    LEN: (value) => text(value).length,
    UPPER: (value) => text(value).toUpperCase(),
    VALUE: (value) => { const raw = text(value).trim(); return /^-?[\d,]*\.?\d+%?$/.test(raw) ? Number(raw.replace(/[,%]/g, '')) / (raw.endsWith('%') ? 100 : 1) : fail('VALUE') },
    SUBSTITUTE: (value, from, to, at) => {
      const [source, old, next] = [text(value), text(from), text(to)]
      if (!old) return source
      if (!at || at.omitted) return source.split(old).join(next)
      const parts = source.split(old)
      const index = Math.trunc(number(at))
      return index < 1 ? fail('VALUE') : index >= parts.length ? source : `${parts.slice(0, index).join(old)}${next}${parts.slice(index).join(old)}`
    },
    TEXTJOIN: (separator, skip, ...list) => {
      const items = list.flatMap(flat).map((value) => (check(value) === null || value === undefined ? '' : typeof value === 'boolean' ? (value ? 'TRUE' : 'FALSE') : String(value)))
      return (single(skip) ? items.filter((item) => item !== '') : items).join(text(separator))
    },
    PMT: (rate, count, present, future, type) => {
      const [r, n, pv, fv, due] = [number(rate), number(count), number(present), number(future, 0), number(type, 0)]
      if (n === 0) fail('NUM')
      return r === 0 ? -(pv + fv) / n : (-r * (pv * (1 + r) ** n + fv)) / ((1 + r * due) * ((1 + r) ** n - 1))
    },
  }
  for (const [name, same] of Object.entries({ 'STDEV.S': 'STDEV', 'STDEV.P': 'STDEVP', 'VAR.S': 'VAR', 'VAR.P': 'VARP', 'RANK.EQ': 'RANK', 'PERCENTILE.INC': 'PERCENTILE', 'QUARTILE.INC': 'QUARTILE', 'MODE.SNGL': 'MODE' })) table[name] = table[same]
  return table
}
