// 빌드한 사이트를 실제 브라우저에서 조작해 저장 결과까지 확인합니다. 먼저 pnpm build. 실행: pnpm test:ui
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import * as playwright from 'playwright'
import { PDFDocument } from 'pdf-lib'
import { serve } from './server.mjs'

const out = 'tests/output/ui'
mkdirSync(out, { recursive: true })
// BASE_URL을 주면 배포된 미리보기를 시험합니다. BROWSER: chromium·firefox·webkit, CHANNEL: msedge 등
const site = process.env.BASE_URL ? { close() {} } : await serve(['out'])
const base = process.env.BASE_URL?.replace(/\/$/, '') ?? `http://127.0.0.1:${site.port}`
const engine = process.env.BROWSER ?? 'chromium'
const browser = await playwright[engine].launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {})
const problems = []
// 결함이 아닌 브라우저 알림: 카카오톡이 없는 PC, 화면을 옮기며 끊긴 요청(Firefox·WebKit), Windows에서 빌드한 결과의 미리 읽기 파일 이름
// Cloudflare가 끼워 넣은 통계 코드를 CSP가 막은 알림도 결함이 아닙니다. 끼워 넣는지는 tests/seo.mjs http가 따로 알립니다.
const harmless = (text, url) => (/static\.cloudflareinsights\.com/.test(text) && /Content.Security.Policy/i.test(text)) || /invalid password|(Failed|Not allowed) to launch '(kakaotalk|intent):'/.test(text) || (engine === 'firefox' && /ServiceWorker intercepted/.test(text)) || (engine === 'webkit' && /due to access control checks/.test(text)) || (process.platform === 'win32' && /\/__next\./.test(url))
const results = []
const requests = []
const seen = new WeakMap()
// 브라우저가 멈춰도 그때까지의 결과를 남깁니다.
setTimeout(() => { console.log(`실패  시간 초과\n      ${results.length}번째 뒤에서 멈춤\n${results.filter(Boolean).length}/${results.length} 통과`); process.exit(1) }, 14 * 60_000).unref()
async function open(options = {}) {
  const context = await browser.newContext({ locale: 'ko-KR', viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...options })
  // Blob을 저장소에 넣지 못하는 브라우저(일부 WebKit)를 흉내 냅니다.
  if (process.env.NOBLOB) await context.addInitScript(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, ...rest) { if (value && Object.values(value).some((item) => item instanceof Blob)) throw new DOMException('Blob', 'DataCloneError'); return put.call(this, value, ...rest) }
  })
  context.on('request', (request) => { const item = { method: request.method(), url: request.url(), body: request.postData() }; seen.set(request, item); requests.push(item) })
  // 보안 정책(CSP)이 막아 실제로 나가지 못한 요청을 구분합니다.
  context.on('requestfailed', (request) => { const item = seen.get(request); if (item) item.blocked = /csp|content.?security/i.test(request.failure()?.errorText ?? '') })
  const page = await context.newPage()
  page.setDefaultTimeout(30_000)
  page.on('pageerror', (error) => !harmless(error.message, '') && problems.push(`${page.url()} ${error.message}`))
  page.on('console', (message) => message.type() === 'error' && !harmless(message.text(), message.location().url ?? '') && problems.push(`${page.url()} ${message.text()} ${message.location().url ?? ''}`))
  return page
}
async function test(name, run) {
  const started = Date.now()
  try {
    const detail = await Promise.race([run(), new Promise((_, reject) => setTimeout(() => reject(new Error('90초 안에 끝나지 않음')), 90_000).unref())])
    results.push(true)
    console.log(`통과  ${name}  (${Date.now() - started}ms)${detail ? `  ${detail}` : ''}`)
  } catch (error) {
    results.push(false)
    console.log(`실패  ${name}\n      ${String(error.message).split('\n').slice(0, 6).join('\n      ')}`)
    await page.screenshot({ path: `${out}/fail-${results.length}.png` }).catch(() => {})
  }
}
const expect = (value, message) => {
  if (!value) throw new Error(message)
}
const fixture = (name) => `tests/fixtures/${name}`
/** 저장소에 있는 문서 목록. 화면이 아니라 실제 저장된 바이트를 확인합니다. */
const stored = (page) => page.evaluate(() => new Promise((resolve, reject) => {
  const request = indexedDB.open('paperly')
  request.onerror = () => reject(request.error)
  request.onsuccess = () => {
    const get = request.result.transaction('documents').objectStore('documents').getAll()
    get.onsuccess = async () => {
      request.result.close()
      const list = await Promise.all(get.result.map(async ({ blob, bytes, ...item }) => ({ ...item, head: Array.from(new Uint8Array(bytes ? bytes.slice(0, 8) : await blob.slice(0, 8).arrayBuffer())) })))
      resolve(list.sort((a, b) => b.updatedAt - a.updatedAt))
    }
  }
}))
const bytesOf = async (page, id) => Buffer.from(await page.evaluate((key) => new Promise((resolve) => {
  const request = indexedDB.open('paperly')
  request.onsuccess = () => {
    const get = request.result.transaction('documents').objectStore('documents').get(key)
    get.onsuccess = () => {
      request.result.close()
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result).split(',')[1])
      reader.readAsDataURL(get.result.bytes ? new Blob([get.result.bytes]) : get.result.blob)
    }
  }
}), id), 'base64')
const openInEditor = async (page, name) => {
  await page.goto(`${base}/editor/`)
  await page.setInputFiles('input[type=file]', fixture(name))
  await page.waitForURL(/doc=/)
  await page.locator('[data-page-id]').first().waitFor()
  await page.waitForTimeout(800)
}
const newest = async (page) => (await stored(page))[0]
const waitNew = async (page, before) => {
  for (let i = 0; i < 120; i += 1) {
    const list = await stored(page)
    if (list.length > before) return list[0]
    await page.waitForTimeout(500)
  }
  throw new Error('새 문서가 저장되지 않음')
}
let page = await open()
// 합성 시험 문서의 비밀번호 (tests/make_fixtures.py)
const [PASSWORD, OWNER] = ['open1234', 'owner1234']

await test('홈: 콧수염 아이콘과 상표 표기', async () => {
  await page.goto(base)
  const icons = await page.locator('link[rel*=icon]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')))
  expect(icons.some((href) => href.startsWith('/favicon.ico')) && icons.some((href) => href.startsWith('/icon.svg')), icons.join())
  expect(!/PAPERLY/i.test(await page.locator('body').innerText()), 'PAPERLY 문구가 남아 있음')
})

// 실제 화면에서 캐릭터가 업로드 영역을 압도하지 않고 버튼이 잘리는 일이 없는지 확인합니다.
await test('홈: 마스코트 비중과 파일 선택 영역 (PC·모바일)', async () => {
  try {
    for (const [width, height, name] of [[1440, 900, 'desktop'], [390, 844, 'mobile']]) {
      await page.setViewportSize({ width, height })
      await page.goto(base)
      const panel = page.locator('[data-hero-drop]')
      await panel.waitFor()
      const mascot = panel.locator(':scope > svg')
      const box = await mascot.boundingBox()
      const upload = await panel.boundingBox()
      expect(box && box.width >= 50 && box.width <= 65, '마스코트 크기가 작아지지 않음')
      expect(upload && box.width <= upload.width * 0.25, '마스코트 비중이 큼')
      expect(await panel.locator('input[type=file]').count() === 1, '파일 선택 기능이 없음')
      expect(await mascot.locator('path[d^="M31 40c-2.9"]').count() === 1, '간결한 콧수염 미반영')
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), '가로 화면 넘침')
      await page.screenshot({ path: `${out}/home-mascot-${name}.png` })
    }
  } finally {
    await page.setViewportSize({ width: 1440, height: 900 })
  }
})

const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
const textOf = async (bytes) => {
  const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0, standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/' }).promise
  let text = ''
  for (let i = 1; i <= doc.numPages; i += 1) text += `${(await (await doc.getPage(i)).getTextContent()).items.map((item) => item.str).join('')}\n`
  return text
}
const tool = (name) => page.getByRole('toolbar', { name: '문서 도구' }).getByRole('button', { name, exact: true })
const save = async () => {
  const before = (await stored(page)).length
  await page.getByRole('button', { name: '저장', exact: true }).click()
  const saved = await waitNew(page, before)
  const bytes = await bytesOf(page, saved.id)
  return { saved, bytes, text: await textOf(bytes) }
}
const sheet = () => page.locator('[data-page-id]').first()
const at = async (x, y) => {
  const box = await sheet().boundingBox()
  return [box.x + box.width * x, box.y + box.height * y]
}

await test('편집기: 텍스트 추가 → 저장 → 다시 열기', async () => {
  await openInEditor(page, 'application.pdf')
  await page.getByRole('button', { name: '텍스트', exact: true }).first().click()
  await page.mouse.click(...(await at(0.3, 0.45)))
  await page.getByRole('complementary', { name: '속성' }).locator('textarea').fill('화면 시험 확인 문구')
  const { text, saved } = await save()
  expect(text.replace(/\s/g, '').includes('화면시험확인문구'), '추가한 글자가 저장본에 없음')
  return `${saved.name} ${saved.pageCount}쪽`
})

await test('편집기: 다시 저장하면 버전 기록에 남음', async () => {
  const before = await stored(page)
  await page.getByRole('complementary', { name: '속성' }).locator('textarea').fill('두 번째 저장 문구')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  for (let i = 0; i < 60 && (await newest(page)).updatedAt === before[0].updatedAt; i += 1) await page.waitForTimeout(500)
  const after = await stored(page)
  expect(after.length === before.length, `문서 수 ${before.length} → ${after.length}`)
  expect((await textOf(await bytesOf(page, after[0].id))).replace(/\s/g, '').includes('두번째저장문구'), '새 내용이 없음')
})

await test('편집기: 원본 본문 글자 고치기 (예전 글자는 파일에서 삭제)', async () => {
  await openInEditor(page, 'office-export.pdf')
  await tool('본문 수정').click()
  const segment = page.locator('[data-segment]').first()
  await segment.waitFor()
  const old = await segment.getAttribute('data-segment')
  await segment.click()
  await page.getByRole('complementary', { name: '속성' }).locator('textarea').fill('고친 제목입니다')
  const { text } = await save()
  expect(text.replace(/\s/g, '').includes('고친제목입니다'), '새 글자 없음')
  expect(!text.includes(old), `예전 글자가 남음: ${old}`)
  return `「${old}」 → 「고친 제목입니다」`
})

await test('편집기: 양식 칸 입력 후 저장', async () => {
  await openInEditor(page, 'form.pdf')
  const input = page.locator('input[data-field]:not([type=checkbox]):not([type=radio])').first()
  await input.waitFor()
  const name = await input.getAttribute('data-field')
  await input.fill('홍길동')
  const { bytes } = await save()
  const form = (await PDFDocument.load(bytes)).getForm()
  expect(form.getTextField(name).getText() === '홍길동', '칸 값이 다름')
  return `${name}, 칸 ${form.getFields().length}개 유지`
})

await test('편집기: 개인정보 가림은 글자를 완전히 제거', async () => {
  await openInEditor(page, 'bank-statement.pdf')
  await tool('개인정보 가림').click()
  await page.mouse.move(...(await at(0.05, 0.03)))
  await page.mouse.down()
  await page.mouse.move(...(await at(0.95, 0.5)), { steps: 5 })
  await page.mouse.up()
  const { text, saved } = await save()
  expect(text.split('\n')[0].trim() === '', `가린 쪽에 글자가 남음: ${text.slice(0, 60)}`)
  return `${saved.pageCount}쪽`
})

await test('편집기: 최종 미리보기와 원본 비교', async () => {
  await openInEditor(page, 'application.pdf')
  await page.getByRole('button', { name: '최종 미리보기' }).first().click()
  await page.locator('[data-check]').first().waitFor({ timeout: 60_000 })
  const checks = await page.locator('[data-check]').evaluateAll((nodes) => nodes.map((node) => `${node.dataset.check}:${node.dataset.status}`))
  await page.waitForTimeout(1500)
  const ink = await page.locator('dialog[open] canvas').first().evaluate((canvas) => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data.some((value, index) => index % 4 === 0 && value < 100))
  await page.screenshot({ path: `${out}/preview.png` })
  const skew = await page.locator('dialog[open] canvas').first().evaluate((canvas) => { const box = canvas.getBoundingClientRect(); return Math.abs(box.width / box.height - canvas.width / canvas.height) })
  expect(ink, '미리보기가 비어 있음')
  expect(skew < 0.02, `미리보기 비율이 ${skew.toFixed(2)}만큼 찌그러짐`)
  expect(!checks.some((item) => item.endsWith('fail')), checks.join())
  await page.keyboard.press('Escape')
  return checks.join(' ')
})

await test('편집기: 찾아 바꾸기 창과 여러 문서 탭', async () => {
  expect((await page.getByRole('navigation', { name: '열린 문서' }).getByRole('link').count()) >= 3, '탭이 없음')
  await tool('찾아 바꾸기').click()
  const dialog = page.locator('dialog[open]')
  await dialog.locator('input').nth(0).fill('지원')
  await dialog.locator('input').nth(1).fill('신청')
  await dialog.getByRole('button', { name: '찾기', exact: true }).click()
  await dialog.getByText(/줄에서 찾았습니다/).waitFor()
  await dialog.getByRole('button', { name: '모두 바꾸기' }).click()
  await page.getByText(/줄을 바꿨습니다/).first().waitFor()
  await page.keyboard.press('Escape')
  const { text } = await save()
  expect(text.includes('신청'), '바꾼 글자가 없음')
})

await test('편집기: 저장하지 않은 편집 복구', async () => {
  await openInEditor(page, 'rotated.pdf')
  await page.getByRole('button', { name: '텍스트', exact: true }).first().click()
  await page.mouse.click(...(await at(0.3, 0.45)))
  await page.getByRole('complementary', { name: '속성' }).locator('textarea').fill('복구 시험')
  await page.waitForTimeout(3000)
  page.once('dialog', (dialog) => void dialog.accept())
  await page.reload()
  await page.getByText('지난번에 저장하지 않은 편집 내용을 되살렸습니다.').waitFor()
  await page.locator('[data-overlay-id]').first().waitFor({ timeout: 10_000 }).catch(() => {})
  expect((await page.locator('[data-overlay-id]').count()) === 1, '요소가 복구되지 않음')
})

await test('암호 문서: 틀린 비밀번호 → 맞는 비밀번호', async () => {
  await page.goto(`${base}/editor/`)
  await page.setInputFiles('input[type=file]', fixture('encrypted-open.pdf'))
  const field = page.locator('dialog[open] input[type=password]')
  await field.fill('wrong-password')
  await page.keyboard.press('Enter')
  await page.getByText('비밀번호가 맞지 않습니다', { exact: false }).waitFor()
  await field.fill(PASSWORD)
  await page.keyboard.press('Enter')
  // 편집이 일부 제한된 문서라 열기 비밀번호만으로는 고칠 수 없고 권한 비밀번호를 다시 묻습니다.
  await page.getByText('편집이 제한된 PDF입니다', { exact: false }).waitFor()
  await field.fill(OWNER)
  await page.keyboard.press('Enter')
  await page.waitForURL(/doc=/)
})

await test('파일 변환: Word → HWPX·HWP·PDF', async () => {
  const names = []
  for (const target of ['hwpx', 'hwp', 'pdf']) {
    await page.goto(`${base}/app/convert/`)
    await page.setInputFiles('input[type=file]', fixture('plan.docx'))
    await page.getByLabel('plan.docx의 변환 형식').selectOption(target)
    const before = (await stored(page)).length
    await page.getByRole('button', { name: '변환', exact: true }).click()
    const saved = await waitNew(page, before)
    names.push(saved.name)
    expect(saved.name.endsWith(`.${target}`), saved.name)
    await page.getByText(/다시 열어 확인/).waitFor()
  }
  await page.screenshot({ path: `${out}/convert.png`, fullPage: true })
  return names.join(', ')
})

await test('한글 문서: 표 칸을 눌러 고치고 HWPX로 저장', async () => {
  const doc = (await stored(page)).find((item) => item.name.endsWith('.hwpx'))
  await page.goto(`${base}/app/hwp/?doc=${doc.id}`)
  const canvas = page.locator('canvas[data-hwp-page="0"]')
  await canvas.waitFor({ timeout: 60_000 })
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${out}/hwp-open.png` })
  const box = await canvas.boundingBox()
  let cell = false
  for (let y = 0.1; y < 0.6 && !cell; y += 0.02) {
    await canvas.click({ position: { x: box.width * 0.3, y: box.height * y } })
    cell = (await page.getByRole('textbox', { name: '표 칸 내용' }).count()) > 0
    if (!cell) await page.keyboard.press('Escape')
  }
  expect(cell, '표 칸을 찾지 못함')
  await page.getByRole('textbox', { name: '표 칸 내용' }).fill('칸 수정 확인')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/hwp-edited.png` })
  const before = (await stored(page)).length
  await page.getByRole('button', { name: 'HWPX로 저장' }).click()
  const saved = await waitNew(page, before)
  const { unzipSync, strFromU8 } = await import('fflate')
  const files = unzipSync(new Uint8Array(await bytesOf(page, saved.id)))
  expect(strFromU8(files['Contents/section0.xml']).includes('칸 수정 확인'), '저장본에 고친 글자가 없음')
  return saved.name
})

await test('한글 문서: 실행 취소와 PDF 내보내기', async () => {
  await page.getByRole('button', { name: '실행 취소' }).click()
  const before = (await stored(page)).length
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  const saved = await waitNew(page, before)
  const text = await textOf(await bytesOf(page, saved.id))
  expect(!text.replace(/\s/g, '').includes('칸수정확인'), '취소한 내용이 남음')
  return `${saved.name} ${saved.pageCount}쪽`
})

await test('한글 문서: 확인란 체크, 도장 넣기, 저장 후 다시 열기', async () => {
  await page.goto(`${base}/app/hwp/`)
  await page.setInputFiles('input[type=file]', fixture('consent.hwpx'))
  const canvas = page.locator('canvas[data-hwp-page="0"]')
  await canvas.waitFor({ timeout: 60_000 })
  await page.waitForTimeout(1200)
  const box = await canvas.boundingBox()
  const popup = page.getByRole('group', { name: '확인란' })
  for (let y = 0.08; y < 0.7 && !(await popup.count()); y += 0.02) {
    await canvas.click({ position: { x: box.width * 0.25, y: box.height * y } })
    if (!(await popup.count())) await page.keyboard.press('Escape')
  }
  await popup.getByRole('button', { name: /동의함/ }).first().click()
  await page.keyboard.press('Escape')
  await page.setInputFiles('input[data-stamp]', 'public/icons/icon-192.png')
  await page.getByRole('complementary', { name: '문서 도구' }).getByText('문서에서 놓을 자리를 누르세요.').waitFor()
  await canvas.click({ position: { x: box.width * 0.7, y: box.height * 0.6 } })
  await page.getByRole('complementary', { name: '문서 도구' }).getByText('문서에서 놓을 자리를 누르세요.').waitFor({ state: 'detached' })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/hwp-stamp.png` })
  const before = (await stored(page)).length
  await page.getByRole('button', { name: 'HWPX로 저장' }).click()
  const saved = await waitNew(page, before)
  const { unzipSync, strFromU8 } = await import('fflate')
  const [first, next] = [unzipSync(new Uint8Array(readFileSync(fixture('consent.hwpx')))), unzipSync(new Uint8Array(await bytesOf(page, saved.id)))]
  const xml = strFromU8(next['Contents/section0.xml'])
  expect(xml.includes('☑') && xml.includes('IN_FRONT_OF_TEXT'), '체크나 도장이 저장되지 않음')
  expect(Buffer.compare(Buffer.from(first['Contents/header.xml']), Buffer.from(next['Contents/header.xml'])) === 0, '글자·문단 모양 정보가 바뀜')
  return saved.name
})

await test('한글 문서: 표 줄 추가와 새 표 넣기, HWPX·HWP로 저장', async () => {
  const canvas = page.locator('canvas[data-hwp-page="0"]')
  const box = await canvas.boundingBox()
  const shut = async () => { const input = page.getByLabel(/표 칸 내용|문단 내용/); if (await input.count()) await input.press('Escape') }
  const summary = page.getByText('표 줄·칸 바꾸기')
  for (let y = 0.1; y < 0.6 && !(await summary.count()); y += 0.02) { await shut(); await canvas.click({ position: { x: box.width * 0.6, y: box.height * y } }) }
  await summary.click()
  await page.getByRole('button', { name: '아래에 줄 추가' }).click()
  const paragraph = page.getByText('이 문단 뒤에 표 넣기')
  for (let y = 0.08; y < 0.7 && !(await paragraph.count()); y += 0.02) { await shut(); await canvas.click({ position: { x: box.width * 0.3, y: box.height * y } }) }
  await paragraph.click()
  await page.getByLabel('줄 수').fill('2')
  await page.getByRole('button', { name: '표 넣기', exact: true }).click()
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${out}/hwp-table.png` })
  const { unzipSync, strFromU8 } = await import('fflate')
  const before = (await stored(page)).length
  await page.getByRole('button', { name: 'HWP', exact: true }).click()
  const hwp = await waitNew(page, before)
  expect((await bytesOf(page, hwp.id)).subarray(0, 4).toString('hex') === 'd0cf11e0', 'HWP 형식')
  await page.getByRole('button', { name: 'HWPX로 저장' }).click()
  await page.waitForFunction(() => !document.body.innerText.includes('저장하고 다시 열어'))
  await page.waitForTimeout(500)
  const latest = (await stored(page)).find((item) => item.name.endsWith('.hwpx'))
  const xml = strFromU8(unzipSync(new Uint8Array(await bytesOf(page, latest.id)))['Contents/section0.xml'])
  expect((xml.match(/<hp:tbl /g) ?? []).length === 2 && /rowCnt="4"/.test(xml) && /rowCnt="2" colCnt="3"/.test(xml), '저장된 표')
})

await test('한글 문서: 없는 글꼴 안내와 내 글꼴 불러오기', async () => {
  await page.getByText(/이 기기에 없는 글꼴/).waitFor()
  await page.setInputFiles('input[data-font]', 'public/fonts/NanumMyeongjo-Regular.ttf')
  await page.getByText('글꼴 1개를 불러왔습니다').waitFor()
  await page.setInputFiles('input[data-font]', 'public/icons/icon-192.png')
  await page.getByText('쓸 수 있는 글꼴 파일(TTF, OTF, TTC)이 아닙니다.').waitFor()
})

await test('한글 문서: 저장하지 않고 창을 닫아도 이어서 편집', async () => {
  await page.goto(`${base}/app/hwp/`)
  await page.setInputFiles('input[type=file]', fixture('consent.hwpx'))
  const canvas = page.locator('canvas[data-hwp-page="0"]')
  await canvas.waitFor({ timeout: 60_000 })
  await page.getByLabel('찾을 글자').fill('개인정보')
  await page.getByLabel('바꿀 글자').fill('복구시험')
  await page.getByRole('button', { name: '모두 바꾸기' }).click()
  await page.getByText(/곳을 바꿨습니다/).first().waitFor()
  await page.waitForTimeout(2500)
  // 정상 종료 절차 없이 탭을 닫습니다.
  const context = page.context()
  await page.close({ runBeforeUnload: false })
  page = await context.newPage()
  page.setDefaultTimeout(30_000)
  await page.goto(`${base}/app/hwp/`)
  await page.getByRole('button', { name: '이어서 편집' }).first().click()
  await page.locator('canvas[data-hwp-page="0"]').waitFor({ timeout: 60_000 })
  const before = (await stored(page)).length
  await page.getByRole('button', { name: 'HWPX로 저장' }).click()
  const saved = await waitNew(page, before)
  const { unzipSync, strFromU8 } = await import('fflate')
  expect(strFromU8(unzipSync(new Uint8Array(await bytesOf(page, saved.id)))['Contents/section0.xml']).includes('복구시험'), '복구한 내용이 없음')
  await page.getByText('내 문서에 저장했습니다').first().waitFor()
  await page.goto(`${base}/app/hwp/`)
  await page.waitForTimeout(800)
  expect((await page.getByRole('button', { name: '이어서 편집' }).count()) === 0, '저장한 뒤에도 초안이 남음')
})

const cellAt = (name) => page.locator(`[data-cell="${name}"]`)
const gridInput = () => page.locator('[data-grid] textarea')
const clickCell = async (name) => {
  const box = await cellAt(name).boundingBox()
  await page.mouse.click(box.x + Math.min(20, box.width / 2), box.y + box.height / 2)
}
await test('Excel: 셀 고치기 → 합계 다시 계산 → XLSX 저장 후 재열기', async () => {
  await page.goto(`${base}/app/sheet/`)
  await page.setInputFiles('input[type=file]', fixture('settlement-calc.xlsx'))
  await cellAt('F12').waitFor()
  expect((await cellAt('F12').innerText()).includes('1,265,800'), '처음 합계')
  await clickCell('D4')
  await page.keyboard.type('10')
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.querySelector('[data-cell="F12"]').textContent.includes('1,349,800'))
  await clickCell('C5')
  await gridInput().evaluate((node) => node.focus())
  await page.keyboard.insertText('한글 조합 입력')
  await page.keyboard.press('Tab')
  await page.screenshot({ path: `${out}/sheet.png` })
  const before = (await stored(page)).length
  await page.getByRole('button', { name: 'XLSX로 저장' }).click()
  const saved = await waitNew(page, before)
  const { unzipSync, strFromU8 } = await import('fflate')
  const files = unzipSync(new Uint8Array(await bytesOf(page, saved.id)))
  expect(strFromU8(files['xl/worksheets/sheet1.xml']).includes('>1349800<') && strFromU8(files['xl/sharedStrings.xml']).includes('한글 조합 입력'), '저장된 값')
  expect(Object.keys(files).some((name) => name.startsWith('xl/charts/')), '차트가 사라짐')
  await page.goto(`${base}/app/sheet/?doc=${saved.id}`)
  await cellAt('F12').waitFor()
  expect((await cellAt('F12').innerText()).includes('1,349,800') && (await cellAt('C5').innerText()) === '한글 조합 입력', '다시 열었을 때 값')
  return saved.name
})

await test('Excel: Enter를 누르지 않고 저장·서식·시트 전환을 눌러도 입력이 남음', async () => {
  const type = async (cell, text) => { await clickCell(cell); await page.keyboard.type(text) }
  await type('C6', 'before-save')
  const before = await stored(page)
  await page.getByRole('button', { name: 'XLSX로 저장' }).click()
  const saved = await waitNew(page, before.length)
  const { unzipSync, strFromU8 } = await import('fflate')
  expect(strFromU8(unzipSync(new Uint8Array(await bytesOf(page, saved.id)))['xl/sharedStrings.xml']).includes('before-save'), '입력 중이던 값이 저장되지 않음')
  await type('C7', 'before-tab')
  await page.getByRole('tab', { name: '요약' }).click()
  await page.getByRole('tab', { name: '정산서' }).click()
  expect((await cellAt('C7').innerText()) === 'before-tab' && (await cellAt('C6').innerText()) === 'before-save', '시트를 옮기니 입력이 사라짐')
  await type('C8', 'before-bold')
  await page.getByRole('button', { name: '굵게' }).click()
  expect((await cellAt('C8').innerText()) === 'before-bold' && (await cellAt('C8').evaluate((node) => getComputedStyle(node).fontWeight)) === '700', '서식 단추')
})

await test('Excel: 정렬·필터·중복 제거·자료 합치기 화면', async () => {
  await page.getByRole('tab', { name: '명단' }).click()
  await clickCell('B3')
  await page.getByRole('button', { name: '자료 정리' }).click()
  let dialog = page.locator('dialog[open]')
  await dialog.getByRole('button', { name: '중복 제거' }).click()
  await dialog.getByRole('button', { name: '적용' }).click()
  await page.getByText('중복된 1줄을 지웠습니다').waitFor()
  await page.getByRole('button', { name: '자료 정리' }).click()
  await page.locator('dialog[open]').getByRole('button', { name: '적용' }).click()
  await page.waitForFunction(() => document.querySelector('[data-cell="A2"]').textContent === '0007')
  await page.getByRole('button', { name: '자료 정리' }).click()
  dialog = page.locator('dialog[open]')
  await dialog.getByRole('button', { name: '자료 합치기' }).click()
  await dialog.locator('input[data-combine]').setInputFiles(fixture('contacts.xlsx'))
  await dialog.getByRole('button', { name: '같은 값 찾아 옆에 붙이기' }).click()
  await page.screenshot({ path: `${out}/sheet-combine.png` })
  await dialog.getByRole('button', { name: '적용' }).click()
  await page.waitForFunction(() => document.querySelector('[data-cell="D2"]')?.textContent === '010-1234-5678')
  await page.getByRole('button', { name: '실행 취소' }).click()
  await page.waitForFunction(() => !document.querySelector('[data-cell="D2"]')?.textContent)
})

await test('Excel: PDF·CSV 내보내기와 시트 이름 바꾸기', async () => {
  await page.getByRole('tab', { name: '정산서' }).click()
  await cellAt('F12').waitFor()
  let before = (await stored(page)).length
  await page.getByRole('button', { name: 'PDF', exact: true }).click()
  const pdf = await waitNew(page, before)
  expect((await textOf(await bytesOf(page, pdf.id))).includes('1,349,800') && pdf.pageCount === 2, `PDF ${pdf.pageCount}쪽`)
  before += 1
  await page.getByRole('button', { name: 'CSV', exact: true }).click()
  const csv = await waitNew(page, before)
  expect((await bytesOf(page, csv.id)).toString('utf8').includes('한글 조합 입력'), 'CSV 내용')
  await page.getByRole('button', { name: '시트 이름·삭제' }).click()
  await page.getByRole('textbox', { name: '시트 이름' }).fill('2026 정산')
  await page.locator('dialog[open]').getByRole('button', { name: '저장' }).click()
  await page.getByRole('tab', { name: '요약' }).click()
  await clickCell('B2')
  expect((await page.getByLabel('셀 내용').inputValue()) === "='2026 정산'!F12", '수식이 따라 바뀌지 않음')
  page.once('dialog', (item) => void item.accept())
  await page.getByRole('button', { name: '문서 닫기' }).click()
})

await test('내 문서: 폴더·즐겨찾기·이름·사본·버전·휴지통', async () => {
  await page.goto(`${base}/app/documents/`)
  await page.getByRole('button', { name: '새 폴더' }).click()
  await page.getByLabel('폴더 이름').fill('제출 서류')
  await page.keyboard.press('Enter')
  await page.getByText('이 폴더에 문서가 없습니다').waitFor()
  await page.setInputFiles('input[type=file]', [fixture('budget.xlsx'), fixture('form.pdf')])
  await page.getByText('문서 2개를 추가했습니다').waitFor()
  await page.getByRole('button', { name: 'budget.xlsx 이름 바꾸기' }).click()
  await page.getByLabel('문서 이름', { exact: true }).fill('예산표')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: '예산표.xlsx 즐겨찾기' }).click()
  await page.getByRole('button', { name: '예산표.xlsx 미리보기' }).click()
  await page.locator('dialog[open] pre').waitFor()
  await page.screenshot({ path: `${out}/documents-preview.png` })
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '예산표.xlsx 사본 만들기' }).click()
  await page.getByRole('button', { name: '예산표 사본.xlsx 휴지통으로 옮기기' }).click()
  await page.getByRole('button', { name: /^휴지통 ?1$/ }).click()
  await page.screenshot({ path: `${out}/documents-trash.png` })
  await page.getByRole('button', { name: '복원' }).click()
  await page.getByText('휴지통이 비어 있습니다').waitFor()
  await page.getByRole('button', { name: /^전체 문서/ }).click()
  const edited = (await stored(page)).find((item) => /^application.*편집/.test(item.name) && item.updatedAt !== item.createdAt)
  await page.getByRole('button', { name: `${edited.name} 버전 기록`, exact: true }).nth((await stored(page)).filter((item) => item.name === edited.name && !item.trashedAt).findIndex((item) => item.id === edited.id)).click()
  await page.locator('dialog[open]').getByRole('button', { name: '되돌리기' }).first().click()
  await page.getByText('이전 버전으로 되돌렸습니다').waitFor()
  const restored = (await textOf(await bytesOf(page, edited.id))).replace(/\s/g, '')
  expect(restored.includes('화면시험확인문구') && !restored.includes('두번째저장문구'), '이전 버전 내용이 아님')
  await page.screenshot({ path: `${out}/documents.png`, fullPage: true })
  const list = await stored(page)
  expect(list.filter((item) => item.folderId).length === 3 && list.some((item) => item.favorite && item.name === '예산표.xlsx'), '폴더·즐겨찾기가 저장되지 않음')
  return '버전 되돌리기 확인'
})

await test('일괄 처리: PDF 2개에 워터마크', async () => {
  await page.goto(`${base}/app/batch/`)
  await page.getByText('쪽 번호·워터마크', { exact: true }).click()
  await page.getByLabel('워터마크', { exact: true }).fill('제출용 사본')
  await page.setInputFiles('input[type=file]', [fixture('application.pdf'), fixture('card-statement.pdf')])
  const before = (await stored(page)).length
  await page.screenshot({ path: `${out}/batch.png` })
  await page.getByRole('button', { name: '시작' }).click()
  for (let i = 0; i < 60 && (await stored(page)).length < before + 2; i += 1) await page.waitForTimeout(500)
  expect((await stored(page)).length === before + 2, '결과가 2개가 아님')
})

await test('백업 → 전체 삭제 → 복원', async () => {
  const before = await stored(page)
  await page.goto(`${base}/app/settings/`)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /백업/ }).first().click()])
  const path = `${out}/backup.zip`
  await download.saveAs(path)
  const other = await open()
  const heard = new Set()
  other.on('dialog', (dialog) => { heard.add(`물음: ${dialog.message().slice(0, 30)}`); void dialog.accept() })
  other.on('pageerror', (error) => heard.add(`오류: ${error.message.slice(0, 120)}`))
  await other.goto(`${base}/app/settings/`)
  await other.waitForTimeout(1500)
  await other.setInputFiles('input[type=file]', path)
  const confirm = other.locator('dialog[open]').getByRole('button').last()
  // 느린 기기에서는 백업 파일을 읽는 데 시간이 걸립니다. 끝날 때까지 기다리되 1분을 넘기면 실패입니다.
  await confirm.click({ timeout: 2000 }).catch(() => {})
  let after = []
  for (let count = 0; count < 60 && after.length < before.length; count += 1) { await other.waitForTimeout(1000); after = await stored(other); const line = (await other.locator('body').innerText()).split('\n').filter((text) => /복원(했|하지)|손상|온전히|실패|error/i.test(text)).join(' ').slice(0, 200); if (line) heard.add(`${count}초 ${line}`) }
  const shown = `백업 ${readFileSync(path).length}바이트 ${[...heard].join(' | ')}`.slice(0, 380)
  await other.context().close()
  expect(after.length === before.length, `${before.length} → ${after.length} ${shown}`)
  return `문서 ${after.length}개`
})

// PR #4에서 고친 동작이 유지되는지 봅니다.
await test('유지: 서식 PDF는 작고, 번호가 겹치지 않으며, 원고가 새로고침 뒤에도 남음', async () => {
  const fresh = await open()
  const fonts = new Set()
  fresh.on('request', (request) => /\/fonts\/pdf-v1\//.test(request.url()) && fonts.add(request.url().split('/').pop()))
  await fresh.goto(`${base}/app/format/`)
  const draft = fresh.locator('textarea').first()
  await draft.fill('# 합성 보고서\n\n## 1. 배경\n본문입니다.\n\n## 2. 계획\n### 가. 세부\n끝.')
  await fresh.reload()
  await fresh.waitForFunction(() => document.querySelector('textarea')?.value.includes('합성 보고서'), null, { timeout: 5000 })
  await fresh.locator('canvas').first().waitFor()
  await fresh.waitForTimeout(1500)
  await fresh.getByRole('button', { name: /저장/ }).first().click()
  const doc = await waitNew(fresh, 0)
  const bytes = await bytesOf(fresh, doc.id)
  const text = await textOf(bytes)
  expect(!/1\.\s*1\.|I\.\s*1\./.test(text), `번호가 겹침: ${text.slice(0, 80)}`)
  expect(bytes.length < 60_000, `PDF ${bytes.length}바이트`)
  expect(![...fonts].some((name) => name.includes('full')), `큰 글꼴까지 받음 ${[...fonts]}`)
  await fresh.context().close()
  return `${bytes.length}바이트, 받은 글꼴 ${[...fonts].join(', ')}`
})

await test('유지: 지원서 입력이 바로 새로고침해도 남고, 초기화는 먼저 물음', async () => {
  const fresh = await open()
  await fresh.goto(`${base}/app/apply/`)
  const company = fresh.getByLabel('지원 회사')
  await company.fill('합성 기관')
  await fresh.reload()
  expect((await company.inputValue()) === '합성 기관', '입력이 사라짐')
  let asked = 0
  fresh.on('dialog', (dialog) => { asked += 1; void dialog.dismiss() })
  await fresh.getByRole('button', { name: '예시 데이터' }).click()
  expect(asked === 1 && (await company.inputValue()) === '합성 기관', '묻지 않고 바꿈')
  await fresh.context().close()
})

await test('유지: 병합할 때 문제 있는 파일 이름을 알려 줌', async () => {
  const fresh = await open()
  await fresh.goto(`${base}/app/organize/`)
  await fresh.setInputFiles('input[type=file]', [{ name: 'form.pdf', mimeType: 'application/pdf', buffer: readFileSync(fixture('form.pdf')) }, { name: '망가진 파일.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 broken') }])
  await fresh.getByText('망가진 파일.pdf').waitFor()
  await fresh.getByRole('button', { name: /병합/ }).last().click()
  await fresh.getByRole('status').getByText(/^망가진 파일\.pdf — .*손상/).waitFor()
  // 일부러 낸 오류의 콘솔 기록은 뺍니다.
  problems.splice(0, problems.length, ...problems.filter((item) => !/startxref|merge failed/.test(item)))
  await fresh.context().close()
})

await test('유지: 페이지 끝에 둔 텍스트가 잘리지 않음', async () => {
  const fresh = await open()
  await fresh.goto(`${base}/editor/`)
  await fresh.setInputFiles('input[type=file]', fixture('form.pdf'))
  const sheet = fresh.locator('[data-page-id]').first()
  await sheet.locator('canvas').waitFor()
  await fresh.waitForTimeout(800)
  await fresh.getByRole('button', { name: '텍스트', exact: true }).first().click()
  const box = await sheet.boundingBox()
  await fresh.mouse.click(box.x + box.width - 4, box.y + 60)
  await fresh.locator('textarea').last().fill('오른쪽 끝에 둔 글자')
  await fresh.getByRole('button', { name: '저장', exact: true }).first().click()
  const review = fresh.getByRole('button', { name: /그대로 저장|저장/ })
  await fresh.waitForTimeout(2500)
  if ((await stored(fresh)).length < 2 && (await fresh.locator('dialog[open]').count())) await fresh.locator('dialog[open]').getByRole('button', { name: /저장/ }).last().click()
  const doc = await waitNew(fresh, 1)
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const pdf = await getDocument({ data: new Uint8Array(await bytesOf(fresh, doc.id)) }).promise
  const first = await pdf.getPage(1)
  const width = first.getViewport({ scale: 1 }).width
  const item = (await first.getTextContent()).items.find((entry) => entry.str?.includes('끝에'))
  expect(item && item.transform[4] >= 0 && item.transform[4] + item.width <= width + 1, `글자 위치 ${item?.transform[4]}+${item?.width} / ${width}`)
  await fresh.context().close()
})

await test('예전 버전 저장소(버전 1)의 문서가 그대로 보임', async () => {
  const other = await open()
  await other.goto(`${base}/robots.txt`)
  await other.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open('paperly', 1)
    request.onupgradeneeded = () => {
      const db = request.result
      db.createObjectStore('documents', { keyPath: 'id' }).createIndex('by-updated', 'updatedAt')
      db.createObjectStore('signatures', { keyPath: 'id' }).createIndex('by-created', 'createdAt')
      db.createObjectStore('activity', { keyPath: 'id' }).createIndex('by-at', 'at')
      db.createObjectStore('settings', { keyPath: 'key' })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const old = { id: 'old1', name: '예전 문서.pdf', mime: 'application/pdf', size: 4, pageCount: 1, kind: 'pdf', createdAt: 1, updatedAt: 1 }
      const bytes = new TextEncoder().encode('%PDF')
      const write = (value) => {
        const tx = request.result.transaction('documents', 'readwrite')
        tx.objectStore('documents').put({ ...old, ...value })
        tx.oncomplete = () => { request.result.close(); resolve() }
        return tx
      }
      // Blob을 받지 않는 WebKit에서는 예전 버전도 바이트로 저장했습니다.
      const asBytes = () => write({ bytes: bytes.buffer, bytesType: 'application/pdf' })
      try { write({ blob: new Blob([bytes], { type: 'application/pdf' }) }).onabort = asBytes } catch { asBytes() }
    }
  }))
  await other.goto(`${base}/app/documents/`)
  await other.getByText('예전 문서.pdf').first().waitFor()
  await other.context().close()
})

await test('첫 화면: 넓은 화면의 전체 기능 메뉴, 기능 검색과 분류', async () => {
  await page.goto(`${base}/`)
  await page.waitForTimeout(600)
  const button = page.getByRole('button', { name: '모든 기능' })
  await button.click()
  expect((await page.locator('#tools-menu a').count()) >= 20, '메뉴 항목이 모자람')
  await page.keyboard.press('Escape')
  expect((await page.locator('#tools-menu').count()) === 0 && (await button.evaluate((node) => node === document.activeElement)), 'Esc로 닫히고 초점이 돌아와야 함')
  await page.keyboard.press('/')
  const search = page.getByRole('searchbox', { name: '기능 검색' })
  expect(await search.evaluate((node) => node === document.activeElement), '/ 키로 검색 칸에 가지 않음')
  const results = page.locator('[data-tool-results] a')
  for (const [word, href] of [['병합', '/app/organize/?mode=merge'], ['엑셀 pdf', '/app/convert/'], ['주민번호', '/editor/?tool=redact'], ['OCR', '/app/batch/?job=ocr'], ['이력서', '/app/apply/']]) {
    await search.fill(word)
    const found = await results.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')))
    expect(found.some((item) => item.startsWith(href)), `${word}: ${found.join(' ') || '없음'}`)
  }
  await search.fill('동영상 편집')
  await page.getByText('‘동영상 편집’에 맞는 기능이 없습니다').waitFor()
  await page.getByRole('button', { name: '검색어 지우기' }).click()
  await page.getByRole('button', { name: /^페이지 정리/ }).click()
  expect((await results.count()) === 6, `분류 ${await results.count()}개`)
})

await test('첫 화면과 메뉴의 모든 링크가 실제 화면으로 이어짐 (한국어·영어)', async () => {
  let count = 0
  for (const start of ['/', '/en/']) {
    await page.goto(base + start)
    await page.waitForTimeout(400)
    await page.getByRole('button', { name: start === '/' ? '모든 기능' : 'All tools' }).click()
    const links = [...new Set(await page.locator('a[href]').evaluateAll((nodes) => nodes.map((node) => node.href)))].filter((href) => href.startsWith(base) && !href.includes('#'))
    for (const href of links) {
      const response = await page.request.get(href)
      expect(response.status() === 200 && !(await response.text()).includes('페이지를 찾을 수 없습니다'), `${href} ${response.status()}`)
      count += 1
    }
    const anchors = await page.locator('a[href^="#"]').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('href')).filter((href) => !document.querySelector(href)))
    expect(anchors.length === 0, `없는 자리로 가는 링크 ${anchors.join()}`)
  }
  await page.evaluate(() => sessionStorage.clear())
  return `${count}개`
})

await test('기능 링크: 고른 기능이 열린 상태로 시작', async () => {
  for (const [path, name] of [['/app/organize/?mode=split', '분할'], ['/app/organize/?mode=rotate', '회전'], ['/app/convert/?mode=images-to-pdf', '이미지 → PDF'], ['/app/convert/?mode=pdf-to-images', 'PDF → 이미지'], ['/app/batch/?job=ocr', '문자 인식(OCR)'], ['/app/batch/?job=decor', '쪽 번호·워터마크']]) {
    await page.goto(base + path)
    const option = page.getByRole('radio', { name }).or(page.getByRole('button', { name, exact: true })).or(page.getByRole('tab', { name })).first()
    await option.waitFor()
    const on = await option.evaluate((node) => [node.getAttribute('aria-checked'), node.getAttribute('aria-pressed'), node.getAttribute('aria-selected'), String(node.checked)].includes('true'))
    expect(on, `${path}: ${name}이 골라지지 않음`)
  }
  await page.goto(`${base}/app/convert/?to=docx`)
  await page.waitForTimeout(500)
  await page.setInputFiles('input[type=file]', fixture('application.pdf'))
  const select = page.getByRole('combobox', { name: 'application.pdf의 변환 형식' })
  expect((await select.inputValue()) === 'docx', `변환 형식 ${await select.inputValue()}`)
  await page.goto(`${base}/editor/?tool=redact`)
  await page.getByRole('heading', { name: '개인정보 가리기' }).waitFor()
  await page.setInputFiles('input[type=file]', fixture('application.pdf'))
  await page.waitForURL(/doc=.*tool=redact/)
  await page.locator('[data-page-id]').first().waitFor()
  await page.waitForTimeout(800)
  expect((await tool('개인정보 가림').getAttribute('aria-pressed')) === 'true', '가림 도구가 골라지지 않음')
})

await test('첫 화면에 파일 놓기: PDF·한글·Excel이 맞는 편집기로 열림', async () => {
  for (const [name, where, ready] of [['application.pdf', /editor\/\?doc=/, '[data-page-id] canvas'], ['form-application.hwpx', /app\/hwp\/\?doc=/, 'canvas[data-hwp-page="0"]'], ['settlement-calc.xlsx', /app\/sheet\/\?doc=/, '[data-cell="A4"]']]) {
    await page.goto(`${base}/`)
    await page.waitForTimeout(600)
    const data = readFileSync(fixture(name)).toString('base64')
    // 상자 밖(머리글)에 놓아도 받아야 합니다.
    await page.evaluate(([bytes, file]) => {
      const transfer = new DataTransfer()
      transfer.items.add(new File([Uint8Array.from(atob(bytes), (letter) => letter.charCodeAt(0))], file))
      const target = document.querySelector('h1')
      for (const type of ['dragover', 'drop']) target.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer }))
    }, [data, name])
    await page.waitForURL(where)
    await page.locator(ready).first().waitFor({ timeout: 60_000 })
  }
  await page.goto(`${base}/`)
  await page.waitForTimeout(600)
  await page.setInputFiles('[data-hero-drop] input', { name: 'photo.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') })
  await page.getByText('지원하지 않는 형식입니다').first().waitFor()
})

await test('편집기: 양옆 패널 접기를 기억하고, 고르면 속성이 다시 보임', async () => {
  await openInEditor(page, 'application.pdf')
  const properties = page.getByRole('complementary', { name: '속성' })
  const pages = page.getByRole('complementary', { name: '페이지 목록' })
  await page.getByRole('button', { name: '페이지 목록 접기' }).click()
  await page.getByRole('button', { name: '속성 패널 접기' }).click()
  expect(!(await properties.isVisible()) && !(await pages.isVisible()), '접히지 않음')
  await page.reload()
  await page.locator('[data-page-id] canvas').first().waitFor()
  await page.getByRole('button', { name: '속성 패널 펴기' }).waitFor()
  expect(!(await properties.isVisible()) && !(await pages.isVisible()), '접은 상태를 기억하지 못함')
  await tool('텍스트').click()
  const box = await page.locator('[data-page-id]').first().boundingBox()
  await page.mouse.click(box.x + 300, box.y + 260)
  await properties.locator('textarea').waitFor()
  await properties.locator('textarea').fill('패널 시험')
  const { bytes } = await save()
  expect((await textOf(bytes)).includes('패널 시험'), '저장한 글자가 없음')
  await page.getByRole('button', { name: '페이지 목록 펴기' }).click()
  await page.getByRole('button', { name: '속성 패널 펴기' }).click()
})

await test('한글·Excel: 문서를 열면 편집기가 창을 끝까지 채움', async () => {
  for (const [path, name, ready] of [['/app/hwp/', 'form-application.hwpx', 'canvas[data-hwp-page="0"]'], ['/app/sheet/', 'settlement-calc.xlsx', '[data-cell="A4"]']]) {
    for (const [width, height] of [[1024, 768], [1440, 900], [1920, 1080]]) {
      await page.setViewportSize({ width, height })
      await page.goto(base + path)
      await page.waitForTimeout(400)
      await page.setInputFiles('input[type=file]', fixture(name))
      await page.locator(ready).first().waitFor({ timeout: 60_000 })
      const box = await page.locator('.workbench').boundingBox()
      const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
      expect(over <= 2 && height - box.y - box.height < 32, `${path} ${width}: 아래 ${Math.round(height - box.y - box.height)}px, 넘침 ${over}px`)
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 })
})

await test('휴대전화 화면(390×844): 가로 넘침 없음, 편집기 열기·저장', async () => {
  const desktop = page
  page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, ...(engine === 'firefox' ? {} : { isMobile: true }), deviceScaleFactor: 2 })
  for (const path of ['/', '/app/', '/app/documents/', '/app/convert/', '/app/hwp/', '/app/sheet/', '/app/batch/', '/app/settings/', '/en/']) {
    await page.goto(base + path)
    await page.waitForTimeout(400)
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(over <= 1, `${path} 가로 넘침 ${over}px`)
  }
  await page.evaluate(() => localStorage.setItem('paperly.locale', 'ko'))
  await page.goto(`${base}/app/documents/`)
  await page.setInputFiles('input[type=file]', [fixture('form.pdf'), fixture('plan.docx')])
  await page.getByText('문서 2개를 추가했습니다').waitFor()
  await page.screenshot({ path: `${out}/mobile-documents.png` })
  await openInEditor(page, 'form.pdf')
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `${out}/mobile-editor.png` })
  await page.getByRole('button', { name: '더보기' }).click()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${out}/mobile-more.png` })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  const { bytes } = await save()
  const pages = (await PDFDocument.load(bytes)).getPageCount()
  await page.context().close()
  page = desktop
  expect(pages === 2, `쪽수 ${pages}`)
})

if (engine === 'chromium') await test('카카오톡 안: 자동 전환은 한 번, 막히면 직접 여는 단추', async () => {
  for (const [name, agent, scheme] of [
    ['iPhone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK/25.9.0 (INAPP)', 'kakaotalk://web/openExternal?url='],
    ['Android', 'Mozilla/5.0 (Linux; Android 15; SM-S931N; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/138.0.0.0 Mobile Safari/537.36;KAKAOTALK 2510900', 'intent://'],
  ]) {
    const inApp = await open({ viewport: { width: 390, height: 780 }, userAgent: agent, hasTouch: true, isMobile: true })
    const jumps = []
    const cdp = await inApp.context().newCDPSession(inApp)
    await cdp.send('Page.enable')
    cdp.on('Page.frameRequestedNavigation', (event) => { if (!event.url.startsWith('http')) jumps.push(event.url) })
    await inApp.goto(`${base}/app/?from=kakao`)
    const button = inApp.getByRole('button', { name: '외부 브라우저로 열기' })
    await button.waitFor()
    expect(jumps.length === 1 && jumps[0] === `kakaotalk://web/openExternal?url=${encodeURIComponent(`${base}/app/?from=kakao`)}`, `${name} 자동 전환 ${jumps}`)
    await inApp.reload()
    await button.waitFor()
    await inApp.goto(`${base}/app/documents/`)
    await button.waitFor()
    expect(jumps.length === 1, `${name}: 새로고침하거나 옮겨도 다시 전환하면 안 됨 (${jumps.length}번)`)
    await inApp.screenshot({ path: `${out}/kakao-${name}.png` })
    await button.click()
    for (let count = 0; count < 30 && jumps.length < 2; count += 1) await inApp.waitForTimeout(100)
    // 정식 Chrome은 앞선 전환의 확인 창이 떠 있는 동안 다음 요청을 알려 주지 않으므로, 그때는 이 확인을 건너뜁니다.
    if (process.env.CHANNEL !== 'chrome') expect(jumps.length === 2 && jumps[1].startsWith(scheme), `${name} 단추 ${jumps[1]}`)
    const close = inApp.getByRole('button', { name: '안내 닫고 계속 보기' })
    // 정식 Chrome은 위에서 띄운 확인 창이 마우스를 막으므로 단추에 직접 신호를 보냅니다.
    await (process.env.CHANNEL === 'chrome' ? close.dispatchEvent('click') : close.click())
    for (let count = 0; count < 50 && (await button.count()); count += 1) await inApp.waitForTimeout(100)
    expect((await button.count()) === 0, '안내가 닫히지 않음')
    // 이 기기에 저장한 문서 주소는 자동으로 넘기지 않습니다.
    const direct = await open({ viewport: { width: 390, height: 780 }, userAgent: agent })
    const other = await direct.context().newCDPSession(direct)
    await other.send('Page.enable')
    let moved = 0
    other.on('Page.frameRequestedNavigation', (event) => { if (!event.url.startsWith('http')) moved += 1 })
    await direct.goto(`${base}/app/hwp/?doc=x`)
    await direct.waitForTimeout(500)
    expect(moved === 0, '저장한 문서 주소를 넘김')
    await inApp.context().close()
    await direct.context().close()
  }
  const normal = await open()
  await normal.goto(`${base}/app/`)
  await normal.waitForTimeout(1200)
  expect((await normal.getByRole('button', { name: '외부 브라우저로 열기' }).count()) === 0, '일반 브라우저에도 안내가 보임')
  await normal.context().close()
})

await test('영어 화면: 한글이 남지 않음', async () => {
  const other = await open({ locale: 'en-US' })
  const left = []
  for (const path of ['/en/', '/app/', '/app/documents/', '/app/convert/', '/app/hwp/', '/app/sheet/', '/app/batch/', '/editor/']) {
    await other.goto(base + path)
    await other.evaluate(() => localStorage.setItem('paperly.locale', 'en'))
    await other.goto(base + path)
    await other.waitForTimeout(500)
    const lines = (await other.locator('body').innerText()).split('\n').filter((line) => /[가-힣]/.test(line) && !/한국어/.test(line))
    if (lines.length) left.push(`${path}: ${lines.slice(0, 3).join(' / ')}`)
  }
  await other.context().close()
  expect(left.length === 0, left.join('\n'))
})

await test('영어 첫 화면: 지원하지 않는 파일을 놓으면 이유를 알려 줌', async () => {
  const other = await open({ locale: 'en-US' })
  await other.goto(`${base}/en/`)
  await other.locator('main input[type=file]').first().setInputFiles({ name: 'a.zip', mimeType: 'application/zip', buffer: Buffer.from('PK') })
  const notice = other.locator('[role=status], [role=alert]').filter({ hasText: /\S/ }).first()
  await notice.waitFor()
  const text = (await notice.innerText()).trim()
  await other.context().close()
  expect(!/[가-힣]/.test(text), text)
  return text.replace(/\s+/g, ' ').slice(0, 80)
})

// 소개 페이지의 '문서를 서버로 보내지 않습니다' 설명을 앞의 모든 시험(열기·편집·저장·변환)에서 오간 요청으로 확인합니다.
await test('개인정보: 모든 작업에서 다른 서버로 간 요청과 내용을 담아 보낸 요청이 없음', async () => {
  const network = requests.filter((item) => /^(https?|wss?):/.test(item.url))
  const blocked = network.filter((item) => item.blocked)
  const bad = network.filter((item) => !item.blocked).filter((item) => new URL(item.url).origin !== new URL(base).origin || !['GET', 'HEAD'].includes(item.method) || item.body)
  expect(network.length > 50, `기록된 요청이 ${network.length}건뿐`)
  expect(bad.length === 0, bad.slice(0, 5).map((item) => `${item.method} ${item.url}`).join('\n'))
  return `${network.length - blocked.length}건 모두 이 사이트의 GET·HEAD${blocked.length ? `, 보안 정책이 막은 외부 요청 ${blocked.length}건(${[...new Set(blocked.map((item) => new URL(item.url).host))].join(', ')})` : ''}`
})

console.log(`\n${results.filter(Boolean).length}/${results.length} 통과`)
await page.screenshot({ path: `${out}/last.png` })
if (problems.length) console.log(`\n실패  콘솔 오류 ${problems.length}건\n${[...new Set(problems.map((item) => item.replace(/127[.]0[.]0[.]1:\d+/g, '')))].slice(0, 20).join('\n')}`)
await browser.close()
site.close()
process.exit(results.every(Boolean) && problems.length === 0 ? 0 : 1)
