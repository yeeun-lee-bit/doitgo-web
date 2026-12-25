// 번들러가 자동으로 복사한 한글 엔진 원본(30MB)을 지웁니다. 실제로는 /engines의 압축본을 씁니다.
// Cloudflare Pages는 파일당 25MB까지만 받으므로, 넘는 파일이 남으면 배포 전에 실패시킵니다.
import { readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
for (const file of walk('out')) if (/rhwp_bg\..*\.wasm$/.test(file)) rmSync(file)
const large = walk('out').filter((file) => statSync(file).size > 25 * 1024 * 1024)
if (large.length) {
  console.error(`25MB를 넘는 파일: ${large.join(', ')}`)
  process.exit(1)
}
