// 화면 전수 점검: 모든 화면을 너비 8종(320~1920px) × 한국어·영어로 실제로 그려 넘침·글자 크기·터치 크기·잘림·겹침을 잽니다.
// 실행: node tests/layout.mjs [라벨]   결과: tests/output/layout/<라벨>/  (AXE=1이면 axe-core 접근성 검사 포함)
import * as playwright from 'playwright'
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs'
import { serve } from './server.mjs'

const label = process.argv[2] ?? 'now'
const out = `tests/output/layout/${label}`
mkdirSync(out, { recursive: true })
const root = process.env.ROOT ?? 'out'
const site = process.env.BASE_URL ? { close() {} } : await serve([root])
const base = process.env.BASE_URL?.replace(/\/$/, '') ?? `http://127.0.0.1:${site.port}`
const engine = process.env.BROWSER ?? 'chromium'
const browser = await playwright[engine].launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {})
const widths = (process.env.WIDTHS ?? '320,360,390,768,1024,1280,1440,1920').split(',').map(Number)
const all = ['/', '/features/', '/features/edit-pdf/', '/guide/', '/guide/public-job-application/', '/for/job-seekers/', '/how-it-works/', '/faq/', '/beta/', '/contact/', '/privacy/', '/terms/', '/app/', '/app/documents/', '/app/convert/', '/app/organize/', '/app/hwp/', '/app/sheet/', '/app/batch/', '/app/format/', '/app/apply/', '/app/validate/', '/app/signature/', '/app/settings/', '/editor/', '/404.html', 'pdf', 'hwp', 'sheet']
const pages = process.env.PAGES ? process.env.PAGES.split(',') : all
const SHOTS = new Set(['/', '/app/', '/app/documents/', '/app/apply/', '/app/hwp/', 'pdf', 'hwp', 'sheet'])
const axe = process.env.AXE ? readFileSync(process.env.AXE, 'utf8') : null

const measure = () => {
  const width = document.documentElement.clientWidth
  const found = []
  const name = (node) => `${node.tagName.toLowerCase()}${node.getAttribute('aria-label') ? `[${node.getAttribute('aria-label')}]` : ''} "${(node.innerText || node.value || node.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 30)}" .${String(node.getAttribute('class') ?? '').split(/\s+/).slice(0, 4).join('.')}`
  const add = (kind, node, detail) => found.push({ kind, what: name(node), detail })
  const visible = (node) => {
    const box = node.getBoundingClientRect()
    const style = getComputedStyle(node)
    return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && Number(style.opacity) > 0.01 && node.checkVisibility?.() !== false
  }
  // 문서 자체를 그리는 곳(용지 위 글자, 셀)은 원본 크기를 따르므로 화면 글자 기준에서 뺍니다.
  const inDocument = (node) => node.closest('[data-compact], [data-page-id], [data-hwp-page], .pdf-page, [data-mock]')
  const scrollers = (node) => { for (let up = node.parentElement; up; up = up.parentElement) if (/(auto|scroll)/.test(getComputedStyle(up).overflowX) && up.scrollWidth > up.clientWidth + 1) return up; return null }
  if (document.documentElement.scrollWidth > width + 1) found.push({ kind: 'overflow-page', what: 'html', detail: `${document.documentElement.scrollWidth} > ${width}` })
  const modal = document.querySelector('dialog[open]')
  for (const node of (modal ?? document.body).querySelectorAll('*')) {
    if (!visible(node) || node.closest('.sr-only, .max-sm\\:sr-only, svg, [aria-hidden="true"]')) continue
    const style = getComputedStyle(node)
    const box = node.getBoundingClientRect()
    if (box.right > width + 1 && !scrollers(node) && !inDocument(node) && box.left < width && style.position !== 'fixed' && !node.closest('[class*="sr-only"]')) add('overflow', node, `오른쪽 ${Math.round(box.right)}`)
    const own = [...node.childNodes].some((child) => child.nodeType === 3 && child.data.trim())
    const size = parseFloat(style.fontSize)
    if (own && !inDocument(node)) {
      if (size < 10) add('font<10', node, `${size}px`)
      else if (size < 12) add('font<12', node, `${size}px`)
      else if (node.matches('p, li, dd') && size < 14 && node.innerText.length > 40 && width < 1024) add('body<14', node, `${size}px`)
      if (style.overflowX !== 'visible' && node.scrollWidth > node.clientWidth + 1 && style.textOverflow !== 'ellipsis' && !/(auto|scroll)/.test(style.overflowX)) add('clipped', node, `${node.scrollWidth} > ${node.clientWidth}`)
      if (style.textOverflow === 'ellipsis' && node.scrollWidth > node.clientWidth + 1 && /^(H1|H2|H3|BUTTON|LABEL)$/.test(node.tagName)) add('truncated', node, `${node.scrollWidth} > ${node.clientWidth}`)
    }
    const control = node.matches('a[href], button, input, select, textarea, summary, [role=button], [role=tab], [role=radio]')
    if (!control || inDocument(node)) continue
    if (width < 1024 && node.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]), textarea, select') && size < 16) add('input<16', node, `${size}px`)
    if (width < 1024) {
      // 문장 안의 링크는 예외입니다(WCAG 2.5.8). 라벨로 감싼 체크 칸은 라벨 크기로 봅니다.
      const inline = node.tagName === 'A' && style.display === 'inline'
      const wrap = node.matches('input') ? node.closest('label') : null
      const target = wrap ? wrap.getBoundingClientRect() : box
      // 가상 요소로 넓힌 누름 영역도 셉니다.
      const after = getComputedStyle(node, '::after')
      const extra = after.content !== 'none' && after.position === 'absolute' ? [parseFloat(after.width) || 0, parseFloat(after.height) || 0] : [0, 0]
      const [w, h] = [Math.max(target.width, extra[0]), Math.max(target.height, extra[1])]
      if (!inline && !(node.disabled) && (w < 43.5 || h < 43.5) && !node.matches('[type=file]')) add(Math.min(w, h) < 24 ? 'touch<24' : 'touch<44', node, `${Math.round(w)}×${Math.round(h)}`)
    }
  }
  // 서로 다른 조작 요소가 겹치는지 봅니다.
  const controls = [...(modal ?? document.body).querySelectorAll('a[href], button, input, select, textarea')].filter((node) => visible(node) && !inDocument(node) && !node.closest('.sr-only') && !node.matches('[type=file],[type=color]'))
  const fixed = (node) => { for (let up = node; up; up = up.parentElement) if (/(fixed|sticky)/.test(getComputedStyle(up).position)) return true; return false }
  for (let i = 0; i < controls.length; i += 1) for (let j = i + 1; j < Math.min(controls.length, i + 40); j += 1) {
    const [a, b] = [controls[i], controls[j]]
    if (a.contains(b) || b.contains(a) || fixed(a) !== fixed(b)) continue
    const [x, y] = [a.getBoundingClientRect(), b.getBoundingClientRect()]
    const [w, h] = [Math.min(x.right, y.right) - Math.max(x.left, y.left), Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top)]
    if (w <= 3 || h <= 3) continue
    // 스크롤 상자에 잘려 실제로는 보이지 않는 부분은 겹침이 아닙니다.
    const [px, py] = [Math.max(x.left, y.left) + w / 2, Math.max(x.top, y.top) + h / 2]
    const hidden = (node) => { for (let up = node.parentElement; up; up = up.parentElement) { const box = up.getBoundingClientRect(); if (getComputedStyle(up).overflow !== 'visible' && (px < box.left || px > box.right || py < box.top || py > box.bottom)) return true } return false }
    if (!hidden(a) && !hidden(b)) add('overlap', a, `${name(b)} ${Math.round(w)}×${Math.round(h)}`)
  }
  return found
}

const report = []
const problems = []
for (const locale of (process.env.LOCALES ?? 'ko,en').split(',')) for (const width of widths) {
  const mobile = width < 1024
  const context = await browser.newContext({ locale: locale === 'ko' ? 'ko-KR' : 'en-US', viewport: { width, height: mobile ? (width < 600 ? 780 : 1024) : 900 }, ...(mobile ? { hasTouch: true, ...(engine === 'firefox' ? {} : { isMobile: true }) } : {}), deviceScaleFactor: 1, serviceWorkers: 'block' })
  await context.addInitScript((value) => { try { localStorage.setItem('paperly.locale', value) } catch {} }, locale)
  const page = await context.newPage()
  page.on('pageerror', (error) => problems.push(`${page.url()} ${error.message}`))
  for (const path of pages) {
    const file = { pdf: ['/editor/', 'application.pdf', 'canvas'], hwp: ['/app/hwp/', 'form-application.hwpx', 'canvas[data-hwp-page="0"]'], sheet: ['/app/sheet/', 'settlement-calc.xlsx', '[data-cell="A4"]'] }[path]
    const url = file ? file[0] : locale === 'en' && !/^\/(app|editor|404)/.test(path) && path !== '/' ? `/en${path}` : path === '/' && locale === 'en' ? '/en/' : path
    const response = await page.goto(base + url, { waitUntil: 'load' }).catch(() => null)
    if (!response) continue
    if (file) {
      await page.setInputFiles('input[type=file]', `tests/fixtures/${file[1]}`)
      const ready = await page.locator(file[2]).first().waitFor({ timeout: 40_000, state: 'attached' }).then(() => true, () => false)
      if (!ready) { problems.push(`${path} ${width} 열리지 않음`); continue }
      await page.waitForTimeout(900)
    } else await page.waitForTimeout(250)
    await page.evaluate(() => document.fonts.ready)
    const found = await page.evaluate(measure)
    if (axe && ([360, 390, 1280, 1440].includes(width))) {
      await page.evaluate(axe)
      const result = await page.evaluate(() => axe.run(document, { resultTypes: ['violations'] }))
      for (const item of result.violations) for (const node of item.nodes.slice(0, 6)) found.push({ kind: `axe:${item.id}`, what: node.html.slice(0, 140), detail: `${item.impact} ${node.any[0]?.message?.slice(0, 160) ?? ''}` })
    }
    report.push({ locale, width, path, found })
    if (SHOTS.has(path)) await page.screenshot({ path: `${out}/${locale}-${width}-${path.replace(/\W+/g, '_') || 'home'}.png` })
  }
  await context.close()
}
await browser.close()
site.close()
writeFileSync(`${out}/report.json`, JSON.stringify({ report, problems }, null, 1))
const totals = {}
const groups = new Map()
for (const { locale, width, path, found } of report) for (const item of found) {
  totals[item.kind] = (totals[item.kind] ?? 0) + 1
  const key = `${item.kind} | ${item.what.replace(/\[.*?\]|".*?"/g, (text) => text.slice(0, 24))}`
  const group = groups.get(key) ?? { count: 0, where: new Set(), detail: item.detail }
  group.count += 1
  group.where.add(`${path}@${width}${locale === 'en' ? 'en' : ''}`)
  groups.set(key, group)
}
// WebKit은 화면을 옮기며 끊긴 미리 읽기 요청도 오류로 알립니다.
if (engine === 'webkit') for (let i = problems.length - 1; i >= 0; i -= 1) if (/due to access control checks/.test(problems[i])) problems.splice(i, 1)
console.log(`${engine} ${browser.version?.() ?? ''} 화면 ${report.length}개 점검`, totals, problems.length ? JSON.stringify(problems.slice(0, 3)) : '')
const lines = [...groups].sort((a, b) => b[1].count - a[1].count).map(([key, group]) => `${group.count}\t${key}\t${group.detail}\t${[...group.where].slice(0, 4).join(' ')}`)
writeFileSync(`${out}/summary.tsv`, lines.join('\n'))
// 기준: 넘침·잘림·10px 미만·입력 16px 미만·겹침은 0이어야 합니다.
const hard = Object.entries(totals).filter(([kind]) => /^(overflow|clipped|font<10|input<16|overlap|touch<24)/.test(kind) || kind.startsWith('axe:'))
if (process.env.STRICT) process.exit(hard.length || problems.length ? 1 : 0)
