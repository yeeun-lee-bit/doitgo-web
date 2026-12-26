// tr()에 넘긴 한국어 문구와 메뉴 이름에 영어 번역이 있는지 검사합니다. 실행: pnpm check:i18n
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : [],
  )
const parse = (file) => ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
const known = new Set()
;(function visit(node) {
  if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.name)) known.add(node.name.text)
  ts.forEachChild(node, visit)
})(parse('lib/i18n/en.ts'))

const missing = []
for (const file of ['app', 'components', 'lib', 'hooks'].flatMap(walk)) {
  ;(function visit(node) {
    let key
    if (ts.isCallExpression(node) && /^(tr|t)$/.test(node.expression.getText()) && node.arguments[0] && ts.isStringLiteralLike(node.arguments[0])) key = node.arguments[0].text
    if ((file === join('lib', 'nav.ts') || file === join('lib', 'tools.ts')) && ts.isPropertyAssignment(node) && /^(label|description)$/.test(node.name.getText()) && ts.isStringLiteral(node.initializer)) key = node.initializer.text
    if (key && /[가-힣]/.test(key) && !known.has(key)) missing.push(`${file}: ${key}`)
    ts.forEachChild(node, visit)
  })(parse(file))
}
if (missing.length) {
  console.error(`번역 누락 ${missing.length}건\n${missing.join('\n')}`)
  process.exit(1)
}
console.log(`번역 ${known.size}건, 누락 없음`)
