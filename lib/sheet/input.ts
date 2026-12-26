/** 이용자가 셀에 친 글자를 값으로 바꿉니다. Excel처럼 하되, 앞자리 0과 긴 번호는 글자로 지킵니다. */
export type CellInput = { type: 'empty' } | { type: 'text'; value: string } | { type: 'number'; value: number; format?: string } | { type: 'boolean'; value: boolean } | { type: 'formula'; value: string }

export const toSerial = (year: number, month: number, day: number, date1904 = false): number | null => {
  const time = Date.UTC(year, month - 1, day)
  const date = new Date(time)
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || year < 1900 || year > 9999) return null
  let serial = Math.round(time / 86_400_000) + 25_569
  // 1900년을 윤년으로 세는 Excel의 오래된 규칙
  if (serial < 61) serial -= 1
  return date1904 ? serial - 1462 : serial
}

export function parseInput(raw: string, options: { textFormat?: boolean; date1904?: boolean } = {}): CellInput {
  if (raw === '') return { type: 'empty' }
  if (raw.startsWith("'")) return { type: 'text', value: raw.slice(1) }
  if (options.textFormat) return { type: 'text', value: raw }
  if (raw.startsWith('=') && raw.length > 1) return { type: 'formula', value: raw.slice(1) }
  const text = raw.trim()
  if (/^(true|false)$/i.test(text)) return { type: 'boolean', value: /^true$/i.test(text) }
  // 0123, 010... 같은 번호는 글자입니다.
  const digits = text.replace(/\D/g, '')
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) && digits.length <= 15) return { type: 'number', value: Number(text.replace(/,/g, '')), format: text.includes('.') ? '#,##0.00' : '#,##0' }
  if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(text) && digits.length <= 15) return { type: 'number', value: Number(text) }
  if (/^-?\d+(\.\d+)?%$/.test(text) && digits.length <= 15) return { type: 'number', value: Number((Number(text.slice(0, -1)) / 100).toPrecision(15)), format: text.includes('.') ? '0.00%' : '0%' }
  const date = /^(\d{4})([-/.])(\d{1,2})\2(\d{1,2})\.?$/.exec(text)
  if (date) {
    const serial = toSerial(Number(date[1]), Number(date[3]), Number(date[4]), options.date1904)
    if (serial !== null) return { type: 'number', value: serial, format: 'yyyy-mm-dd' }
  }
  return { type: 'text', value: raw }
}
