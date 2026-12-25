import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site/config'

export const dynamic = 'force-static'

export default function robots(): MetadataRoute.Robots {
  const disallow = ['/editor', '/app/']
  return {
    rules: [
      { userAgent: '*', allow: '/', disallow },
      // 검색·답변 서비스의 검색용 크롤러. 전체 규칙과 같지만 의도를 분명히 적습니다.
      { userAgent: ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Googlebot', 'Bingbot'], allow: '/', disallow },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  }
}
