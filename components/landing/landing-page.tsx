import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Check, Minus, ShieldCheck } from 'lucide-react'
import { EditorDetailMock } from '@/components/landing/editor-detail-mock'
import { EditorPreview } from '@/components/landing/editor-preview'
import { LandingUpload } from '@/components/landing/landing-upload'
import { SectionIntro } from '@/components/landing/section-intro'
import { HomeLocale } from '@/components/marketing/client-locale'
import { JsonLd } from '@/components/marketing/json-ld'
import { SiteFooter, SiteHeader } from '@/components/marketing/site-chrome'
import { toolNav } from '@/lib/nav'
import { tr, type Locale } from '@/lib/i18n'
import { localized, SITE_URL } from '@/lib/site/config'

const ctaPrimary =
  'inline-flex h-11 items-center gap-2 rounded-[3px] bg-foreground px-5 text-sm font-semibold text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
const ctaSecondary =
  'inline-flex h-11 items-center rounded-[3px] border border-foreground bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'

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
  const facts = [
    { label: 'Upload', value: t('없음') },
    { label: 'Processing', value: t('이 기기에서') },
    { label: 'Price', value: t('무료 · 가입 없음') },
  ]
  return (
    <section aria-labelledby="hero-title" className="border-b border-border">
      <div className="page-shell pb-14 pt-12 sm:pt-16 lg:pb-20 lg:pt-20">
        <div className="flex items-center justify-between gap-4">
          <p className="eyebrow">DOITGO — PDF &amp; document workspace</p>
          <p className="hidden font-mono text-[12px] text-muted-foreground md:block">
            {t('무료 · 회원가입 없음 · 설치 없음')}
          </p>
        </div>

        <div className="mt-7 grid gap-8 lg:grid-cols-12 lg:items-end">
          <h1
            id="hero-title"
            className="text-balance font-extrabold leading-[0.86] tracking-[-0.055em] text-[clamp(3rem,9.6vw,8.4rem)] lg:col-span-8"
          >
            Do it.
            <br />
            On the go.
          </h1>
          <div className="lg:col-span-4 lg:pb-2">
            <p className="max-w-[34ch] text-pretty text-[18px] font-medium leading-[1.55] tracking-[-0.02em] sm:text-[21px]">
              {t('문서 때문에 하루를 쓰지 않도록.')}
              <br />
              {t('편집부터 제출까지, 한 곳에서 끝냅니다.')}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/app" className={ctaPrimary}>
                {t('문서 작업 시작')}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link href="/editor" className={ctaSecondary}>
                {t('PDF 편집기 열기')}
              </Link>
            </div>
          </div>
        </div>

        <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-foreground pt-4 lg:mt-12">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="font-mono text-[12px] uppercase tracking-[0.14em] text-muted-foreground">
                {fact.label}
              </dt>
              <dd className="mt-1.5 text-[14px] font-semibold sm:text-sm">{fact.value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-10 lg:mt-14">
          <EditorPreview locale={locale} />
        </div>
      </div>
    </section>
  )
}

function Tools({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <section id="tools" className="scroll-mt-24">
      <div className="page-shell py-20 lg:py-24">
        <SectionIntro
          index="01"
          label="Tools"
          title={
            <>
              {t('필요한 문서 도구,')}
              <br />
              {t('하나의 작업 공간.')}
            </>
          }
          description={t('도구를 오갈 때마다 파일을 다시 올리지 않습니다. 한 번 연 문서는 다음 작업의 입력이 됩니다.')}
        />

        <ul className="mt-12 grid border-l border-t border-border sm:grid-cols-2 lg:grid-cols-4">
          {toolNav.map((tool, index) => {
            const Icon = tool.icon
            return (
              <li key={tool.href} className="border-b border-r border-border">
                <Link
                  href={tool.href}
                  className="group flex h-full min-h-[188px] flex-col p-5 transition-colors hover:bg-foreground hover:text-background focus-visible:bg-foreground focus-visible:text-background focus-visible:outline-none lg:p-6"
                >
                  <span className="flex items-center justify-between">
                    <span className="font-mono text-[12px] tracking-[0.16em] text-muted-foreground group-hover:text-background/50">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <ArrowUpRight
                      aria-hidden="true"
                      className="size-4 text-muted-foreground transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-background/70"
                    />
                  </span>
                  <span className="mt-auto pt-8">
                    <span className="flex items-center gap-2.5 text-[19px] font-semibold leading-tight tracking-[-0.03em] lg:text-[20px]">
                      <Icon
                        aria-hidden="true"
                        className="size-[18px] shrink-0 text-muted-foreground group-hover:text-background/70"
                      />
                      {t(tool.label)}
                    </span>
                    <span className="mt-2 block text-pretty text-[14px] leading-relaxed text-muted-foreground group-hover:text-background/65">
                      {t(tool.description)}
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>

        <p className="mt-4 text-pretty text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
          {t('변환할 때마다 무엇이 유지되고 무엇이 달라지는지 먼저 알려 드립니다.')}{' '}
          <a
            href="#scope"
            className="rounded-[2px] text-foreground underline underline-offset-4 hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {t('지원 범위 보기')}
          </a>
        </p>
      </div>
    </section>
  )
}

function UploadSection({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const points = [
    t('PDF를 끌어다 놓거나 눌러서 선택하면 편집기가 바로 열립니다.'),
    t('파일은 서버로 전송되지 않고 이 브라우저 안에서만 처리됩니다.'),
    t('연 문서는 내 문서에 저장되어 다음 작업에서 이어서 열 수 있습니다.'),
    t('이미지 → PDF, 병합·분할은 파일 변환과 페이지 정리 도구에서 할 수 있습니다.'),
  ]
  return (
    <section id="upload" className="scroll-mt-24 border-y border-border bg-muted/40">
      <div className="page-shell py-20 lg:py-24">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-14">
          <div className="lg:col-span-5">
            <p className="font-mono text-[12px] uppercase tracking-[0.16em] text-muted-foreground">02 / Start</p>
            <h2 className="mt-5 text-balance text-[32px] font-bold leading-[1.08] tracking-[-0.04em] sm:text-[44px]">
              {t('파일을 놓으면,')}
              <br />
              {t('바로 시작됩니다.')}
            </h2>
            <p className="mt-5 max-w-md text-pretty text-[15px] leading-relaxed text-muted-foreground">
              {t('PDF를 이 자리에 끌어다 놓으면 이 브라우저에 저장되고 편집기가 열립니다. 가입도, 설치도, 업로드도 필요 없습니다.')}
            </p>
            <ul className="mt-7 border-t border-foreground">
              {points.map((point) => (
                <li key={point} className="flex items-start gap-3 border-b border-border py-3.5">
                  <span className="mt-1 flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                    <Check aria-hidden="true" className="size-2.5" strokeWidth={3} />
                  </span>
                  <span className="text-pretty text-[14px] leading-relaxed">{point}</span>
                </li>
              ))}
            </ul>
            <Link
              href="/app"
              className="mt-6 inline-flex items-center gap-1.5 rounded-[3px] text-[14px] font-semibold underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {t('작업 공간 둘러보기')}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Link>
          </div>

          <div className="lg:col-span-7">
            <div className="border border-foreground bg-background p-3 sm:p-4">
              <LandingUpload locale={locale} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function EditorSection({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const capabilities = [
    t('왼쪽 페이지 목록에서 순서를 바꾸고, 회전하거나 삭제합니다.'),
    t('텍스트와 저장한 서명, 이미지를 문서 위에 직접 배치합니다.'),
    t('선택한 요소의 내용·크기·색상은 오른쪽 속성 패널에서 조정합니다.'),
    t('확대·축소와 화면 맞춤, 실행 취소·다시 실행을 지원합니다.'),
    t('저장한 편집본은 새 문서로 만들어지고 원본은 그대로 유지됩니다.'),
  ]
  return (
    <section id="editor" className="scroll-mt-24 border-y border-border bg-muted/40">
      <div className="page-shell py-20 lg:py-24">
        <SectionIntro
          index="03"
          label="Editor"
          title={
            <>
              {t('편집은 캔버스 위에서,')}
              <br />
              {t('설명 없이 직관적으로.')}
            </>
          }
          description={t('넓은 작업 캔버스를 중심으로 페이지 목록과 속성 패널이 양옆에 놓입니다. 문서가 중심이고, 도구는 필요한 순간에만 나타납니다.')}
        />

        <div className="mt-12 grid gap-10 lg:grid-cols-12 lg:items-center lg:gap-14">
          <div className="lg:col-span-5">
            <ul className="border-t border-foreground">
              {capabilities.map((capability) => (
                <li key={capability} className="flex items-start gap-3 border-b border-border py-4">
                  <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-foreground text-background">
                    <Check aria-hidden="true" className="size-2.5" strokeWidth={3} />
                  </span>
                  <span className="text-pretty text-[15px] leading-relaxed">{capability}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 border-l-2 border-foreground pl-4">
              <p className="font-mono text-[12px] uppercase tracking-[0.14em] text-muted-foreground">
                {t('지원하지 않음')}
              </p>
              <p className="mt-2 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                {t('인증서 기반 전자서명, DRM·배포용 문서 열기, 여러 사람이 동시에 편집하는 공동 작업은 지원하지 않습니다.')}
              </p>
            </div>
          </div>
          <div className="lg:col-span-7">
            <EditorDetailMock locale={locale} />
          </div>
        </div>
      </div>
    </section>
  )
}

function How({ locale }: { locale: Locale }) {
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  const steps = [
    {
      index: '01',
      title: t('파일 열기'),
      description: t('PDF를 끌어다 놓거나 내 문서에서 고릅니다. 파일은 업로드되지 않고 이 브라우저 안에서 열립니다.'),
      href: '/editor',
      linkLabel: t('PDF 편집기'),
    },
    {
      index: '02',
      title: t('작업하기'),
      description: t('텍스트·서명 배치, 페이지 정리, 변환, 문서 서식과 지원서 작성을 같은 작업 공간에서 이어서 합니다.'),
      href: '/app',
      linkLabel: t('작업 공간'),
    },
    {
      index: '03',
      title: t('저장하고 내려받기'),
      description: t('결과물은 내 문서에 저장되고, 자동 다운로드를 켜면 기기로도 바로 내려받습니다. 원본은 그대로 유지됩니다.'),
      href: '/app/settings',
      linkLabel: t('저장 설정'),
    },
  ]
  return (
    <section id="how" className="scroll-mt-24">
      <div className="page-shell py-20 lg:py-24">
        <SectionIntro
          index="04"
          label="How it works"
          title={t('세 단계면 충분합니다.')}
          description={t('복잡한 설치나 회원가입 없이, 문서를 열고 작업한 뒤 저장하면 끝납니다.')}
        />
        <ol className="mt-12 grid gap-x-8 gap-y-10 border-t-2 border-foreground pt-2 md:grid-cols-3">
          {steps.map((step) => (
            <li key={step.index} className="flex flex-col pt-6">
              <span className="font-mono text-[12px] tracking-[0.14em] text-muted-foreground">{step.index}</span>
              <h3 className="mt-3 text-[22px] font-semibold tracking-[-0.03em]">{step.title}</h3>
              <p className="mt-2.5 flex-1 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                {step.description}
              </p>
              <Link
                href={step.href}
                className="mt-5 inline-flex w-fit items-center gap-1.5 rounded-[3px] text-[14px] font-semibold underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {step.linkLabel}
                <ArrowRight aria-hidden="true" className="size-3.5" />
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Privacy({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const facts = [
    { title: t('업로드 없음'), description: t('파일은 네트워크를 떠나지 않습니다. 서버에 저장되는 문서는 없습니다.') },
    { title: t('기기 저장'), description: t('내 문서와 서명은 이 브라우저의 로컬 저장소(IndexedDB)에만 보관됩니다.') },
    { title: t('언제든 삭제'), description: t('설정에서 모든 문서와 서명을 한 번에 지울 수 있습니다.') },
    { title: t('추적 없음'), description: t('파일 내용을 분석하거나 광고·분석 목적으로 활용하지 않습니다.') },
  ]
  const principles = [
    { title: t('가볍게 시작'), description: t('회원가입도, 설치도 없이 열고 바로 작업합니다. 첫 화면이 곧 작업 공간입니다.') },
    { title: t('기기 안에서'), description: t('파일은 업로드되지 않습니다. 해석·편집·변환·검증이 모두 브라우저에서 실행됩니다.') },
    { title: t('정직하게'), description: t('지원하지 않는 기능은 지원한다고 말하지 않습니다. 할 수 있는 일만 정확히 합니다.') },
  ]
  return (
    <section id="privacy" className="scroll-mt-24 bg-foreground text-background">
      <div className="page-shell py-20 lg:py-24">
        <SectionIntro
          index="05"
          label="Privacy"
          tone="dark"
          title={
            <>
              {t('당신의 문서는')}
              <br />
              {t('당신의 브라우저에만.')}
            </>
          }
          description={t('DOITGO는 파일을 서버로 업로드하지 않습니다. PDF 해석, 편집, 변환, 서명, 검증까지 모든 처리가 이 기기 안에서 실행됩니다.')}
        />

        <div className="mt-12 grid gap-12 lg:grid-cols-12 lg:gap-16">
          <div className="lg:col-span-5">
            <dl className="divide-y divide-background/15 border-y border-background/15">
              {facts.map((fact) => (
                <div key={fact.title} className="grid gap-1 py-5 sm:grid-cols-[8.5rem_minmax(0,1fr)] sm:gap-6">
                  <dt className="text-[15px] font-semibold">{fact.title}</dt>
                  <dd className="text-pretty text-[14px] leading-relaxed text-background/65">{fact.description}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Link
                href="/app/settings"
                className="inline-flex items-center gap-1.5 rounded-[3px] text-sm font-medium text-background underline decoration-background/40 underline-offset-4 transition-colors hover:decoration-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50"
              >
                {t('개인정보 관리')}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
              <Link
                href={localized('/privacy', locale)}
                className="rounded-[3px] text-sm text-background/70 underline decoration-background/25 underline-offset-4 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50"
              >
                {t('개인정보처리방침')}
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <p className="font-mono text-[12px] uppercase tracking-[0.16em] text-background/45">
              {t('DOITGO의 원칙')}
            </p>
            <div className="mt-5 grid gap-8 sm:grid-cols-3">
              {principles.map((principle) => (
                <div key={principle.title} className="border-t border-background/20 pt-4">
                  <h3 className="text-[15px] font-semibold">{principle.title}</h3>
                  <p className="mt-2 text-pretty text-sm leading-relaxed text-background/60">{principle.description}</p>
                </div>
              ))}
            </div>
            <p className="mt-10 flex items-center gap-2 text-sm text-background/75">
              <ShieldCheck aria-hidden="true" className="size-4 shrink-0" />
              {t('계정 없음 · 쿠키 없음 · 파일 분석 없음')}
            </p>
          </div>
        </div>
      </div>
    </section>
  )
}

function Scope({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const rows = scopeRows(t)
  return (
    <section id="scope" className="scroll-mt-24 border-b border-border">
      <div className="page-shell py-20 lg:py-24">
        <SectionIntro
          index="06"
          label="Scope"
          title={
            <>
              {t('할 수 있는 일과')}
              <br />
              {t('없는 일.')}
            </>
          }
          description={t('문서 도구는 무엇을 하지 않는지가 무엇을 하는지만큼 중요합니다. DOITGO의 지원 범위를 그대로 적었습니다.')}
        />

        <div tabIndex={0} role="region" aria-label={t('지원 범위')} className="mt-12 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <caption className="sr-only">{t('DOITGO 기능별 지원 범위')}</caption>
            <thead>
              <tr className="border-y border-foreground">
                <th scope="col" className="py-3 pr-6 text-xs font-semibold">{t('작업')}</th>
                <th scope="col" className="py-3 pr-6 text-xs font-semibold">{t('지원 내용')}</th>
                <th scope="col" className="py-3 text-xs font-semibold">{t('상태')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.task} className="border-b border-border align-top">
                  <th scope="row" className="py-4 pr-6 text-[14px] font-semibold">{row.task}</th>
                  <td className="py-4 pr-6 text-pretty text-[14px] leading-relaxed text-muted-foreground">
                    {row.detail}
                  </td>
                  <td className="py-4">
                    <ScopeBadge status={row.status} t={t} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  )
}

function Faq({ locale }: { locale: Locale }) {
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  const items = faqs((text) => t(text))
  return (
    <section id="faq" className="scroll-mt-24">
      <div className="page-shell grid gap-10 py-20 lg:grid-cols-12 lg:gap-16 lg:py-24">
        <div className="lg:col-span-4">
          <p className="eyebrow">07 / FAQ</p>
          <h2 className="mt-5 text-balance text-[32px] font-bold leading-[1.1] tracking-[-0.035em] sm:text-[42px]">
            {t('자주 묻는 것들.')}
          </h2>
          <p className="mt-4 text-pretty text-[15px] leading-relaxed text-muted-foreground">
            {t('그 밖의 질문은')}{' '}
            <Link
              href={localized('/guide', locale)}
              className="rounded-[2px] text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {t('사용 가이드')}
            </Link>
            {t('와')}{' '}
            <Link
              href={localized('/contact', locale)}
              className="rounded-[2px] text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {t('문의')}
            </Link>
            {t('에서 확인할 수 있습니다.')}
          </p>
        </div>
        <div className="lg:col-span-8">
          <div className="border-t border-foreground">
            {items.map((faq) => (
              <details key={faq.question} className="group border-b border-border">
                <summary className="flex cursor-pointer list-none items-start justify-between gap-6 py-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                  <span className="text-pretty text-[15.5px] font-semibold leading-snug">{faq.question}</span>
                  <span aria-hidden="true" className="relative mt-1 flex size-4 shrink-0 items-center justify-center">
                    <span className="absolute h-[1.5px] w-3.5 bg-foreground" />
                    <span className="absolute h-3.5 w-[1.5px] bg-foreground transition-transform duration-200 group-open:rotate-90 group-open:opacity-0" />
                  </span>
                </summary>
                <p className="max-w-2xl pb-6 pr-8 text-pretty text-[14px] leading-[1.75] text-muted-foreground">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function FinalCta({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  return (
    <section className="border-t border-border">
      <div className="page-shell pb-16 pt-20 lg:pb-20 lg:pt-24">
        <p className="eyebrow">Start now</p>
        <h2 className="mt-5 max-w-[16ch] text-balance text-[38px] font-extrabold leading-[0.92] tracking-[-0.05em] sm:text-[64px] lg:text-[84px]">
          {t('문서는 이제,')}
          <br />
          {t('브라우저에서 끝냅니다.')}
        </h2>
        <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center">
          <Link href="/app" className={`${ctaPrimary} h-12 justify-center px-6`}>
            {t('무료로 작업 시작하기')}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          <Link href="/editor" className={`${ctaSecondary} h-12 justify-center px-6`}>
            {t('PDF 편집기 열기')}
          </Link>
        </div>
        <p className="mt-5 text-xs text-muted-foreground">
          {t('가입 없음 · 설치 없음 · 파일은 서버로 전송되지 않습니다')}
        </p>
      </div>
    </section>
  )
}

export function Landing({ locale }: { locale: Locale }) {
  return (
    <div className="min-h-dvh bg-background">
      <JsonLd data={jsonLd(locale)} />
      {locale === 'ko' ? <HomeLocale /> : null}

      <a
        href="#hero-title"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-[3px] focus:bg-foreground focus:px-3 focus:py-2 focus:text-sm focus:text-background"
      >
        {tr('본문으로 건너뛰기', undefined, locale)}
      </a>
      <SiteHeader locale={locale} path="/" />
      <main>
        <Hero locale={locale} />
        <Tools locale={locale} />
        <UploadSection locale={locale} />
        <EditorSection locale={locale} />
        <How locale={locale} />
        <Privacy locale={locale} />
        <Scope locale={locale} />
        <Faq locale={locale} />
        <FinalCta locale={locale} />
      </main>
      <SiteFooter locale={locale} />
    </div>
  )
}
