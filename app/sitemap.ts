import type { MetadataRoute } from 'next'
import { localized, SITE_URL } from '@/lib/site/config'
import { FEATURES } from '@/lib/site/content'

export const dynamic = 'force-static'

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    '/',
    '/features',
    ...FEATURES.map((f) => `/features/${f.slug}`),
    '/guide',
    '/faq',
    '/contact',
    '/beta',
    '/privacy',
    '/terms',
  ]
  return paths.flatMap((path) => {
    const languages = { ko: SITE_URL + localized(path, 'ko'), en: SITE_URL + localized(path, 'en') }
    return (['ko', 'en'] as const).map((locale) => ({ url: languages[locale], alternates: { languages } }))
  })
}
