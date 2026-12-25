'use client'

import { useEffect, useState } from 'react'
import { getLocale, HINT_KEY } from '@/lib/i18n'

/** 영어 소개 페이지에서 앱으로 넘어가면 영어로 시작합니다(직접 고른 설정이 우선). */
export function EnglishHint() {
  useEffect(() => {
    try {
      sessionStorage.setItem(HINT_KEY, 'en')
    } catch {
      // 저장할 수 없으면 기기 언어를 따릅니다.
    }
  }, [])
  return null
}

/** 한국어 첫 화면: 브라우저 언어가 영어면 영어 페이지를 안내합니다. */
export function HomeLocale() {
  const [suggest, setSuggest] = useState(false)

  useEffect(() => {
    setSuggest(getLocale() === 'en')
  }, [])

  return suggest ? (
    <p lang="en" className="border-b border-border px-5 py-2 text-center text-[13px]">
      <a href="/en/" hrefLang="en" className="underline underline-offset-4">View this page in English</a>
    </p>
  ) : null
}
