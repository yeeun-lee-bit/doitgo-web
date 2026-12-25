import Link from 'next/link'
import { ArrowUpRight, Languages } from 'lucide-react'
import { Wordmark } from '@/components/paperly/wordmark'
import { toolNav } from '@/lib/nav'
import { tr, type Locale } from '@/lib/i18n'
import { localized } from '@/lib/site/config'
import { UI } from '@/lib/site/content'

const focusRing =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 rounded-[3px]'

function sectionHref(path: string, locale: Locale, hash: string) {
  return path === '/' ? hash : `${localized('/', locale)}${hash}`
}

export function SiteHeader({ locale, path = '/' }: { locale: Locale; path?: string }) {
  const other: Locale = locale === 'ko' ? 'en' : 'ko'
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  const links = [
    { href: sectionHref(path, locale, '#tools'), label: t('기능') },
    { href: sectionHref(path, locale, '#editor'), label: t('편집 화면') },
    { href: sectionHref(path, locale, '#how'), label: t('이용 방법') },
    { href: sectionHref(path, locale, '#privacy'), label: t('개인정보') },
    { href: sectionHref(path, locale, '#faq'), label: 'FAQ' },
    { href: localized('/guide', locale), label: t('사용 가이드') },
  ]

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/90 backdrop-blur">
      <div className="page-shell flex h-16 items-center justify-between gap-5">
        <Wordmark className="text-[19px]" href={localized('/', locale)} />

        <nav aria-label={t('주요 메뉴')} className="hidden items-center gap-7 lg:flex">
          {links.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className={`text-[13px] text-muted-foreground transition-colors hover:text-foreground ${focusRing}`}
            >
              {link.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <a
            href={localized(path, other)}
            hrefLang={other}
            lang={other}
            aria-label={other === 'en' ? 'Switch to English' : '한국어로 전환'}
            className={`inline-flex h-9 items-center gap-1.5 border border-border px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground hover:text-foreground ${focusRing}`}
          >
            <Languages aria-hidden="true" className="size-3.5" />
            {other === 'en' ? 'EN' : '한국어'}
          </a>
          <Link
            href="/app"
            className={`hidden h-9 items-center gap-1.5 bg-foreground px-3.5 text-[13px] font-semibold text-background transition-opacity hover:opacity-85 sm:inline-flex ${focusRing}`}
          >
            {t('도구 열기')}
            <ArrowUpRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      </div>

      <nav
        aria-label={t('섹션 메뉴')}
        className="scroll-slim page-shell flex items-center gap-6 overflow-x-auto border-t border-border/70 py-2.5 lg:hidden"
      >
        {links.map((link) => (
          <a
            key={link.label}
            href={link.href}
            className="shrink-0 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {link.label}
          </a>
        ))}
        <Link href="/app" className="shrink-0 text-xs font-semibold text-foreground">
          {t('도구 열기')}
        </Link>
      </nav>
    </header>
  )
}

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-background/45">{title}</h3>
      <ul className="mt-4 grid gap-2.5">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              className="rounded-[2px] text-[13px] text-background/65 transition-colors hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function SiteFooter({ locale }: { locale: Locale }) {
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  return (
    <footer className="bg-foreground text-background">
      <div className="page-shell pt-16 lg:pt-20">
        <div className="grid gap-12 pb-14 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-4">
            <Wordmark className="text-[24px] text-background" href={localized('/', locale)} />
            <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-background/45">
              Less paperwork, more life.
            </p>
            <p className="mt-5 max-w-xs text-pretty text-[13.5px] leading-relaxed text-background/65">
              {t('PDF 편집, 서명, 변환, 제출 전 검증을 브라우저 안에서 끝내는 문서 작업 도구입니다.')}
            </p>
            <Link
              href="/app"
              className="mt-7 inline-flex h-10 items-center gap-2 bg-background px-4 text-[13px] font-semibold text-foreground transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50"
            >
              {t('작업 공간 열기')}
              <ArrowUpRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>

          <nav aria-label={t('도구')} className="lg:col-span-4">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.16em] text-background/45">
              {t('도구')}
            </h3>
            <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2.5">
              {toolNav.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="rounded-[2px] text-[13px] text-background/65 transition-colors hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50"
                  >
                    {t(item.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="grid grid-cols-2 gap-8 lg:col-span-4">
            <FooterColumn
              title={t('안내')}
              links={[
                { href: localized('/features', locale), label: t('기능별 안내') },
                { href: localized('/guide', locale), label: UI.guide[locale] },
                { href: localized('/faq', locale), label: UI.faq[locale] },
                { href: localized('/beta', locale), label: UI.beta[locale] },
                { href: localized('/contact', locale), label: t('문의') },
              ]}
            />
            <FooterColumn
              title={t('운영')}
              links={[
                { href: localized('/', locale), label: t('홈') },
                { href: '/app', label: t('작업 공간') },
                { href: '/app/documents', label: t('내 문서') },
                { href: '/app/settings', label: t('설정 및 개인정보') },
                { href: localized('/privacy', locale), label: UI.privacy[locale] },
                { href: localized('/terms', locale), label: UI.terms[locale] },
              ]}
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-background/15 py-6 text-xs text-background/50 sm:flex-row sm:items-center sm:justify-between">
          <p>{t('© {0} PAPERLY. 모든 문서 처리는 이 기기에서 실행됩니다.', [new Date().getFullYear()])}</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em]">
            paperly.pages.dev
          </p>
        </div>
      </div>
    </footer>
  )
}
