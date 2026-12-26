// 번들러가 자동으로 복사한 한글 엔진 원본(30MB)을 지웁니다. 실제로는 /engines의 압축본을 씁니다.
// Cloudflare Pages는 파일당 25MB까지만 받으므로, 넘는 파일이 남으면 배포 전에 실패시킵니다.
import { readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
for (const file of walk('out')) if (/rhwp_bg\..*\.wasm$/.test(file)) rmSync(file)
const large = walk('out').filter((file) => statSync(file).size > 25 * 1024 * 1024)
if (large.length) {
  console.error(`25MB를 넘는 파일: ${large.join(', ')}`)
  process.exit(1)
}

// 방문 통계를 켰을 때만 보안 정책에 Cloudflare 주소를 더합니다. 끄면 다른 서버로의 연결을 모두 막습니다.
if (process.env.NEXT_PUBLIC_CF_ANALYTICS_TOKEN) {
  const headers = readFileSync('out/_headers', 'utf8')
  const next = headers.replace("script-src 'self'", "script-src 'self' https://static.cloudflareinsights.com").replace("connect-src 'self'", "connect-src 'self' https://cloudflareinsights.com")
  if (next === headers) throw new Error('보안 정책(CSP)을 찾지 못했습니다.')
  writeFileSync('out/_headers', next)
}
