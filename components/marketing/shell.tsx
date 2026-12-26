import { SiteFooter, SiteHeader } from '@/components/marketing/site-chrome'
import { Analytics } from '@/components/marketing/analytics'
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
      <main className="page-shell flex-1 py-10 lg:py-16">{children}</main>
      <SiteFooter locale={locale} />
      <Analytics />
    </div>
  )
}
