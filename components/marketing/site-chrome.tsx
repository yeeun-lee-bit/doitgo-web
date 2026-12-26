import Link from 'next/link'
import { Languages } from 'lucide-react'
import { SiteMenu } from '@/components/marketing/site-menu'
import { ToolsMenu } from '@/components/marketing/tools-menu'
import { Mascot } from '@/components/doitgo/mascot'
import { Wordmark } from '@/components/doitgo/wordmark'
import { TOOL_CATEGORIES, TOOLS, type ToolCategory } from '@/lib/tools'
import { tr, type Locale } from '@/lib/i18n'
import { localized } from '@/lib/site/config'
import { UI } from '@/lib/site/content'

const focusRing = 'rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'

function sectionHref(path: string, locale: Locale, hash: string) {
  return path === '/' ? hash : `${localized('/', locale)}${hash}`
}

export function SiteHeader({ locale, path = '/' }: { locale: Locale; path?: string }) {
  const other: Locale = locale === 'ko' ? 'en' : 'ko'
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  const direct = [
    { href: '/editor', label: t('PDF 편집') },
    { href: '/app/convert', label: t('변환') },
    { href: '/app/hwp', label: t('한글 문서') },
    { href: '/app/sheet', label: 'Excel' },
  ]
  const more = [
    { href: localized('/guide', locale), label: t('사용 가이드') },
    { href: sectionHref(path, locale, '#scope'), label: t('지원 범위') },
  ]
  const link = `h-10 items-center whitespace-nowrap px-3 text-[15px] transition-colors hover:bg-muted ${focusRing}`

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background">
      <div className="page-shell flex h-16 items-center gap-4 lg:gap-6">
        <span className="flex items-center gap-2">
          <Mascot className="size-6" />
          <Wordmark className="text-[20px]" href={localized('/', locale)} />
        </span>

        <nav aria-label={t('주요 메뉴')} className="hidden flex-1 items-center lg:flex">
          <ToolsMenu locale={locale} />
          {direct.map((item) => <Link key={item.href} href={item.href} className={`inline-flex ${link}`}>{item.label}</Link>)}
          <span aria-hidden="true" className="mx-2 h-4 w-px bg-border" />
          {more.map((item, index) => <Link key={item.href} href={item.href} className={`${index === 0 ? 'inline-flex' : 'hidden xl:inline-flex'} ${link} text-muted-foreground hover:text-foreground`}>{item.label}</Link>)}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <a
            href={localized(path, other)}
            hrefLang={other}
            lang={other}
            aria-label={other === 'en' ? 'EN — Switch to English' : '한국어 — 한국어로 바꾸기'}
            className={`inline-flex h-10 items-center gap-1.5 px-2.5 text-[14px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground max-lg:h-11 max-lg:px-3 ${focusRing}`}
          >
            <Languages aria-hidden="true" className="size-4" />
            {other === 'en' ? 'EN' : '한국어'}
          </a>
          <Link href="/app/documents" className={`${link} hidden xl:inline-flex`}>{t('내 문서')}</Link>
          <Link
            href="/app"
            className={`hidden h-10 items-center bg-foreground px-4 text-[15px] font-semibold text-background transition-opacity hover:opacity-85 max-lg:h-11 sm:inline-flex ${focusRing}`}
          >
            {t('작업 공간 열기')}
          </Link>
          <SiteMenu
            label={t('메뉴')}
            links={[
              { href: '/app', label: t('작업 공간 열기') },
              { href: sectionHref(path, locale, '#tools'), label: t('모든 기능') },
              ...direct,
              { href: '/app/documents', label: t('내 문서') },
              ...more,
              { href: localized('/faq', locale), label: UI.faq[locale] },
            ]}
          />
        </div>
      </div>
    </header>
  )
}

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <h2 className="text-[14px] font-semibold">{title}</h2>
      <ul className="mt-3 grid gap-2 max-lg:gap-0">
        {links.map((link) => (
          <li key={link.label}>
            <Link href={link.href} className="tap rounded-[2px] text-[14px] text-background/70 transition-colors hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50">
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
  const other: Locale = locale === 'ko' ? 'en' : 'ko'
  const tools = (id: ToolCategory) => TOOLS.filter((tool) => tool.category === id).map((tool) => ({ href: tool.href, label: t(tool.label) }))
  const title = (id: ToolCategory) => t(TOOL_CATEGORIES.find((group) => group.id === id)!.label)
  return (
    <footer className="bg-foreground text-background">
      <div className="page-shell pt-14 lg:pt-20">
        <div className="grid gap-12 pb-14 xl:grid-cols-[minmax(0,17rem)_minmax(0,1fr)] xl:gap-20">
          <div>
            <div className="flex items-center gap-3">
              <Mascot className="size-7" />
              <p className="text-[24px] font-bold leading-[1.1] tracking-[-0.05em]">Do it. On the go.</p>
            </div>
            <p className="mt-4 max-w-xs text-pretty text-[14px] leading-relaxed text-background/70">
              {t('PDF 편집, 서명, 변환, 제출 전 검증을 브라우저 안에서 끝내는 문서 작업 도구입니다.')}
            </p>
          </div>
          <nav aria-label={t('사이트 메뉴')} className="grid grid-cols-2 gap-x-8 gap-y-10 sm:grid-cols-3 lg:grid-cols-5">
            <FooterColumn title={title('edit')} links={tools('edit')} />
            <FooterColumn title={title('organize')} links={tools('organize')} />
            <FooterColumn title={title('convert')} links={tools('convert')} />
            <div className="grid content-start gap-10">
              <FooterColumn title={title('office')} links={tools('office')} />
              <FooterColumn title={title('write')} links={tools('write')} />
            </div>
            <FooterColumn
              title={t('두잇고')}
              links={[
                { href: '/app', label: t('작업 공간') },
                { href: '/app/documents', label: t('내 문서') },
                { href: localized('/features', locale), label: t('기능별 안내') },
                { href: localized('/guide', locale), label: UI.guide[locale] },
                { href: localized('/faq', locale), label: UI.faq[locale] },
                { href: localized('/how-it-works', locale), label: t('파일 처리 방식') },
                { href: localized('/beta', locale), label: UI.beta[locale] },
                { href: localized('/contact', locale), label: t('문의') },
              ]}
            />
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-background/20 py-6 text-[13px] text-background/65">
          <p>{t('© {0} LY STUDIO. 문서는 이 기기에서만 처리합니다.', [new Date().getFullYear()])}</p>
          <p className="flex flex-wrap items-center gap-x-6">
            {[{ href: localized('/privacy', locale), label: UI.privacy[locale] }, { href: localized('/terms', locale), label: UI.terms[locale] }].map((item) => (
              <Link key={item.href} href={item.href} className="tap rounded-[2px] hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50">{item.label}</Link>
            ))}
            <a href={localized('/', other)} hrefLang={other} lang={other} className="tap rounded-[2px] hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50">{other === 'en' ? 'English' : '한국어'}</a>
          </p>
        </div>
      </div>
    </footer>
  )
}
