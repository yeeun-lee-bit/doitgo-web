import type { CellValue } from './workbook'

type Ssf = { format(code: string, value: unknown, options?: { date1904?: boolean }): string }
let ssf: Ssf | null = null
export async function loadFormats(): Promise<void> {
  const module = (await import('ssf')) as unknown as { default?: Ssf } & Ssf
  ssf = module.default ?? module
}

/** 셀에 보일 글자와 색. 숫자 형식의 [빨강] 같은 색 지정도 읽습니다. */
export function displayText(value: CellValue, format: string, date1904 = false): { text: string; color: string | null } {
  if (value.type === 'empty') return { text: '', color: null }
  if (value.type === 'boolean') return { text: value.value ? 'TRUE' : 'FALSE', color: null }
  if (value.type === 'error') return { text: String(value.value), color: null }
  if (value.type === 'text' && (format === 'General' || format === '@' || !format.includes('@'))) return { text: String(value.value), color: null }
  // 지역 지정과 채움 문자(*)는 화면 폭에 따라 달라지므로 뺍니다. 원화 기호는 남깁니다.
  const code = format.replace(/\[\$([^\]-]*)(-[^\]]*)?\]/g, (_, symbol: string) => (symbol ? `"${symbol}"` : '')).replace(/\*./g, '')
    // 따옴표 없이 적은 ₩나 한글도 글자로 표시합니다.
    .replace(/"[^"]*"|\[[^\]]*\]|\\.|_.|[^\x00-\x7F]+/g, (part) => (/^[^\x00-\x7F]/.test(part) ? `"${part}"` : part))
  const sections = code.split(';')
  const number = Number(value.value)
  const section = value.type === 'number' ? (number < 0 ? sections[1] : number === 0 ? sections[2] : sections[0]) : undefined
  const color = /\[(red|빨강)\]/i.test(section ?? '') ? 'C00000' : /\[(blue|파랑)\]/i.test(section ?? '') ? '0000FF' : null
  try {
    return { text: ssf!.format(code.replace(/\[(빨강|파랑|검정|녹색|노랑|흰색|자홍|녹청)\]/g, ''), value.value, { date1904 }), color }
  } catch {
    return { text: String(value.value), color }
  }
}

/** 표시 폭에 맞춘 General 숫자. 셀이 좁으면 ###으로 바꾸는 것은 화면 쪽에서 합니다. */
export const isNumeric = (value: CellValue) => value.type === 'number'
