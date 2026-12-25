import { tr } from '@/lib/i18n'
import { getLocale } from '@/lib/i18n'
export function uid(prefix = 'id'): string {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return `${prefix}_${random}`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const value = bytes / 1024 ** exponent
  return `${value >= 100 || exponent === 0 ? Math.round(value) : value.toFixed(1)} ${units[exponent]}`
}

/** 한국어는 ko-KR, 영어는 기기 지역(en-US, en-GB 등)의 표기를 따릅니다. */
function dateLocale(): string {
  if (getLocale() === 'ko') return 'ko-KR'
  const device = typeof navigator === 'undefined' ? '' : navigator.language
  return device.startsWith('en') ? device : 'en-US'
}

export function formatDate(timestamp: number): string {
  return new Intl.DateTimeFormat(dateLocale(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(timestamp))
}

export function formatDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat(dateLocale(), {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestamp))
}

export function formatToday(): string {
  return new Intl.DateTimeFormat(dateLocale(), { dateStyle: 'long' }).format(new Date())
}

export function formatRelative(timestamp: number): string {
  const diff = Date.now() - timestamp
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return tr("방금 전")
  if (diff < hour) return tr("{0}분 전", [Math.floor(diff / minute)])
  if (diff < day) return tr("{0}시간 전", [Math.floor(diff / hour)])
  if (diff < day * 2) return tr("어제")
  if (diff < day * 7) return tr("{0}일 전", [Math.floor(diff / day)])
  return formatDate(timestamp)
}

export function fileExtension(name: string): string {
  const index = name.lastIndexOf('.')
  if (index <= 0 || index === name.length - 1) return ''
  return name.slice(index + 1).toLowerCase()
}

export function baseName(name: string): string {
  const index = name.lastIndexOf('.')
  return index > 0 ? name.slice(0, index) : name
}

export function sanitizeFilename(name: string, fallback = 'document'): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
  return cleaned || fallback
}

export function ensurePdfName(name: string): string {
  const clean = sanitizeFilename(name, 'document')
  return clean.toLowerCase().endsWith('.pdf') ? clean : `${clean}.pdf`
}
