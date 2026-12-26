import Link from 'next/link'
import { Check, Minus } from 'lucide-react'
import { HeroDrop } from '@/components/landing/hero-drop'
import { ProductTour } from '@/components/landing/product-tour'
import { ToolFinder } from '@/components/landing/tool-finder'
import { HomeLocale } from '@/components/marketing/client-locale'
import { JsonLd } from '@/components/marketing/json-ld'
import { SiteFooter, SiteHeader } from '@/components/marketing/site-chrome'
import { Mascot } from '@/components/doitgo/mascot'
import { toolById } from '@/lib/tools'
import { tr, type Locale } from '@/lib/i18n'
import { localized, SITE_URL } from '@/lib/site/config'

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
const primary = `inline-flex h-12 items-center justify-center rounded-[4px] bg-foreground px-6 text-[15px] font-semibold text-background transition-opacity hover:opacity-85 ${ring}`
const secondary = `inline-flex h-12 items-center justify-center rounded-[4px] border border-foreground bg-background px-6 text-[15px] font-semibold transition-colors hover:bg-muted ${ring}`
const h2 = 'text-balance text-[28px] font-bold leading-[1.15] tracking-[-0.04em] sm:text-[36px] xl:text-[42px]'
const lead = 'text-pretty text-[16px] leading-[1.7] text-muted-foreground'
const textLink = `tap rounded-[2px] font-medium underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground ${ring}`

function jsonLd(locale: Locale) {
  const url = SITE_URL + localized('/', locale)
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${SITE_URL}/#org`, name: 'LY STUDIO', brand: { '@type': 'Brand', name: 'DOITGO', slogan: 'Do it. On the go.' }, url: SITE_URL, logo: `${SITE_URL}/icons/icon-512.png` },
      { '@type': 'WebSite', '@id': `${SITE_URL}/#website`, name: 'DOITGO', url: SITE_URL, inLanguage: ['ko', 'en'], publisher: { '@id': `${SITE_URL}/#org` } },
      {
        '@type': 'SoftwareApplication',
        name: 'DOITGO',
        url,
        inLanguage: locale,
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web browser',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        publisher: { '@id': `${SITE_URL}/#org` },
      },
    ],
  }
}

type ScopeStatus = 'support' | 'partial' | 'unsupported'

function scopeRows(t: (text: string) => string): { task: string; detail: string; status: ScopeStatus }[] {
  return [
    { task: t('PDF 편집'), detail: t('본문 글자 수정, 텍스트 · 이미지 · 서명 추가, 양식 입력, 찾아 바꾸기, 쪽 번호 · 워터마크, 영구 가림'), status: 'support' },
    { task: t('서명'), detail: t('직접 그려 저장하고 PDF 위에 배치'), status: 'support' },
    { task: t('PDF 페이지 정리'), detail: t('병합 · 분할 · 추출 · 회전'), status: 'support' },
    { task: t('PDF · 이미지 · 텍스트 변환'), detail: t('이미지 ↔ PDF, PDF → 텍스트'), status: 'support' },
    { task: t('문서 서식 · 입사지원서'), detail: t('규칙 기반 서식과 입력 정보로 새 PDF 문서를 만듭니다.'), status: 'support' },
    { task: t('문자 인식(OCR) · 압축 · 비밀번호'), detail: t('한국어 · 영어 스캔 문서를 검색되는 PDF로, 이미지 재압축, 암호 설정과 해제'), status: 'support' },
    { task: t('한글 문서 (HWP · HWPX)'), detail: t('문단과 표 칸의 글자 수정, 확인란 · 서명 · 도장, HWP · HWPX · PDF로 저장. 글꼴과 표 모양 편집은 없습니다.'), status: 'partial' },
    { task: t('Excel (XLSX)'), detail: t('원본 서식을 지키는 셀 · 수식 · 시트 편집, 정렬 · 필터 · 자료 합치기. 차트와 피벗은 보존만 됩니다.'), status: 'partial' },
    { task: t('Word · Excel · PowerPoint 변환'), detail: t('내용과 표 구조를 옮기는 변환. 디자인과 쪽 배치는 달라질 수 있습니다.'), status: 'partial' },
    { task: t('인증서 전자서명 · DRM 문서'), detail: t('신원을 확인하는 전자서명과 보호된 배포용 문서는 다루지 않습니다.'), status: 'unsupported' },
    { task: t('클라우드 동기화 · 공동 편집'), detail: t('문서는 이 기기에만 저장됩니다. 계정과 동기화 기능은 없습니다.'), status: 'unsupported' },
  ]
}

function faqs(t: (text: string) => string) {
  return [
    {
      question: t('파일이 서버로 업로드되나요?'),
      answer: t('아니요. DOITGO는 파일을 서버로 전송하지 않습니다. PDF 렌더링, 편집, 변환, 서명, 검증까지 모든 처리가 브라우저 안에서 실행됩니다.'),
    },
    {
      question: t('회원가입이 필요한가요?'),
      answer: t('없습니다. 계정 없이 바로 사용합니다. 문서와 서명은 브라우저의 로컬 저장소에만 보관되며, 브라우저 데이터를 지우면 함께 삭제됩니다. 필요한 파일은 내려받아 기기에 보관하세요.'),
    },
    {
      question: t('HWP 파일을 PDF로 변환할 수 있나요?'),
      answer: t('네. HWP와 HWPX를 열어 배치를 유지한 PDF로 바꿉니다. 한컴 글꼴이 없는 기기에서는 비슷한 글꼴로 바뀌므로 제출 전에 확인해 주세요. 배포용·DRM 문서는 열 수 없습니다.'),
    },
    {
      question: t('PDF의 원본 글자를 직접 수정할 수 있나요?'),
      answer: t('네. 줄 단위로 원래 글자를 지우고 새 글자를 넣습니다. 원본과 같은 글꼴이 없으면 비슷한 글꼴로 바뀌고, 문단 전체가 자동으로 다시 흐르지는 않습니다. 스캔 문서는 먼저 문자 인식(OCR)을 실행하세요.'),
    },
    {
      question: t('작업한 파일은 어디에 저장되나요?'),
      answer: t('결과물은 내 문서에 저장되고, 설정에 따라 기기로도 자동 다운로드됩니다. 저장된 문서는 내 문서에서 다시 열어 편집하거나 내려받을 수 있습니다.'),
    },
    {
      question: t('스마트폰이나 태블릿에서도 사용할 수 있나요?'),
      answer: t('네. 데스크톱에 맞춘 작업 공간이지만 화면이 좁으면 사이드바와 설정 패널을 접고, 하단 도구 막대로 같은 작업을 할 수 있습니다.'),
    },
  ]
}

function ScopeBadge({ status, t }: { status: ScopeStatus; t: (text: string) => string }) {
  if (status === 'support') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium">
        <span className="flex size-4 items-center justify-center rounded-full bg-foreground text-background">
          <Check aria-hidden="true" className="size-2.5" strokeWidth={3} />
        </span>
        {t('지원')}
      </span>
    )
  }
  if (status === 'partial') {
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium">
        <span className="flex size-4 items-center justify-center rounded-full border border-foreground">
          <span className="block size-[5px] rounded-full bg-foreground" />
        </span>
        {t('일부 지원')}
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-muted-foreground">
      <span className="flex size-4 items-center justify-center rounded-full border border-dashed border-muted-foreground">
        <Minus aria-hidden="true" className="size-2.5" />
      </span>
      {t('미지원')}
    </span>
  )
}

function Hero({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const quick = [
    ['edit-pdf', 'PDF 편집'], ['sign', '서명'], ['merge', '병합'], ['split', '분할'],
    ['office-to-pdf', '변환'], ['compress', '압축'], ['hwp', '한글'], ['sheet', 'Excel'],
  ] as const
  return (
    <section aria-labelledby="hero-title">
      <div className="page-shell grid gap-10 pb-10 pt-10 sm:pt-14 lg:grid-cols-12 lg:items-center lg:gap-14 lg:pb-14 lg:pt-14 xl:gap-20">
        <div className="lg:col-span-6">
          <h1 id="hero-title" className="text-[clamp(2.375rem,4.9vw,5.25rem)] font-bold leading-[1.1] tracking-[-0.05em]">
            {t('PDF도 한글 문서도,')}
            <br />
            {t('고쳐서 바로')}
            <br />
            {t('제출하세요.')}
          </h1>
          <p className="mt-6 max-w-[34rem] text-pretty text-[17px] leading-[1.65] text-muted-foreground xl:text-[19px]">
            {t('편집, 서명, 변환, 제출 전 점검을 브라우저 안에서 끝냅니다. 가입도 설치도 없고, 파일은 서버로 보내지 않습니다.')}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/app" className={`${primary} max-sm:flex-1`}>{t('작업 공간 열기')}</Link>
            <a href="#tools" className={`${secondary} max-sm:flex-1`}>{t('기능 찾기')}</a>
          </div>
        </div>
        <div className="lg:col-span-6">
          <HeroDrop locale={locale} />
        </div>
      </div>

      <nav aria-label={t('자주 쓰는 기능')} className="border-y border-border">
        <ul className="page-shell grid grid-cols-4 max-lg:py-3 lg:grid-cols-8 lg:divide-x lg:divide-border">
          {quick.map(([id, label]) => {
            const tool = toolById(id)
            const Icon = tool.icon
            const href = id === 'office-to-pdf' ? '/app/convert' : tool.href
            return (
              <li key={id}>
                <Link href={href} className={`flex h-20 flex-col items-center justify-center gap-2 text-center text-[14px] font-semibold tracking-[-0.02em] transition-colors hover:bg-foreground hover:text-background lg:h-24 lg:text-[15px] ${ring}`}>
                  <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
                  {t(label)}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </section>
  )
}

function Purposes({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const groups = [
    { title: t('취업 준비'), text: t('지원서를 쓰고 양식을 채운 뒤, 내기 전에 빠진 곳을 확인합니다.'), links: [
      { label: t('입사지원서 새로 쓰기'), href: '/app/apply' }, { label: t('한글 지원서 양식 채우기'), href: '/app/hwp' },
      { label: t('지원서에 서명 넣기'), href: '/app/signature' }, { label: t('내기 전에 점검하기'), href: '/app/validate' } ] },
    { title: t('공공행정'), text: t('한글 공문서를 고치고, 공개할 문서의 개인정보를 지웁니다.'), links: [
      { label: t('한글 공문서 고치기'), href: '/app/hwp' }, { label: t('공문서 서식 맞추기'), href: '/app/format' },
      { label: t('한글 문서를 PDF로'), href: '/app/convert?to=pdf' }, { label: t('개인정보 완전히 지우기'), href: '/editor?tool=redact' } ] },
    { title: t('업무'), text: t('계약서와 정산표를 오가며 필요한 만큼만 고칩니다.'), links: [
      { label: t('계약서에 서명하기'), href: '/app/signature' }, { label: t('Excel 정산표 고치기'), href: '/app/sheet' },
      { label: t('여러 PDF 하나로 합치기'), href: '/app/organize?mode=merge' }, { label: t('쪽 번호와 워터마크 넣기'), href: '/app/batch?job=decor' } ] },
    { title: t('학업'), text: t('보고서 모양을 맞추고, 스캔한 자료를 찾을 수 있게 만듭니다.'), links: [
      { label: t('보고서 서식 맞추기'), href: '/app/format' }, { label: t('스캔 자료 글자 인식하기'), href: '/app/batch?job=ocr' },
      { label: t('필요한 쪽만 뽑기'), href: '/app/organize?mode=extract' }, { label: t('제출 용량에 맞게 줄이기'), href: '/app/batch?job=compress' } ] },
  ]
  return (
    <section id="purpose" aria-labelledby="purpose-title" className="scroll-mt-20 border-t border-border bg-muted/60">
      <div className="page-shell py-16 lg:py-24">
        <h2 id="purpose-title" className={h2}>{t('하려는 일에서 시작하세요')}</h2>
        <div className="mt-10 grid gap-x-10 gap-y-12 sm:grid-cols-2 xl:grid-cols-4 xl:gap-x-12">
          {groups.map((group) => (
            <section key={group.title} aria-label={group.title} className="border-t-2 border-foreground pt-5">
              <h3 className="text-[22px] font-bold tracking-[-0.035em]">{group.title}</h3>
              <p className="mt-2 text-pretty text-[15px] leading-relaxed text-muted-foreground xl:min-h-[4.9em]">{group.text}</p>
              <ul className="mt-4">
                {group.links.map((link) => (
                  <li key={link.label} className="border-t border-foreground/15">
                    <Link href={link.href} className={`flex min-h-12 items-center text-[16px] font-medium tracking-[-0.015em] underline-offset-4 hover:underline ${ring}`}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </section>
  )
}

function Promises({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const items = [
    { title: t('파일을 올리지 않습니다'), text: t('열기부터 저장까지 이 기기의 브라우저에서 처리합니다. 문서와 서명은 브라우저 저장소에만 있고, 설정에서 한 번에 지울 수 있습니다.') },
    { title: t('원본을 덮어쓰지 않습니다'), text: t('편집본은 새 문서로 저장합니다. 다시 저장하면 이전 버전이 남아 되돌릴 수 있습니다.') },
    { title: t('저장하기 전에 비교합니다'), text: t('PDF를 저장할 때 고치지 않은 부분이 달라졌는지 검사하고, 달라졌으면 먼저 보여 드립니다.') },
    { title: t('안 되는 것은 안 된다고 씁니다'), text: t('변환할 때 무엇이 유지되고 무엇이 달라지는지 미리 알려 드립니다. 아래 지원 범위가 그 전부입니다.') },
  ]
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="scroll-mt-20 bg-foreground text-background">
      <div className="page-shell py-16 lg:py-24">
        <h2 id="privacy-title" className={h2}>{t('중요한 서류니까 지키는 네 가지')}</h2>
        <dl className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:mt-14 xl:grid-cols-4 xl:gap-x-12">
          {items.map((item) => (
            <div key={item.title} className="border-t border-background/40 pt-5">
              <dt className="text-[19px] font-semibold tracking-[-0.03em]">{item.title}</dt>
              <dd className="mt-3 text-pretty text-[15px] leading-[1.7] text-background/70">{item.text}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-10 flex flex-wrap gap-x-7 gap-y-2 text-[15px] font-medium">
          <Link href={localized('/privacy', locale)} className="tap underline decoration-background/40 underline-offset-4 hover:decoration-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/60">{t('개인정보처리방침')}</Link>
          <Link href="/app/settings" className="tap underline decoration-background/40 underline-offset-4 hover:decoration-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/60">{t('저장한 문서 관리하고 지우기')}</Link>
        </p>
      </div>
    </section>
  )
}

function Scope({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <section id="scope" aria-labelledby="scope-title" className="scroll-mt-20">
      <div className="page-shell grid gap-10 py-16 lg:grid-cols-12 lg:gap-14 lg:py-24">
        <div className="lg:col-span-4">
          <h2 id="scope-title" className={h2}>{t('할 수 있는 일과 없는 일')}</h2>
          <p className={`mt-5 max-w-[30rem] ${lead}`}>{t('자동 시험으로 확인한 기능만 ‘지원’으로 적었습니다. 제출 전에는 결과 파일을 한 번 열어 확인해 주세요.')}</p>
        </div>
        <ul className="border-t border-foreground lg:col-span-8">
          {scopeRows(t).map((row) => (
            <li key={row.task} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1.5 border-b border-border py-4 lg:grid-cols-[15rem_minmax(0,1fr)_6rem] lg:items-baseline">
              <h3 className="text-[16px] font-semibold tracking-[-0.02em]">{row.task}</h3>
              <p className="text-pretty text-[15px] leading-relaxed text-muted-foreground max-lg:order-3 max-lg:col-span-2">{row.detail}</p>
              <ScopeBadge status={row.status} t={t} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Faq({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 border-t border-border">
      <div className="page-shell grid gap-8 py-16 lg:grid-cols-12 lg:gap-14 lg:py-24">
        <div className="lg:col-span-4">
          <h2 id="faq-title" className={h2}>{t('자주 묻는 질문')}</h2>
          <p className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
            <Link href={localized('/guide', locale)} className={textLink}>{t('사용 가이드')}</Link>
            <Link href={localized('/faq', locale)} className={textLink}>{t('질문 더 보기')}</Link>
            <Link href={localized('/contact', locale)} className={textLink}>{t('문의')}</Link>
          </p>
        </div>
        <div className="border-t border-foreground lg:col-span-8">
          {faqs(t).map((faq) => (
            <details key={faq.question} className="group border-b border-border">
              <summary className={`flex cursor-pointer list-none items-center justify-between gap-6 py-5 ${ring}`}>
                <span className="text-pretty text-[17px] font-semibold leading-snug tracking-[-0.02em]">{faq.question}</span>
                <span aria-hidden="true" className="relative flex size-4 shrink-0 items-center justify-center">
                  <span className="absolute h-[1.5px] w-3.5 bg-foreground" />
                  <span className="absolute h-3.5 w-[1.5px] bg-foreground transition-transform duration-200 group-open:rotate-90 group-open:opacity-0" />
                </span>
              </summary>
              <p className="max-w-[44rem] pb-6 pr-8 text-pretty text-[15px] leading-[1.75] text-muted-foreground">{faq.answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

function Closing({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <section aria-labelledby="closing-title" className="border-t border-border bg-muted/60">
      <div className="page-shell flex flex-col gap-8 py-14 sm:flex-row sm:items-center lg:py-20">
        <Mascot className="size-20 lg:size-28" />
        <h2 id="closing-title" className={`${h2} flex-1`}>{t('오늘 낼 서류가 있나요?')}</h2>
        <div className="flex flex-wrap gap-3">
          <Link href="/app" className={`${primary} max-sm:flex-1`}>{t('작업 공간 열기')}</Link>
          <Link href="/editor" className={`${secondary} max-sm:flex-1`}>{t('PDF 편집하기')}</Link>
        </div>
      </div>
    </section>
  )
}

export function Landing({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <div className="min-h-dvh bg-background">
      <JsonLd data={jsonLd(locale)} />
      {locale === 'ko' ? <HomeLocale /> : null}
      <a href="#hero-title" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-[3px] focus:bg-foreground focus:px-3 focus:py-2 focus:text-sm focus:text-background">
        {t('본문으로 건너뛰기')}
      </a>
      <SiteHeader locale={locale} path="/" />
      <main>
        <Hero locale={locale} />
        <section id="tools" aria-labelledby="tools-title" className="scroll-mt-20">
          <div className="page-shell py-16 lg:py-24"><ToolFinder locale={locale} /></div>
        </section>
        <Purposes locale={locale} />
        <section id="editor" aria-labelledby="tour-title" className="scroll-mt-20 border-t border-border">
          <div className="page-shell py-16 lg:py-24">
            <h2 id="tour-title" className={h2}>{t('이렇게 생긴 화면에서 일합니다')}</h2>
            <div className="mt-8 lg:mt-12"><ProductTour locale={locale} /></div>
          </div>
        </section>
        <Promises locale={locale} />
        <Scope locale={locale} />
        <Faq locale={locale} />
        <Closing locale={locale} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  )
}
