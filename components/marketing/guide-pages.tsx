import Link from 'next/link'
import { ANALYTICS_TOKEN } from '@/components/marketing/analytics'
import { JsonLd } from '@/components/marketing/json-ld'
import { MarketingShell } from '@/components/marketing/shell'
import { tr, type Locale } from '@/lib/i18n'
import { localized } from '@/lib/site/config'
import { FEATURES, UI, type Text } from '@/lib/site/content'
import { AUDIENCES, CONTENT_DATE, GUIDES, type Audience, type Guide } from '@/lib/site/guides'
import { faqSchema, guideSchema, pageSchema, SOURCE_URL } from '@/lib/site/schema'

const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'
const h1 = 'text-balance text-[32px] font-bold leading-[1.12] tracking-[-0.045em] sm:text-[46px]'
const h2 = 'text-[22px] font-bold tracking-[-0.03em] sm:text-[26px]'
const link = `rounded-[2px] font-medium underline decoration-foreground/30 underline-offset-4 transition-colors hover:decoration-foreground ${ring}`
const button = `inline-flex h-12 items-center rounded-[4px] bg-foreground px-6 text-[15px] font-semibold text-background transition-opacity hover:opacity-85 ${ring}`

function Trail({ locale, items }: { locale: Locale; items: { name: string; path?: string }[] }) {
  return (
    <nav aria-label={tr('현재 위치', undefined, locale)} className="mb-6 text-[14px] text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-x-2">
        {[{ name: tr('홈', undefined, locale), path: '/' }, ...items].map((item, index) => (
          <li key={item.name} className="flex items-center gap-x-2">
            {index > 0 ? <span aria-hidden="true">/</span> : null}
            {item.path ? <Link href={localized(item.path, locale)} className="tap hover:text-foreground hover:underline">{item.name}</Link> : <span aria-current="page">{item.name}</span>}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/** 질문에 대한 짧은 답. 처음 온 사람이 이것만 읽어도 되게 씁니다. */
function Answer({ children }: { children: React.ReactNode }) {
  return <p className="mt-6 max-w-[46rem] border-l-[3px] border-foreground pl-5 text-pretty text-[17px] leading-[1.75]">{children}</p>
}

export function Questions({ items, locale }: { items: { q: Text; a: Text }[]; locale: Locale }) {
  return (
    <dl className="mt-5 border-t border-foreground">
      {items.map((item) => (
        <div key={item.q.en} className="grid gap-2 border-b border-border py-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
          <dt className="text-pretty text-[16px] font-semibold tracking-[-0.015em]">{item.q[locale]}</dt>
          <dd className="text-pretty text-[15px] leading-[1.75] text-muted-foreground">{item.a[locale]}</dd>
        </div>
      ))}
    </dl>
  )
}

function LinkRows({ rows }: { rows: { href: string; title: string; text: string }[] }) {
  return (
    <ul className="mt-5 grid border-t border-foreground lg:grid-cols-2 lg:gap-x-14">
      {rows.map((row) => (
        <li key={row.href} className="border-b border-border">
          <Link href={row.href} className={`group block h-full py-5 ${ring}`}>
            <span className="block text-[18px] font-semibold tracking-[-0.025em] group-hover:underline group-hover:underline-offset-4">{row.title}</span>
            <span className="mt-1.5 block text-pretty text-[15px] leading-relaxed text-muted-foreground">{row.text}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

const guideRow = (guide: Guide, locale: Locale) => ({ href: localized(`/guide/${guide.slug}`, locale), title: guide.title[locale], text: guide.description[locale] })
const featureRow = (slug: string, locale: Locale) => {
  const feature = FEATURES.find((item) => item.slug === slug)!
  return { href: localized(`/features/${slug}`, locale), title: feature.name[locale], text: feature.description[locale] }
}

export function GuideDetailPage({ guide, locale }: { guide: Guide; locale: Locale }) {
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  return (
    <MarketingShell locale={locale} path={`/guide/${guide.slug}`}>
      <JsonLd data={guideSchema(guide, locale)} />
      <article>
        <Trail locale={locale} items={[{ name: t('사용 가이드'), path: '/guide' }, { name: guide.title[locale] }]} />
        <h1 className={`${h1} max-w-[20ch] sm:max-w-[24ch]`}>{guide.title[locale]}</h1>
        <Answer>{guide.answer[locale]}</Answer>
        <p className="mt-4 text-[14px] text-muted-foreground">
          {t('LY STUDIO 작성')}, <time dateTime={CONTENT_DATE}>{t('{0} 기준', [CONTENT_DATE.replaceAll('-', '. ')])}</time>
        </p>

        <div className="mt-12 grid gap-12 lg:grid-cols-12 lg:gap-16">
          <section aria-labelledby="guide-steps" className="lg:col-span-7">
            <h2 id="guide-steps" className={h2}>{t('순서')}</h2>
            <ol className="mt-5 border-t border-foreground">
              {guide.steps.map((step, index) => (
                <li key={step.name.en} className="grid grid-cols-[2rem_minmax(0,1fr)] border-b border-border py-5">
                  <span aria-hidden="true" className="text-[17px] font-bold tabular-nums">{index + 1}</span>
                  <div>
                    <h3 className="text-[17px] font-semibold tracking-[-0.02em]">{step.name[locale]}</h3>
                    <p className="mt-1.5 text-pretty text-[15px] leading-[1.75] text-muted-foreground">{step.text[locale]}</p>
                    {step.href ? <p className="mt-2 text-[15px]"><a href={step.href} className={`tap ${link}`}>{t('이 도구 열기')}<span className="sr-only">: {step.name[locale]}</span></a></p> : null}
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="guide-notes" className="lg:col-span-5">
            <h2 id="guide-notes" className={h2}>{t('알아 둘 점')}</h2>
            <div className="mt-5 border-t border-foreground">
              {guide.notes.map((note) => (
                <div key={note.title.en} className="border-b border-border py-5">
                  <h3 className="text-[17px] font-semibold tracking-[-0.02em]">{note.title[locale]}</h3>
                  <p className="mt-1.5 text-pretty text-[15px] leading-[1.75] text-muted-foreground">{note.text[locale]}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {guide.shot ? (
          <figure className="mt-14">
            <picture>
              <source media="(min-width: 48rem)" srcSet={`/tour/${guide.shot}-${locale}-wide.webp`} width={1600} height={900} />
              <img src={`/tour/${guide.shot}-${locale}-narrow.webp`} width={780} height={1560} loading="lazy" decoding="async" alt={t(SHOT_ALT[guide.shot])} className="mx-auto h-auto w-full max-w-[360px] border border-foreground md:max-w-none" />
            </picture>
            <figcaption className="mt-3 text-[14px] text-muted-foreground">{t('실제 두잇고 화면입니다. 문서 내용은 시험용으로 만든 것입니다.')}</figcaption>
          </figure>
        ) : null}

        <section aria-labelledby="guide-faq" className="mt-14">
          <h2 id="guide-faq" className={h2}>{UI.faq[locale]}</h2>
          <Questions items={guide.faq} locale={locale} />
        </section>
      </article>
      <section aria-labelledby="guide-features" className="mt-14">
        <h2 id="guide-features" className={h2}>{t('이 가이드에서 쓴 기능')}</h2>
        <LinkRows rows={guide.features.map((slug) => featureRow(slug, locale))} />
      </section>
    </MarketingShell>
  )
}
const SHOT_ALT = {
  pdf: 'PDF 지원서를 연 편집기 화면. 왼쪽에 쪽 목록, 가운데에 문서, 오른쪽에 속성 패널이 있습니다.',
  hwp: '한글 지원서 양식을 연 화면. 표 안의 칸을 골라 내용을 고치는 모습입니다.',
  sheet: '정산표를 연 Excel 편집 화면. 셀과 수식 입력줄이 보입니다.',
} as const

export function GuideIndexPage({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const intro = locale === 'ko'
    ? '서류를 준비하다 막히는 상황별로 순서를 정리했습니다. 문서는 브라우저에 저장되므로 중요한 파일은 내려받아 보관하세요.'
    : 'Step-by-step answers for common paperwork problems. Documents are stored in your browser, so download important files.'
  return (
    <MarketingShell locale={locale} path="/guide">
      <JsonLd data={pageSchema('CollectionPage', '/guide', locale, t('사용 가이드'), intro)} />
      <h1 className={h1}>{locale === 'ko' ? '두잇고 사용 가이드' : 'DOITGO guides'}</h1>
      <p className="mt-5 max-w-[42rem] text-pretty text-[17px] leading-[1.7] text-muted-foreground">{intro}</p>
      <section aria-labelledby="by-problem" className="mt-12">
        <h2 id="by-problem" className={h2}>{t('상황별 가이드')}</h2>
        <LinkRows rows={GUIDES.map((guide) => guideRow(guide, locale))} />
      </section>
      <section aria-labelledby="by-person" className="mt-14">
        <h2 id="by-person" className={h2}>{t('나에게 맞는 안내')}</h2>
        <LinkRows rows={AUDIENCES.map((item) => ({ href: localized(`/for/${item.slug}`, locale), title: item.name[locale], text: item.description[locale] }))} />
      </section>
      <section aria-labelledby="by-feature" className="mt-14">
        <h2 id="by-feature" className={h2}>{t('기능별 사용법')}</h2>
        <ul className="mt-5 grid gap-x-10 border-t border-foreground sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <li key={feature.slug} className="border-b border-border">
              <Link href={localized(`/features/${feature.slug}`, locale)} className={`flex min-h-12 items-center text-[16px] font-medium underline-offset-4 hover:underline ${ring}`}>{feature.name[locale]}</Link>
            </li>
          ))}
        </ul>
      </section>
    </MarketingShell>
  )
}

export function AudiencePage({ audience, locale }: { audience: Audience; locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const path = `/for/${audience.slug}`
  return (
    <MarketingShell locale={locale} path={path}>
      <JsonLd data={pageSchema('WebPage', path, locale, audience.title[locale], audience.description[locale], faqSchema(audience.faq, locale))} />
      <Trail locale={locale} items={[{ name: t('사용 가이드'), path: '/guide' }, { name: audience.name[locale] }]} />
      <h1 className={`${h1} max-w-[22ch]`}>{audience.title[locale]}</h1>
      <Answer>{audience.answer[locale]}</Answer>
      <p className="mt-8"><a href="/app/" className={button}>{t('작업 공간 열기')}</a></p>
      <section aria-labelledby="tasks" className="mt-14">
        <h2 id="tasks" className={h2}>{t('이럴 때 이렇게')}</h2>
        <LinkRows rows={audience.tasks.map((task) => ({ href: localized(task.guide ? `/guide/${task.guide}` : `/features/${task.feature}`, locale), title: task.title[locale], text: task.text[locale] }))} />
      </section>
      <section aria-labelledby="audience-faq" className="mt-14">
        <h2 id="audience-faq" className={h2}>{UI.faq[locale]}</h2>
        <Questions items={audience.faq} locale={locale} />
      </section>
      <section aria-labelledby="others" className="mt-14">
        <h2 id="others" className={h2}>{t('다른 안내')}</h2>
        <LinkRows rows={AUDIENCES.filter((item) => item.slug !== audience.slug).map((item) => ({ href: localized(`/for/${item.slug}`, locale), title: item.name[locale], text: item.description[locale] }))} />
      </section>
    </MarketingShell>
  )
}

/** 파일 처리 방식. 문장마다 근거가 되는 코드가 있습니다. 코드를 바꾸면 함께 고치세요. */
export const PROCESSING: { answer: Text; facts: { title: Text; text: Text; file: string }[]; checks: Text[]; limits: Text[]; faq: { q: Text; a: Text }[] } = {
  answer: {
    ko: '두잇고는 문서를 처리하는 서버가 없습니다. 웹사이트는 정적 파일만 내려보내고, 파일을 읽고 고치고 저장하는 일은 이용자의 브라우저가 합니다. 문서는 그 브라우저의 저장소에만 남습니다.',
    en: 'DOITGO has no server that processes documents. The site only delivers static files; your browser reads, edits and saves the document. Documents stay in that browser’s storage.',
  },
  facts: [
    { title: { ko: '서버 프로그램이 없는 정적 사이트', en: 'A static site with no server code' }, text: { ko: 'Next.js의 정적 내보내기로 만든 파일을 Cloudflare Pages가 전달합니다. 업로드를 받는 주소(API)가 코드에 없습니다.', en: 'Files are produced by Next.js static export and delivered by Cloudflare Pages. There is no upload endpoint in the code.' }, file: 'next.config.mjs' },
    { title: { ko: '다른 서버로의 전송을 브라우저가 막음', en: 'The browser blocks sending data elsewhere' }, text: { ko: '보안 정책(Content-Security-Policy)의 connect-src를 이 사이트로 제한했습니다. 화면의 코드가 다른 서버로 데이터를 보내려 해도 브라우저가 거부합니다.', en: 'The Content-Security-Policy limits connect-src to this site, so the browser refuses if page code tries to send data to another server.' }, file: 'public/_headers' },
    { title: { ko: '처리 엔진을 내려받아 기기에서 실행', en: 'Engines run on your device' }, text: { ko: 'PDF는 PDF.js·pdf-lib·qpdf, 한글 문서는 rhwp, 문자 인식은 Tesseract를 씁니다. 모두 공개 소프트웨어이며 WebAssembly나 JavaScript로 브라우저 안에서 돌아갑니다.', en: 'PDF work uses PDF.js, pdf-lib and qpdf; HWP uses rhwp; OCR uses Tesseract. All are open source and run in the browser as WebAssembly or JavaScript.' }, file: 'docs/third-party.md' },
    { title: { ko: '문서는 IndexedDB에 저장', en: 'Documents are stored in IndexedDB' }, text: { ko: '연 문서, 서명, 버전 기록, 작성 중인 내용은 브라우저의 IndexedDB에 저장합니다. 이 저장소는 사이트와 브라우저마다 나뉘어 있어 다른 사이트가 읽을 수 없습니다.', en: 'Opened documents, signatures, version history and drafts are kept in the browser’s IndexedDB. It is separated by site and browser, so other sites cannot read it.' }, file: 'lib/db.ts' },
    { title: { ko: '문서는 캐시하지 않음', en: 'Documents are never cached' }, text: { ko: '서비스 워커는 화면 파일만 저장하고 이용자 문서는 다루지 않습니다.', en: 'The service worker stores interface files only and does not handle your documents.' }, file: 'public/sw.js' },
  ],
  checks: [
    { ko: 'Chrome이나 Edge에서 F12를 눌러 개발자 도구를 열고 ‘네트워크’ 탭을 봅니다.', en: 'In Chrome or Edge, press F12 and open the Network tab.' },
    { ko: '문서를 열고 고치고 저장합니다.', en: 'Open, edit and save a document.' },
    { ko: '목록의 요청이 모두 GET 또는 HEAD이고 이 사이트의 글꼴·엔진·화면 파일인지 확인합니다. 문서를 담아 보내는 요청(POST, PUT)은 없습니다.', en: 'Check that every request is GET or HEAD and fetches fonts, engines or page files from this site. There is no request carrying your document (POST or PUT).' },
    { ko: '소스 코드에서 직접 확인하려면 아래 GitHub 저장소를 봅니다.', en: 'To check the source yourself, see the GitHub repository below.' },
  ],
  limits: [
    { ko: '브라우저의 사이트 데이터를 지우면 저장한 문서도 사라집니다. 저장 공간이 부족하면 브라우저가 스스로 지울 수도 있습니다.', en: 'Clearing site data deletes saved documents, and a browser may remove them when storage runs low.' },
    { ko: '브라우저 저장소의 문서는 따로 암호화하지 않습니다. 같은 컴퓨터 계정을 쓰는 사람은 볼 수 있으니 공용 기기에서는 작업 후 삭제하세요.', en: 'Documents in browser storage are not separately encrypted. Anyone using the same computer account can see them, so delete them on shared devices.' },
    { ko: '접속 IP와 요청 주소 같은 일반 접속 기록은 호스팅 사업자(Cloudflare)가 처리할 수 있습니다.', en: 'The hosting provider, Cloudflare, may process ordinary access logs such as IP address and requested URL.' },
    { ko: '브라우저 확장 프로그램이나 기기의 악성 프로그램까지 막아 주지는 못합니다.', en: 'It cannot protect against browser extensions or malware on your device.' },
    ...(ANALYTICS_TOKEN ? [{ ko: '소개 페이지에서는 방문 수를 세기 위해 Cloudflare Web Analytics로 주소와 유입 경로를 보냅니다. 문서와 입력 내용은 포함되지 않으며, 보안 정책은 이 통계 주소만 예외로 허용합니다.', en: 'Information pages send their address and referrer to Cloudflare Web Analytics to count visits. Documents and input are not included, and the security policy makes an exception for this address only.' }] : []),
    { ko: '외부 기관의 보안 인증을 받은 서비스는 아닙니다.', en: 'It has not been certified by an outside security body.' },
  ],
  faq: [
    { q: { ko: '인터넷이 끊겨도 쓸 수 있나요?', en: 'Does it work offline?' }, a: { ko: '화면과 엔진을 내려받아야 하므로 처음 열 때는 인터넷이 필요합니다. 오프라인 사용은 보장하지 않습니다.', en: 'You need a connection to load the page and engines. Offline use is not guaranteed.' } },
    { q: { ko: '운영자가 내 문서를 볼 수 있나요?', en: 'Can the operator see my documents?' }, a: { ko: '아니요. 문서가 운영자에게 전송되지 않으므로 볼 방법이 없습니다. 같은 이유로 잃어버린 문서를 복구해 드릴 수도 없습니다.', en: 'No. Documents are not sent to the operator, so there is no way to see them. For the same reason, lost documents cannot be recovered for you.' } },
  ],
}

export function ProcessingPage({ locale }: { locale: Locale }) {
  const t = (text: string) => tr(text, undefined, locale)
  const title = t('파일은 어떻게 처리되나요?')
  return (
    <MarketingShell locale={locale} path="/how-it-works">
      <JsonLd data={pageSchema('WebPage', '/how-it-works', locale, title, PROCESSING.answer[locale], faqSchema(PROCESSING.faq, locale))} />
      <Trail locale={locale} items={[{ name: t('파일 처리 방식') }]} />
      <h1 className={h1}>{title}</h1>
      <Answer>{PROCESSING.answer[locale]}</Answer>
      <section aria-labelledby="facts" className="mt-14">
        <h2 id="facts" className={h2}>{t('구조와 근거')}</h2>
        <dl className="mt-5 border-t border-foreground">
          {PROCESSING.facts.map((fact) => (
            <div key={fact.file} className="grid gap-2 border-b border-border py-5 lg:grid-cols-[minmax(0,4fr)_minmax(0,6fr)_minmax(0,2fr)] lg:gap-10">
              <dt className="text-[17px] font-semibold tracking-[-0.02em]">{fact.title[locale]}</dt>
              <dd className="text-pretty text-[15px] leading-[1.75] text-muted-foreground">{fact.text[locale]}</dd>
              <dd className="break-all text-[14px]"><a href={`${SOURCE_URL}/blob/main/${fact.file}`} rel="noopener" className={`tap ${link}`}>{fact.file}</a></dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="mt-14 grid gap-12 lg:grid-cols-2 lg:gap-16">
        <section aria-labelledby="checks">
          <h2 id="checks" className={h2}>{t('직접 확인하는 방법')}</h2>
          <ol className="mt-5 list-decimal space-y-3 border-t border-foreground pl-5 pt-5 text-[15px] leading-[1.75]">{PROCESSING.checks.map((item) => <li key={item.en}>{item[locale]}</li>)}</ol>
          <p className="mt-4 text-[15px]"><a href={SOURCE_URL} rel="noopener" className={`tap ${link}`}>{t('GitHub에서 소스 보기')}</a></p>
        </section>
        <section aria-labelledby="limits">
          <h2 id="limits" className={h2}>{t('보호하지 못하는 것')}</h2>
          <ul className="mt-5 list-disc space-y-3 border-t border-foreground pl-5 pt-5 text-[15px] leading-[1.75]">{PROCESSING.limits.map((item) => <li key={item.en}>{item[locale]}</li>)}</ul>
        </section>
      </div>
      <section aria-labelledby="processing-faq" className="mt-14">
        <h2 id="processing-faq" className={h2}>{UI.faq[locale]}</h2>
        <Questions items={PROCESSING.faq} locale={locale} />
        <p className="mt-6 text-[15px]"><Link href={localized('/privacy', locale)} className={`tap ${link}`}>{UI.privacy[locale]}</Link></p>
      </section>
    </MarketingShell>
  )
}
