// 브라우저에서 쓰는 엔진 파일을 node_modules에서 public/engines로 복사합니다. 빌드 전에 자동 실행됩니다.
// Cloudflare Pages는 파일 하나를 25MB까지만 받으므로 큰 WASM은 gzip으로 저장하고 브라우저에서 풉니다.
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const out = 'public/engines'
rmSync(out, { recursive: true, force: true })
mkdirSync(`${out}/tesseract`, { recursive: true })
mkdirSync(`${out}/licenses`, { recursive: true })
const from = (path) => `node_modules/${path}`

cpSync(from('harfbuzzjs/dist/harfbuzz-subset.wasm'), `${out}/harfbuzz-subset.wasm`)
cpSync(from('@neslinesli93/qpdf-wasm/dist/qpdf.wasm'), `${out}/qpdf.wasm`)
writeFileSync(`${out}/rhwp.wasm.gz`, gzipSync(readFileSync(from('@rhwp/core/rhwp_bg.wasm')), { level: 9 }))
cpSync(from('tesseract.js/dist/worker.min.js'), `${out}/tesseract/worker.min.js`)
for (const name of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
  cpSync(from(`tesseract.js-core/${name}`), `${out}/tesseract/${name}`)
}
for (const lang of ['kor', 'eng']) {
  cpSync(from(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`), `${out}/tesseract/${lang}.traineddata.gz`)
}
cpSync(from('harfbuzzjs/LICENSE'), `${out}/licenses/harfbuzz.txt`)
cpSync(from('@neslinesli93/qpdf-wasm/LICENSE'), `${out}/licenses/qpdf-wasm.txt`)
cpSync(from('@rhwp/core/LICENSE'), `${out}/licenses/rhwp.txt`)
cpSync(from('@rhwp/core/notices/THIRD_PARTY_LICENSES.md'), `${out}/licenses/rhwp-third-party.md`)
cpSync(from('tesseract.js/LICENSE.md'), `${out}/licenses/tesseract.txt`)

const limit = 25 * 1024 * 1024
for (const name of ['rhwp.wasm.gz', 'qpdf.wasm', 'harfbuzz-subset.wasm']) {
  const { size } = statSync(`${out}/${name}`)
  if (size > limit) throw new Error(`${name}이(가) Cloudflare Pages 파일 한도 25MB를 넘습니다: ${size}`)
}
console.log('엔진 파일 준비 완료 → public/engines')
