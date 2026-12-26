// 실제 공개 서식으로 한글 문서 편집·저장을 확인합니다.
// 실행: node tests/forms.mjs <서식 폴더 또는 파일...>   서식 파일은 저장소에 올리지 않습니다.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { build } from 'esbuild'
import * as playwright from 'playwright'
import { serve } from './server.mjs'

const files = process.argv.slice(2).flatMap((path) => (statSync(path).isDirectory() ? readdirSync(path).map((name) => join(path, name)) : [path])).filter((path) => /\.hwpx?$/i.test(path))
const out = 'tests/output/forms'
mkdirSync(`${out}/app`, { recursive: true })
await build({ entryPoints: ['tests/harness.ts'], bundle: true, format: 'esm', splitting: true, outdir: `${out}/app`, entryNames: 'harness', tsconfig: 'tsconfig.json', external: ['fs', 'path', 'crypto', 'module', 'url'], define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error', jsx: 'automatic' })
writeFileSync(`${out}/app/index.html`, '<!doctype html><meta charset="utf-8"><style>@font-face{font-family:"Nanum Myeongjo";src:url(/fonts/NanumMyeongjo-Regular.ttf)}</style><script type="module" src="/harness.js"></script>')
const server = await serve([`${out}/app`, 'public'])
const browser = await playwright[process.env.BROWSER ?? 'chromium'].launch({ channel: process.env.CHANNEL || undefined })
const page = await browser.newPage({ locale: 'ko-KR' })
if (process.env.VERBOSE) page.on('console', (message) => /preserving/.test(message.text()) && console.log('     ', message.text().slice(0, 300)))
await page.goto(`http://127.0.0.1:${server.port}/`)
await page.waitForFunction(() => window.T)

let failed = 0
for (const file of files) {
  const result = await page.evaluate(async ({ name, data, tables }) => {
    const source = Uint8Array.from(atob(data), (char) => char.charCodeAt(0))
    const stats = { cells: 0, body: 0, checks: 0, stamps: 0, lines: 0 }
    try {
      const s = await T.session.HwpSession.open(name, source)
      const pages = s.pageCount
      // 각 쪽을 격자로 눌러 빈 칸을 채우고, 확인란을 켭니다.
      const seen = new Set()
      const written = []
      for (let p = 0; p < Math.min(pages, 4); p += 1) {
        const size = s.pageSize(p)
        for (let y = 60; y < size.height - 60 && stats.cells < 12; y += 22) {
          for (const x of [size.width * 0.25, size.width * 0.5, size.width * 0.75]) {
            let target
            try { target = s.pick(p, x, y) } catch { continue }
            const key = JSON.stringify([target.section, target.paragraph, target.path])
            if (seen.has(key)) continue
            seen.add(key)
            const marks = T.session.findChecks(target.text)
            const open = marks.find((mark) => !mark.checked)
            if (open && stats.checks < 5) {
              const next = T.session.toggleCheck(target.text, open, '☑')
              try { s.write(target, next); stats.checks += 1; written.push(next.trim()) } catch {}
            } else if (target.path && target.text.trim() === '' && stats.cells < 12) {
              const value = `시험${stats.cells + 1}`
              try { s.write(target, target.text + value); stats.cells += 1; written.push(value) } catch {}
            } else if (target.path && target.text.includes('\n') && stats.lines < 3) {
              // 줄바꿈이 있는 칸: 첫 줄을 바꾸고 줄을 더해도 나머지 줄바꿈이 그대로여야 합니다.
              const value = target.text.replace(/^[^\n]*/, '첫 줄 바꿈\n둘째 줄 추가')
              try { s.write(target, value); stats.lines += 1; written.push('둘째 줄 추가'); const now = s.pick(p, x, y); if (now.path && JSON.stringify(now.path) === JSON.stringify(target.path) && now.text !== value) throw 0 } catch (error) { if (error === 0) return { ok: false, error: '줄바꿈이 달라짐', stats } }
            } else if (!target.path && target.text.trim().length > 4 && stats.body < 2) {
              const value = target.text.replace(/(\S)\s*$/, '$1 확인')
              try { s.write(target, value); stats.body += 1; written.push(value.trim()) } catch {}
            }
          }
        }
      }
      // 표 편집: 줄·칸을 더하고 빼면 원래 크기로 돌아오고, 새 표가 저장 뒤에도 남아야 합니다.
      if (tables) {
        let cell = null, body = null
        for (let p = 0; p < Math.min(pages, 3); p += 1) for (let y = 60; y < s.pageSize(p).height - 60 && !(cell && body); y += 20) for (const x of [0.3, 0.6]) { try { const t = s.pick(p, s.pageSize(p).width * x, y); if (t.path) cell ??= t; else if (t.text.trim()) body ??= t } catch {} }
        stats.table = {}
        if (cell) for (const action of ['row-add', 'column-add', 'column-delete', 'row-delete']) { try { s.changeTable(cell, action); if (action.endsWith('delete') && !s.undo()) throw new Error('실행 취소 안 됨'); stats.table[action] = 1 } catch (error) { stats.table[action] = error.message } }
        if (cell) try { s.changeTable(cell, 'row-add') } catch {}
        if (body) try { s.insertTable(body, 2, 3); stats.table.insert = 1 } catch (error) { stats.table.insert = error.message }
      }
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 120
      const context = canvas.getContext('2d'); context.strokeStyle = '#c00'; context.lineWidth = 8; context.arc(60, 60, 50, 0, 7); context.stroke()
      const png = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), (char) => char.charCodeAt(0))
      const size = s.pageSize(0)
      try { s.stamp(0, size.width * 0.7, size.height * 0.8, { bytes: png, extension: 'png', width: 120, height: 120, name: '도장' }, 15); stats.stamps += 1 } catch (error) { stats.stampError = String(error.message) }
      const after = s.pageCount
      const report = await s.save(s.format)
      const again = await T.session.HwpSession.open(name, report.bytes)
      const text = T.session.shapeOf(again.doc).text.replace(/[\s\uFFFC]+/g, '')
      const missing = written.filter((value) => !text.includes(value.split('\uFFFC').pop().replace(/\s+/g, '').slice(-8)))
      const fonts = s.fonts()
      let binary = ''; for (let i = 0; i < report.bytes.length; i += 32768) binary += String.fromCharCode(...report.bytes.subarray(i, i + 32768))
      return { ok: missing.length === 0, pages, after, reopened: report.pageCount, method: report.method, changed: report.changedParagraphs, notes: report.notes, stats, missing: missing.slice(0, 3), fonts: fonts.length, lacking: fonts.filter((f) => !f.installed).map((f) => f.name + (f.measured ? '' : '(폭 추정)')), data: btoa(binary) }
    } catch (error) {
      return { ok: false, error: String(error?.stack ?? error).slice(0, 300), stats }
    }
  }, { name: basename(file), data: readFileSync(file).toString('base64'), tables: Boolean(process.env.TABLES) })
  const { data, ...rest } = result
  if (data) writeFileSync(join(out, basename(file)), Buffer.from(data, 'base64'))
  const good = rest.ok && rest.reopened === rest.after
  if (!good) failed += 1
  console.log(`${good ? '통과' : '실패'}  ${basename(file)}  ${JSON.stringify(rest)}`)
}
await browser.close()
server.close()
console.log(`\n${files.length - failed}/${files.length} 통과`)
process.exit(failed ? 1 : 0)
