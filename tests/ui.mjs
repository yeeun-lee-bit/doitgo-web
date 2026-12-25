// 빌드한 사이트를 실제 브라우저에서 조작해 저장 결과까지 확인합니다. 먼저 pnpm build. 실행: pnpm test:ui
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'
import { PDFDocument } from 'pdf-lib'
import { serve } from './server.mjs'

const out = 'tests/output/ui'
mkdirSync(out, { recursive: true })
const site = await serve(['out'])
const base = `http://127.0.0.1:${site.port}`
const browser = await chromium.launch(process.env.CHANNEL ? { channel: process.env.CHANNEL } : {})
const problems = []
const results = []
async function open(options = {}) {
  const context = await browser.newContext({ locale: 'ko-KR', viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...options })
  const page = await context.newPage()
  page.setDefaultTimeout(30_000)
  page.on('pageerror', (error) => problems.push(`${page.url()} ${error.message}`))
  page.on('console', (message) => message.type() === 'error' && !/invalid password/.test(message.text()) && problems.push(`${page.url()} ${message.text()}`))
  return page
}
async function test(name, run) {
  const started = Date.now()
  try {
    const detail = await run()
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
      const list = await Promise.all(get.result.map(async (item) => ({ ...item, blob: undefined, head: Array.from(new Uint8Array(await item.blob.slice(0, 8).arrayBuffer())) })))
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
      reader.readAsDataURL(get.result.blob)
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
  other.on('dialog', (dialog) => void dialog.accept())
  await other.goto(`${base}/app/settings/`)
  await other.setInputFiles('input[type=file]', path)
  const confirm = other.locator('dialog[open]').getByRole('button').last()
  await confirm.click({ timeout: 4000 }).catch(() => {})
  await other.waitForTimeout(2500)
  const after = await stored(other)
  await other.context().close()
  expect(after.length === before.length, `${before.length} → ${after.length}`)
  return `문서 ${after.length}개`
})

await test('예전 버전 저장소(버전 1)의 문서가 그대로 보임', async () => {
  const other = await open()
  await other.goto(`${base}/pdf.worker.min.mjs`)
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
      const tx = request.result.transaction('documents', 'readwrite')
      tx.objectStore('documents').put({ id: 'old1', name: '예전 문서.pdf', mime: 'application/pdf', size: 4, pageCount: 1, kind: 'pdf', blob: new Blob(['%PDF'], { type: 'application/pdf' }), createdAt: 1, updatedAt: 1 })
      tx.oncomplete = () => { request.result.close(); resolve() }
    }
  }))
  await other.goto(`${base}/app/documents/`)
  await other.getByText('예전 문서.pdf').first().waitFor()
  await other.context().close()
})

await test('휴대전화 화면(390×844): 가로 넘침 없음, 편집기 열기·저장', async () => {
  const desktop = page
  page = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })
  for (const path of ['/', '/app/', '/app/documents/', '/app/convert/', '/app/hwp/', '/app/batch/', '/app/settings/', '/en/']) {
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

await test('영어 화면: 한글이 남지 않음', async () => {
  const other = await open({ locale: 'en-US' })
  const left = []
  for (const path of ['/en/', '/app/', '/app/documents/', '/app/convert/', '/app/hwp/', '/app/batch/', '/editor/']) {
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

console.log(`\n${results.filter(Boolean).length}/${results.length} 통과`)
await page.screenshot({ path: `${out}/last.png` })
if (problems.length) console.log(`\n콘솔 오류 ${problems.length}건\n${[...new Set(problems)].slice(0, 20).join('\n')}`)
await browser.close()
site.close()
process.exit(results.every(Boolean) && problems.length === 0 ? 0 : 1)
