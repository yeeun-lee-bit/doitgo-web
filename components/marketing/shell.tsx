import { SiteFooter, SiteHeader } from '@/components/marketing/site-chrome'
import type { Locale } from '@/lib/i18n'

export function MarketingShell({
  locale,
  path,
  children,
}: {
  locale: Locale
  path: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <SiteHeader locale={locale} path={path} />
      <main className="mx-auto w-full max-w-[1040px] flex-1 px-5 py-12 sm:px-8 lg:py-16">{children}</main>
      <SiteFooter locale={locale} />
    </div>
  )
}
