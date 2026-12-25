import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react'
import { FeedbackForm } from '@/components/marketing/feedback-form'
import { JsonLd } from '@/components/marketing/json-ld'
import { MarketingShell } from '@/components/marketing/shell'
import { tr, type Locale } from '@/lib/i18n'
import { localized, SITE_URL } from '@/lib/site/config'
import { FEATURES, GENERAL_FAQ, UI, type Feature, type Text } from '@/lib/site/content'

const h1 = 'mt-4 text-balance text-[34px] font-extrabold leading-[1.06] tracking-[-0.04em] sm:text-[48px]'
const h2 = 'text-[19px] font-bold tracking-[-0.02em] sm:text-[22px]'
const lead = 'mt-5 max-w-2xl text-pretty text-[16px] leading-relaxed text-muted-foreground'
const ctaPrimary =
  'inline-flex h-10 items-center gap-2 rounded-[3px] bg-foreground px-4 text-sm font-semibold text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
const ctaSecondary =
  'inline-flex h-10 items-center gap-2 rounded-[3px] border border-foreground bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
const linkClass =
  'rounded-[2px] text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'

const eyebrowClass = 'font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground'

function Breadcrumb({ locale, path, current }: { locale: Locale; path: string; current: string }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <nav aria-label={t('현재 위치')} className={eyebrowClass}>
      <Link href={localized('/', locale)} className="rounded-[2px] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
        {t('홈')}
      </Link>{' '}
      <span aria-hidden="true">/</span>{' '}
      <Link href={localized(path, locale)} className="rounded-[2px] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
        {t('기능별 안내')}
      </Link>{' '}
      <span aria-hidden="true">/</span> <span className="text-foreground">{current}</span>
    </nav>
  )
}

function Faq({ items, locale }: { items: { q: Text; a: Text }[]; locale: Locale }) {
  return (
    <dl className="mt-5 border-t border-foreground">
      {items.map((item) => (
        <div key={item.q.en} className="border-b border-border py-5">
          <dt className="text-pretty text-[15px] font-semibold">{item.q[locale]}</dt>
          <dd className="mt-2 max-w-2xl text-pretty text-[14px] leading-relaxed text-muted-foreground">
            {item.a[locale]}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export function FeatureList({ locale, except }: { locale: Locale; except?: string }) {
  return (
    <ul className="mt-6 grid gap-3 sm:grid-cols-2">
      {FEATURES.filter((f) => f.slug !== except).map((f) => (
        <li key={f.slug}>
          <Link
            href={localized(`/features/${f.slug}`, locale)}
            className="group flex h-full flex-col rounded-[4px] border border-border p-4 transition-colors hover:border-foreground focus-visible:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <span className="flex items-center justify-between gap-3">
              <span className="text-[14px] font-semibold">{f.name[locale]}</span>
              <ArrowUpRight
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground"
              />
            </span>
            <span className="mt-1.5 text-pretty text-[12.5px] leading-relaxed text-muted-foreground">
              {f.title[locale]}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function FeaturesIndexPage({ locale }: { locale: Locale }) {
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  return (
    <MarketingShell locale={locale} path="/features">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: `PAPERLY — ${t('기능별 안내')}`,
          url: SITE_URL + localized('/features', locale),
          inLanguage: locale,
          hasPart: FEATURES.map((f) => ({
            '@type': 'WebPage',
            name: f.name[locale],
            url: SITE_URL + localized(`/features/${f.slug}`, locale),
          })),
        }}
      />
      <p className={eyebrowClass}>Features</p>
      <h1 className={h1}>{t('기능별 안내')}</h1>
      <p className={lead}>
        {t('PAPERLY가 실제로 지원하는 작업과 지원하지 않는 범위를 기능별로 정리했습니다. 각 문서에서 사용 방법과 한계를 확인하세요.')}
      </p>

      <ul className="mt-12 border-t border-foreground">
        {FEATURES.map((feature, index) => (
          <li key={feature.slug} className="border-b border-border">
            <Link
              href={localized(`/features/${feature.slug}`, locale)}
              className="group grid gap-2 py-5 transition-colors sm:grid-cols-[3rem_minmax(0,1fr)_2rem] sm:items-start sm:gap-4"
            >
              <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="min-w-0">
                <span className="block text-[20px] font-semibold tracking-[-0.03em] group-hover:underline group-hover:underline-offset-4">
                  {feature.name[locale]}
                </span>
                <span className="mt-1.5 block text-pretty text-[13.5px] leading-relaxed text-muted-foreground">
                  {feature.description[locale]}
                </span>
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="hidden size-5 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-foreground sm:block"
              />
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Link href="/app" className={ctaPrimary}>
          {t('작업 공간 열기')}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        <Link href={localized('/guide', locale)} className={linkClass}>
          {t('사용 가이드 보기')}
        </Link>
      </div>
    </MarketingShell>
  )
}

export function FeaturePage({ feature, locale }: { feature: Feature; locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const path = `/features/${feature.slug}`
  return (
    <MarketingShell locale={locale} path={path}>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: `PAPERLY — ${feature.name[locale]}`,
          description: feature.description[locale],
          url: SITE_URL + localized(path, locale),
          inLanguage: locale,
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web browser',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        }}
      />
      <Breadcrumb locale={locale} path="/features" current={feature.name[locale]} />
      <p className={`${eyebrowClass} mt-8`}>Feature — {feature.name[locale]}</p>
      <h1 className={h1}>{feature.title[locale]}</h1>
      <p className={lead}>{feature.description[locale]}</p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <a className={ctaPrimary} href={feature.app}>
          {UI.open[locale]}
          <ArrowRight aria-hidden="true" className="size-4" />
        </a>
        <Link className={ctaSecondary} href={localized('/features', locale)}>
          {t('다른 기능 보기')}
        </Link>
      </div>

      <div className="mt-14 grid gap-10 border-t border-foreground pt-8 lg:grid-cols-2 lg:gap-14">
        <section aria-labelledby="feature-how">
          <h2 id="feature-how" className={h2}>{UI.how[locale]}</h2>
          <ol className="mt-4 border-t border-border">
            {feature.steps[locale].map((step, index) => (
              <li key={step} className="flex items-start gap-3 border-b border-border py-3.5">
                <span className="mt-0.5 font-mono text-[11px] tabular-nums text-muted-foreground">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-pretty text-[14px] leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="feature-limits">
          <h2 id="feature-limits" className={h2}>{UI.limits[locale]}</h2>
          <ul className="mt-4 border-t border-border">
            {feature.limits[locale].map((item) => (
              <li key={item} className="flex items-start gap-3 border-b border-border py-3.5">
                <span aria-hidden="true" className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-muted-foreground">
                  <span className="block h-[1.5px] w-2 bg-muted-foreground" />
                </span>
                <span className="text-pretty text-[14px] leading-relaxed text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-start gap-2 text-pretty text-[12.5px] leading-relaxed text-muted-foreground">
            <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            {t('모든 처리는 이 브라우저 안에서 실행되며 파일은 서버로 전송되지 않습니다.')}
          </p>
        </section>
      </div>

      <section aria-labelledby="feature-faq" className="mt-14">
        <h2 id="feature-faq" className={h2}>{UI.faq[locale]}</h2>
        <Faq items={feature.faq} locale={locale} />
      </section>

      <section aria-labelledby="feature-related" className="mt-14">
        <div className="flex items-end justify-between gap-4">
          <h2 id="feature-related" className={h2}>{UI.related[locale]}</h2>
          <Link href={localized('/features', locale)} className={`${linkClass} text-[13px] font-medium`}>
            {t('전체 기능 보기')}
          </Link>
        </div>
        <FeatureList locale={locale} except={feature.slug} />
      </section>

      <p className="mt-12 border-t border-border pt-6 text-[13.5px] text-muted-foreground">
        {t('사용 중 막힌 부분이 있나요?')}{' '}
        <Link href={localized('/contact', locale)} className={linkClass}>
          {t('문의하기')}
        </Link>
      </p>
    </MarketingShell>
  )
}

export function FaqPage({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <MarketingShell locale={locale} path="/faq">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          inLanguage: locale,
          mainEntity: GENERAL_FAQ.map((f) => ({
            '@type': 'Question',
            name: f.q[locale],
            acceptedAnswer: { '@type': 'Answer', text: f.a[locale] },
          })),
        }}
      />
      <p className={eyebrowClass}>FAQ</p>
      <h1 className={h1}>{UI.faq[locale]}</h1>
      <p className={lead}>
        {t('PAPERLY의 저장 방식, 지원 기능과 한계를 정리했습니다. 더 궁금한 점은 문의에서 알려 주세요.')}
      </p>
      <Faq items={GENERAL_FAQ} locale={locale} />
      <div className="mt-10 flex flex-wrap items-center gap-4">
        <Link href={localized('/guide', locale)} className={ctaSecondary}>
          {UI.guide[locale]}
        </Link>
        <Link href={localized('/contact', locale)} className={ctaSecondary}>
          {t('문의하기')}
        </Link>
      </div>
    </MarketingShell>
  )
}

export function GuidePage({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <MarketingShell locale={locale} path="/guide">
      <p className={eyebrowClass}>Guide</p>
      <h1 className={h1}>{locale === 'ko' ? 'PAPERLY 사용 가이드' : 'PAPERLY guides'}</h1>
      <p className={lead}>
        {locale === 'ko'
          ? '작업별 순서와 지원하지 않는 범위를 정리했습니다. 문서는 브라우저에 저장되므로 중요한 파일은 내려받아 보관하세요.'
          : 'Step-by-step instructions and limits for each task. Documents are stored in your browser, so download important files.'}
      </p>

      <nav aria-label={t('가이드 목록')} className="mt-10 border-t border-foreground">
        {FEATURES.map((f, index) => (
          <section key={f.slug} className="grid gap-4 border-b border-border py-6 lg:grid-cols-12 lg:gap-8">
            <div className="lg:col-span-4">
              <span className="font-mono text-[11px] tracking-[0.14em] text-muted-foreground">
                {String(index + 1).padStart(2, '0')}
              </span>
              <h2 id={`guide-${f.slug}`} className="mt-2 text-[19px] font-semibold tracking-[-0.025em]">
                <Link className={linkClass} href={localized(`/features/${f.slug}`, locale)}>
                  {f.name[locale]}
                </Link>
              </h2>
              <Link
                href={f.app}
                className="mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground"
              >
                {t('도구 열기')}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            </div>
            <div className="lg:col-span-8">
              <ol className="list-decimal space-y-2 pl-5 text-[14px] leading-relaxed">
                {f.steps[locale].map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <p className="mt-3 text-pretty text-[12.5px] leading-relaxed text-muted-foreground">
                {t('지원하지 않는 것')}: {f.limits[locale].join(' · ')}
              </p>
            </div>
          </section>
        ))}
      </nav>
    </MarketingShell>
  )
}

export function BetaPage({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <MarketingShell locale={locale} path="/beta">
      <p className={eyebrowClass}>Beta</p>
      <h1 className={h1}>{locale === 'ko' ? 'PAPERLY 베타 테스터 모집' : 'Help test PAPERLY'}</h1>
      <p className={lead}>
        {locale === 'ko'
          ? '평소 쓰는 PDF로 편집·서명·병합을 해 보고 막힌 점을 알려 주세요. 문서 파일이나 개인정보는 보내지 마세요.'
          : 'Try editing, signing and merging with PDFs you normally use, and tell us where you got stuck. Do not send us your documents or personal data.'}
      </p>
      <ul className="mt-7 border-t border-foreground">
        {(locale === 'ko'
          ? ['휴대폰 또는 컴퓨터의 최신 브라우저', '보상은 정해진 것이 없습니다', '영어 화면의 어색한 표현도 환영합니다']
          : ['A recent browser on phone or computer', 'No payment or reward is offered', 'Reports about awkward wording are welcome']
        ).map((item) => (
          <li key={item} className="flex items-start gap-3 border-b border-border py-3 text-[14px]">
            <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {item}
          </li>
        ))}
      </ul>
      <div className="mt-10 border-t border-foreground pt-8">
        <FeedbackForm locale={locale} />
      </div>
      <p className="mt-8 text-[13px] text-muted-foreground">
        {t('이미 해결 방법이 궁금하다면')}{' '}
        <Link href={localized('/faq', locale)} className={linkClass}>
          {UI.faq[locale]}
        </Link>
        {t('를 먼저 확인해 보세요.')}
      </p>
    </MarketingShell>
  )
}

export function ContactPage({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const preparing = [
    t('어떤 파일을 열려고 했는지, 브라우저와 기기 종류를 함께 알려 주세요.'),
    t('문서 파일이나 개인정보는 보내지 마세요. 문제가 생긴 문서 이름과 상황만 적어 주세요.'),
    t('지원하지 않는 기능은 FAQ와 사용 가이드에 먼저 정리되어 있습니다.'),
  ]
  return (
    <MarketingShell locale={locale} path="/contact">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'ContactPage',
          name: `PAPERLY — ${t('문의')}`,
          url: SITE_URL + localized('/contact', locale),
          inLanguage: locale,
        }}
      />
      <p className={eyebrowClass}>Contact</p>
      <h1 className={h1}>{t('문의')}</h1>
      <p className={lead}>
        {t('PAPERLY 사용 중 막힌 점이나 개선 의견을 알려 주세요. 문서 내용은 보내지 마시고, 상황만 간단히 적어 주세요.')}
      </p>

      <div className="mt-12 grid gap-12 border-t border-foreground pt-8 lg:grid-cols-12 lg:gap-14">
        <div className="space-y-8 lg:col-span-5">
          <section aria-labelledby="contact-before">
            <h2 id="contact-before" className={h2}>
              {t('문의하기 전에')}
            </h2>
            <ul className="mt-4 border-t border-border">
              {preparing.map((item) => (
                <li key={item} className="border-b border-border py-3.5 text-pretty text-[13.5px] leading-relaxed text-muted-foreground">
                  {item}
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="contact-privacy">
            <h2 id="contact-privacy" className={h2}>
              {t('개인정보 안내')}
            </h2>
            <p className="mt-3 text-pretty text-[13.5px] leading-relaxed text-muted-foreground">
              {t('문의에 포함한 내용은 답변을 위해서만 확인합니다. 문서 파일은 브라우저 밖으로 나가지 않으며, 문의 양식은 자동으로 전송되지 않습니다.')}
            </p>
            <p className="mt-3 text-[13.5px]">
              <Link href={localized('/privacy', locale)} className={linkClass}>
                {UI.privacy[locale]}
              </Link>{' '}
              <span className="text-muted-foreground">·</span>{' '}
              <Link href={localized('/faq', locale)} className={linkClass}>
                {UI.faq[locale]}
              </Link>{' '}
              <span className="text-muted-foreground">·</span>{' '}
              <Link href={localized('/guide', locale)} className={linkClass}>
                {UI.guide[locale]}
              </Link>
            </p>
          </section>
        </div>

        <div className="lg:col-span-7">
          <FeedbackForm locale={locale} />
        </div>
      </div>
    </MarketingShell>
  )
}
