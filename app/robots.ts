import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site/config'

export const dynamic = 'force-static'

/**
 * 작업 화면(/app, /editor)은 막지 않고 각 페이지의 noindex로 제외합니다.
 * robots.txt로 막으면 검색엔진이 noindex를 읽지 못해 주소만 색인될 수 있습니다.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: '/' },
      // 검색·답변 서비스의 검색용 크롤러. 전체 규칙과 같지만 의도를 분명히 적습니다.
      { userAgent: ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot', 'Googlebot', 'Bingbot', 'Yeti'], allow: '/' },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
