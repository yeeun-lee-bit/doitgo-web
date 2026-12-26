// 첫 화면의 제품 소개 그림을 실제 앱 화면에서 찍습니다. 문서는 모두 합성 시험 문서입니다.
// 실행: pnpm build && node scripts/capture-tour.mjs && pnpm build
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { chromium } from 'playwright'
import { serve } from '../tests/server.mjs'

const out = 'public/tour'
mkdirSync(out, { recursive: true })
const site = await serve(['out'])
const base = `http://127.0.0.1:${site.port}`
const browser = await chromium.launch()
for (const locale of ['ko', 'en']) for (const [size, viewport, scale] of [['wide', { width: 1440, height: 810 }, 1600 / 1440], ['narrow', { width: 390, height: 780 }, 2]]) {
  const wide = size === 'wide'
  const context = await browser.newContext({ locale: locale === 'ko' ? 'ko-KR' : 'en-US', viewport, deviceScaleFactor: scale, serviceWorkers: 'block' })
  await context.addInitScript((value) => localStorage.setItem('paperly.locale', value), locale)
  const page = await context.newPage()
  const open = async (path, file, ready) => {
    await page.goto(base + path)
    await page.waitForTimeout(600)
    await page.setInputFiles('input[type=file]', `tests/fixtures/${file}`)
    await page.locator(ready).first().waitFor({ timeout: 60_000 })
    await page.waitForTimeout(2500)
  }
  const shoot = async (id) => {
    const png = `/tmp/tour-${id}.png`
    await page.screenshot({ path: png })
    execFileSync('python3', ['-c', `from PIL import Image; Image.open('${png}').convert('RGB').save('${out}/${id}-${locale}-${size}.webp', quality=82, method=6)`])
    rmSync(png)
  }
  await open('/editor/', 'application.pdf', '[data-page-id] canvas')
  const paper = await page.locator('[data-page-id]').first().boundingBox()
  await page.getByRole('button', { name: locale === 'ko' ? '텍스트' : 'Text', exact: true }).locator('visible=true').first().click()
  await page.mouse.click(paper.x + paper.width * 0.655, paper.y + paper.height * 0.128)
  await page.waitForTimeout(400)
  await page.locator('textarea:visible').first().fill(locale === 'ko' ? '김두잇' : 'Kim Doit')
  if (!wide) await page.keyboard.press('Escape')
  await page.waitForTimeout(700)
  await shoot('pdf')
  await open('/app/hwp/', 'form-application.hwpx', 'canvas[data-hwp-page="0"]')
  const sheet = await page.locator('canvas[data-hwp-page="0"]').boundingBox()
  if (wide) await page.mouse.click(sheet.x + sheet.width * 0.43, sheet.y + sheet.height * 0.182)
  await page.waitForTimeout(900)
  if (wide) await page.locator('textarea:visible').first().fill('김두잇')
  await shoot('hwp')
  await open('/app/sheet/', 'settlement-calc.xlsx', '[data-cell="A4"]')
  // 셀은 그림처럼 그려지므로 자리를 눌러 고릅니다.
  const cell = await page.locator('[data-cell="C4"]').boundingBox()
  await page.mouse.click(cell.x + cell.width / 2, cell.y + cell.height / 2)
  await page.waitForTimeout(400)
  await shoot('sheet')
  await context.close()
}
await browser.close()
site.close()
