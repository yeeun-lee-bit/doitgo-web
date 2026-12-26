/** 검색엔진용 구조화 데이터(JSON-LD). 화면에 보이는 사실만 넣습니다. 별점·후기·사용자 수는 실제 자료가 없어 넣지 않습니다. */
import { tr, type Locale } from '@/lib/i18n'
import { localized, SITE_URL } from '@/lib/site/config'
import { CONTENT_DATE, type Guide } from '@/lib/site/guides'
import { FEATURES, type Feature, type Text } from '@/lib/site/content'

const ORG = `${SITE_URL}/#org`
const SITE = `${SITE_URL}/#website`
const APP = `${SITE_URL}/#app`
export const SOURCE_URL = 'https://github.com/yeeun-lee-bit/doitgo-web'
const absolute = (path: string, locale: Locale) => SITE_URL + localized(path, locale)

export const organization = {
  '@type': 'Organization', '@id': ORG, name: 'LY STUDIO', url: SITE_URL,
  logo: { '@type': 'ImageObject', url: `${SITE_URL}/icons/icon-512.png`, width: 512, height: 512 },
  brand: { '@type': 'Brand', name: 'DOITGO', alternateName: '두잇고' },
}
const website = { '@type': 'WebSite', '@id': SITE, name: 'DOITGO', alternateName: ['두잇고', 'doitgo'], url: `${SITE_URL}/`, inLanguage: ['ko', 'en'], publisher: { '@id': ORG } }

const app = (locale: Locale) => ({
  '@type': 'WebApplication', '@id': APP,
  name: 'DOITGO', alternateName: '두잇고', url: absolute('/', locale),
  description: locale === 'ko'
    ? 'PDF, 한글(HWP·HWPX), Excel 문서를 설치와 가입 없이 브라우저에서 고치고 바꾸는 무료 문서 도구. 파일을 서버로 전송하지 않습니다.'
    : 'A free document tool that edits and converts PDF, Korean HWP/HWPX and Excel files in the browser, with no install or account. Files are not sent to a server.',
  applicationCategory: 'BusinessApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript and a recent version of Chrome, Edge, Safari or Firefox',
  isAccessibleForFree: true, inLanguage: ['ko', 'en'],
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' },
  featureList: FEATURES.map((feature) => feature.name[locale]),
  screenshot: `${SITE_URL}/tour/pdf-${locale}-wide.webp`,
  publisher: { '@id': ORG },
})

export const homeSchema = (locale: Locale) => ({ '@context': 'https://schema.org', '@graph': [organization, website, app(locale)] })

export function breadcrumb(locale: Locale, trail: { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: tr('홈', undefined, locale), path: '/' }, ...trail].map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.name, item: absolute(item.path, locale) })),
  }
}
export const faqSchema = (items: { q: Text; a: Text }[], locale: Locale) => ({
  '@type': 'FAQPage', inLanguage: locale,
  mainEntity: items.map((item) => ({ '@type': 'Question', name: item.q[locale], acceptedAnswer: { '@type': 'Answer', text: item.a[locale] } })),
})
const page = (type: string, path: string, locale: Locale, name: string, description: string) => ({
  '@type': type, '@id': `${absolute(path, locale)}#page`, url: absolute(path, locale), name, description, inLanguage: locale,
  dateModified: CONTENT_DATE, isPartOf: { '@id': SITE }, publisher: { '@id': ORG },
})
export const graph = (...items: object[]) => ({ '@context': 'https://schema.org', '@graph': [organization, website, ...items] })

export const featureSchema = (feature: Feature, locale: Locale) => {
  const path = `/features/${feature.slug}`
  return graph(
    { ...page('WebPage', path, locale, feature.title[locale], feature.description[locale]), about: { '@id': APP } },
    { '@type': 'WebApplication', '@id': APP, name: 'DOITGO', alternateName: '두잇고', url: `${SITE_URL}/`, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', isAccessibleForFree: true, offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' }, featureList: [feature.name[locale]], publisher: { '@id': ORG } },
    breadcrumb(locale, [{ name: tr('기능별 안내', undefined, locale), path: '/features' }, { name: feature.name[locale], path }]),
    faqSchema(feature.faq, locale),
  )
}
export const guideSchema = (guide: Guide, locale: Locale) => {
  const path = `/guide/${guide.slug}`
  return graph(
    {
      ...page('TechArticle', path, locale, guide.title[locale], guide.description[locale]), headline: guide.title[locale], datePublished: CONTENT_DATE,
      author: { '@id': ORG }, mainEntityOfPage: absolute(path, locale), image: `${SITE_URL}/${guide.shot ? `tour/${guide.shot}-${locale}-wide.webp` : 'og.png'}`,
    },
    { '@type': 'HowTo', name: guide.title[locale], inLanguage: locale, step: guide.steps.map((step, index) => ({ '@type': 'HowToStep', position: index + 1, name: step.name[locale], text: step.text[locale] })) },
    breadcrumb(locale, [{ name: tr('사용 가이드', undefined, locale), path: '/guide' }, { name: guide.title[locale], path }]),
    faqSchema(guide.faq, locale),
  )
}
export const pageSchema = (type: string, path: string, locale: Locale, name: string, description: string, ...more: object[]) =>
  graph(page(type, path, locale, name, description), breadcrumb(locale, [{ name, path }]), ...more)
