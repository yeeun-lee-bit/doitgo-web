import { cache } from 'react'
import { en } from './en'

export type Locale = 'ko' | 'en'
// 저장 키는 기존 이용자의 설정을 유지하기 위해 이전 이름을 그대로 씁니다.
export const LOCALE_KEY = 'paperly.locale'
export const HINT_KEY = 'paperly.locale.hint'

// 서버에서 페이지 하나를 그리는 동안만 유지됩니다.
const serverStore = cache(() => ({ locale: 'ko' as Locale }))

export function setServerLocale(locale: Locale): void {
  serverStore().locale = locale
}

/** 저장한 선택 > 영어 페이지에서 들어온 방문 > 브라우저·기기 언어. 서버 렌더링은 setServerLocale()을 따릅니다. */
export function getLocale(): Locale {
  if (typeof window === 'undefined') return serverStore().locale
  try {
    const saved = localStorage.getItem(LOCALE_KEY) ?? sessionStorage.getItem(HINT_KEY)
    if (saved === 'ko' || saved === 'en') return saved
  } catch {
    // 저장소를 쓸 수 없으면 기기 언어를 따릅니다.
  }
  const first = navigator.languages?.[0] ?? navigator.language ?? 'ko'
  return first.toLowerCase().startsWith('ko') ? 'ko' : 'en'
}

/** 한국어 원문을 키로 씁니다. 번역이 없으면 원문을 그대로 보여 줍니다. */
export function tr(source: string, args?: unknown[], locale: Locale = getLocale()): string {
  const text = locale === 'en' ? (en[source] ?? source) : source
  if (!args) return text
  return text.replace(/\{(\d+)\}/g, (_, index) => {
    const value = args[Number(index)]
    return value === null || value === undefined || value === false ? '' : String(value)
  })
}

/** 저장 후 새로 읽어 모든 화면에 반영합니다. */
export function setLocale(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_KEY, locale)
  } catch {
    return
  }
  window.location.reload()
}
