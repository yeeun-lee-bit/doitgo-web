// PDF용 글꼴을 준비합니다. 실행: node scripts/build-fonts.mjs <Pretendard-Regular.ttf와 Pretendard-Bold.ttf가 있는 폴더>
//  - *.core.ttf.gz: 라틴 문자, 기호, 자주 쓰는 한글 2,350자(KS X 1001). 대부분의 문서는 이 파일만 받습니다.
//  - *.full.ttf.gz: 전체 글자. core에 없는 글자를 쓸 때만 받습니다.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import ts from 'typescript'

const source = ts.transpileModule(readFileSync('lib/pdf/ttf-subset.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const { parseTtf, subsetTtf } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)

const codes = new Set()
for (const [from, to] of [[0x20, 0x7e], [0xa0, 0x17f], [0x2010, 0x2044], [0x2070, 0x209f], [0x20a0, 0x20bf], [0x2100, 0x214f], [0x3130, 0x318f]]) {
  for (let code = from; code <= to; code += 1) codes.add(code)
}
const decoder = new TextDecoder('euc-kr')
for (let high = 0xa1; high <= 0xc8; high += 1) {
  for (let low = 0xa1; low <= 0xfe; low += 1) {
    const text = decoder.decode(Uint8Array.of(high, low))
    if ([...text].length === 1 && text !== '\ufffd') codes.add(text.codePointAt(0))
  }
}
for (const weight of ['Regular', 'Bold']) {
  const bytes = new Uint8Array(readFileSync(join(process.argv[2], `Pretendard-${weight}.ttf`)))
  const font = parseTtf(bytes)
  for (const [kind, list] of [['core', codes], ['full', font.cmap.keys()]]) {
    const file = `public/fonts/pdf-v1/pretendard-${weight.toLowerCase()}.${kind}.ttf.gz`
    const packed = gzipSync(subsetTtf(font, list, { keepNames: true }), { level: 9 })
    writeFileSync(file, packed)
    console.log(file, packed.length)
  }
}
