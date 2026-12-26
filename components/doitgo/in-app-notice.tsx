'use client'

import { useEffect, useState } from 'react'
import { ExternalLink, X } from 'lucide-react'
import { androidIntent, isAndroid, isKakao, kakaoExternal } from '@/lib/site/in-app'
import { tr } from '@/lib/i18n'

/** 카카오톡 안에서 자동 전환이 되지 않았을 때 직접 여는 단추와 방법을 보여 줍니다. */
export function InAppNotice() {
  const [shown, setShown] = useState(false)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!isKakao(navigator.userAgent)) return
    // 자동 전환이 될 시간을 준 뒤에도 이 화면이 남아 있으면 안내합니다.
    const timer = setTimeout(() => setShown(true), 1200)
    return () => clearTimeout(timer)
  }, [])
  if (!shown) return null

  const android = isAndroid(navigator.userAgent)
  const locale = document.documentElement.lang === 'en' ? 'en' : 'ko'
  const t = (text: string) => tr(text, undefined, locale)
  const open = () => {
    // 누를 때마다 한 번만 시도합니다. Android는 카카오톡 주소가 막힌 기기를 위해 다른 방법을 씁니다.
    window.location.href = android ? androidIntent(window.location.href) : kakaoExternal(window.location.href)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
    } catch {
      window.prompt(t('주소를 길게 눌러 복사하세요'), window.location.href)
    }
  }
  return (
    <section aria-label={t('외부 브라우저 안내')} className="fixed inset-x-0 bottom-0 z-[110] border-t border-foreground bg-background p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-foreground shadow-2xl">
      <div className="mx-auto max-w-lg">
        <div className="flex items-start gap-3">
          <p className="min-w-0 flex-1 text-[16px] font-semibold leading-snug">{t('카카오톡 밖의 브라우저에서 열어 주세요')}</p>
          <button type="button" aria-label={t('안내 닫고 계속 보기')} onClick={() => setShown(false)} className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-[3px]"><X aria-hidden="true" className="size-5" /></button>
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('카카오톡 안에서는 파일을 열거나 저장하는 기능이 막힐 수 있고, 저장한 문서도 다른 브라우저에서 보이지 않습니다.')}</p>
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={open} className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-[3px] bg-foreground px-4 text-[15px] font-semibold text-background"><ExternalLink aria-hidden="true" className="size-4" />{t('외부 브라우저로 열기')}</button>
          <button type="button" onClick={() => void copy()} className="inline-flex h-12 items-center rounded-[3px] border border-border px-4 text-[15px] font-medium">{copied ? t('복사했습니다') : t('주소 복사')}</button>
        </div>
        <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
          {android ? t('열리지 않으면 카카오톡 화면의 더보기(⋮)에서 ‘다른 브라우저로 열기’를 눌러 주세요.') : t('열리지 않으면 카카오톡 화면 아래의 공유 단추를 누르고 Safari를 골라 주세요.')}
        </p>
      </div>
    </section>
  )
}
