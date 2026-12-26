'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { MarketingShell } from '@/components/marketing/shell'
import { getLocale, tr, type Locale } from '@/lib/i18n'
import { localized } from '@/lib/site/config'

/** locale을 주면 그 언어로(영어 주소), 없으면 저장한 언어로 보여 줍니다. */
export function LegalPage({
  title,
  sections,
  locale,
  path,
}: {
  title: string
  sections: [string, string][]
  locale?: Locale
  path: '/privacy' | '/terms'
}) {
  const [current, setCurrent] = useState<Locale>(locale ?? 'ko')
  useEffect(() => {
    if (!locale) setCurrent(getLocale())
  }, [locale])
  const t = (text: string) => tr(text, undefined, current)
  const linkClass =
    'tap rounded-[2px] text-sm font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'

  return (
    <MarketingShell locale={current} path={path}>
      <div lang={current}>
        <p className="font-mono text-[12px] uppercase tracking-[0.16em] text-muted-foreground">Legal</p>
        <h1 className="mt-4 text-balance text-[34px] font-extrabold leading-[1.06] tracking-[-0.04em] sm:text-[44px]">
          {t(title)}
        </h1>
        <p className="mt-3 text-xs text-muted-foreground">
          {t('초안입니다. 출시 전 운영자명·문의처·시행일 확정과 법률 검토가 필요합니다.')}
        </p>

        <div className="mt-10 border-t border-foreground">
          {sections.map(([heading, body]) => (
            <section
              key={heading}
              className="grid gap-2 border-b border-border py-5 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-8"
            >
              <h2 className="text-[15px] font-semibold">{t(heading)}</h2>
              <p className="text-pretty text-[14px] leading-relaxed text-muted-foreground">{t(body)}</p>
            </section>
          ))}
        </div>

        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link href="/app/settings" className={linkClass}>
            {t('설정으로 돌아가기')}
          </Link>
          <Link href={localized('/contact', current)} className={linkClass}>
            {t('문의하기')}
          </Link>
        </div>
      </div>
    </MarketingShell>
  )
}
