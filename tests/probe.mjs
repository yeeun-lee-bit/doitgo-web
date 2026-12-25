// WebKit에서만 멈추는 문제를 찾기 위한 기록. 편집 화면의 상태를 시간별로 남깁니다.
import * as playwright from 'playwright'
import { serve } from './server.mjs'
const site = await serve(['out'])
const browser = await playwright[process.env.BROWSER ?? 'webkit'].launch()
const page = await (await browser.newContext({ locale: 'ko-KR', viewport: { width: 1440, height: 900 } })).newPage()
const log = []
const started = Date.now()
const note = (text) => log.push(`${((Date.now() - started) / 1000).toFixed(1)}s ${text}`)
page.on('console', (message) => note(`콘솔 ${message.type()} ${message.text().slice(0, 160)}`))
page.on('pageerror', (error) => note(`오류 ${error.message.slice(0, 200)}`))
await page.goto(`http://127.0.0.1:${site.port}/editor/`)
await page.setInputFiles('input[type=file]', 'tests/fixtures/application.pdf')
await page.waitForURL(/doc=/)
let last = ''
const watch = async (label, seconds) => {
  for (let count = 0; count < seconds * 2; count += 1) {
    const value = await Promise.race([
      page.evaluate(async () => {
        const start = performance.now()
        const frame = await Promise.race([new Promise((done) => requestAnimationFrame(() => done(Math.round(performance.now() - start)))), new Promise((done) => setTimeout(() => done('rAF 없음'), 1500))])
        return `rAF ${typeof frame === 'number' ? (frame > 200 ? frame : 'ok') : frame} 쪽 ${[...document.querySelectorAll('[data-page-id]')].map((node) => Math.round(node.getBoundingClientRect().width))} 캔버스 ${[...document.querySelectorAll('canvas')].map((node) => `${node.width}${getComputedStyle(node).opacity === '0' ? '숨김' : ''}`)} 배율 ${devicePixelRatio} 단추 ${[...document.querySelectorAll('header button')].filter((node) => node.disabled).length}`
      }),
      new Promise((done) => setTimeout(() => done('화면이 응답하지 않음'), 4000)),
    ])
    if (value !== last) note(`${label} ${value}`)
    last = value
    await new Promise((done) => setTimeout(done, 500))
  }
}
await watch('열기', 8)
await page.getByRole('button', { name: '텍스트', exact: true }).first().click({ timeout: 5000 }).catch((error) => note(`텍스트 단추 ${error.message.slice(0, 80)}`))
const box = await page.locator('[data-page-id]').first().boundingBox({ timeout: 3000 }).catch(() => null)
if (box) await page.mouse.click(box.x + 200, box.y + 300)
await watch('텍스트', 3)
await page.getByRole('button', { name: '저장', exact: true }).first().click({ timeout: 5000 }).catch((error) => note(`저장 단추 ${error.message.slice(0, 80)}`))
await watch('저장', 15)
console.log(log.join('\n'))
await browser.close()
site.close()
