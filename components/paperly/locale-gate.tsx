'use client'

import { useEffect, useState } from 'react'
import { getLocale } from '@/lib/i18n'

/** 작업 화면은 저장한 언어가 정해진 뒤에 그립니다(서버가 만든 한국어 화면과 섞이지 않게). */
export function LocaleGate({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const locale = getLocale()
    document.documentElement.lang = locale
    if (locale === 'en') document.title = 'PAPERLY'
    setReady(true)
  }, [])

  if (!ready) return <div className="min-h-dvh bg-background" aria-busy="true" />
  return children
}
