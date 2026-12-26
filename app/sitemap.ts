import type { MetadataRoute } from 'next'
import { localized, SITE_URL } from '@/lib/site/config'
import { FEATURES } from '@/lib/site/content'
import { AUDIENCES, CONTENT_DATE, GUIDES } from '@/lib/site/guides'

export const dynamic = 'force-static'

export default function sitemap(): MetadataRoute.Sitemap {
  // 내용을 실제로 고친 날만 적습니다. 고치지 않은 페이지에는 날짜를 넣지 않습니다.
  const revised = ['/', '/features', ...FEATURES.map((f) => `/features/${f.slug}`), '/guide', ...GUIDES.map((g) => `/guide/${g.slug}`), ...AUDIENCES.map((a) => `/for/${a.slug}`), '/how-it-works', '/faq']
  return [...revised, '/contact', '/beta', '/privacy', '/terms'].flatMap((path) => {
    const ko = SITE_URL + localized(path, 'ko')
    const en = SITE_URL + localized(path, 'en')
    const lastModified = revised.includes(path) ? { lastModified: CONTENT_DATE } : {}
    return [ko, en].map((url) => ({ url, ...lastModified, alternates: { languages: { ko, en, 'x-default': en } } }))
  })
}
