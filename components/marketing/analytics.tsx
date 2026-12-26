/**
 * Cloudflare Web Analytics(쿠키 없음). NEXT_PUBLIC_CF_ANALYTICS_TOKEN을 넣고 배포했을 때만 켜집니다.
 * 소개 페이지에만 넣고 작업 화면(/app, /editor)에는 넣지 않습니다. 켜면 개인정보처리방침 문구와 CSP도 함께 바뀝니다(scripts/prune-out.mjs).
 */
export const ANALYTICS_TOKEN = process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN ?? ''

export function Analytics() {
  if (!ANALYTICS_TOKEN) return null
  return <script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: ANALYTICS_TOKEN, spa: false })} />
}
