// 이전 배포 → 새 배포 → 이전 배포로 되돌리기를 같은 브라우저 저장소에서 실제로 확인합니다.
// 실행: node tests/migrate.mjs <이전 빌드 폴더(out)>
import * as playwright from 'playwright'
import { mkdirSync } from 'node:fs'
import { serve } from './server.mjs'
const [old] = process.argv.slice(2)
mkdirSync('tests/output/ui', { recursive: true })
const roots = [old]
const site = await serve(roots)
const use = (path) => { roots[0] = path }
const base = `http://127.0.0.1:${site.port}`
const browser = await playwright[process.env.BROWSER ?? 'chromium'].launch()
const context = await browser.newContext({ locale: 'ko-KR', serviceWorkers: 'block', viewport: { width: 1280, height: 900 } })
let page = await context.newPage()
page.setDefaultTimeout(30_000)
let failed = 0
const check = (name, value, detail = '') => { if (!value) failed += 1; console.log(`${value ? '통과' : '실패'}  ${name}  ${detail}`) }
const read = (name, store) => page.evaluate(([name, store]) => new Promise((resolve, reject) => { const r = indexedDB.open(name); r.onerror = () => reject(r.error); r.onsuccess = () => { const db = r.result; if (![...db.objectStoreNames].includes(store)) { db.close(); return resolve({ version: db.version, items: null }) } const g = db.transaction(store).objectStore(store).getAll(); g.onsuccess = async () => { const items = await Promise.all(g.result.map(async (i) => ({ ...i, blob: undefined, hash: i.blob ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', await i.blob.arrayBuffer()))].slice(0, 8).join() : null, documents: i.documents?.length }))); const version = db.version; db.close(); resolve({ version, items }) } } }), [name, store])
const fresh = async (path) => { await page.close(); page = await context.newPage(); page.setDefaultTimeout(30_000); await page.goto(base + path) }

// 1. 이전 배포에서 문서를 만듭니다.
await page.goto(`${base}/editor/`)
await page.setInputFiles('input[type=file]', 'tests/fixtures/application.pdf')
await page.waitForURL(/doc=/)
await fresh('/editor/')
await page.setInputFiles('input[type=file]', 'tests/fixtures/office-export.pdf')
await page.waitForURL(/doc=/)
await page.waitForTimeout(500)
const before = await read('paperly', 'documents')
check('이전 배포: 문서 2개 저장', before.items.length === 2, `저장소 버전 ${before.version}`)

// 2. 새 배포로 바꿉니다.
use('out')
await fresh('/app/documents/')
await page.getByText('application.pdf').first().waitFor()
await page.waitForTimeout(1000)
const after = await read('paperly', 'documents')
const same = (list) => before.items.every((item) => list.find((other) => other.id === item.id)?.hash === item.hash)
check('새 배포: 문서 내용이 바이트까지 같음', same(after.items) && after.version === before.version, `저장소 버전 ${after.version}`)
const snapshot = await read('doitgo-extra', 'snapshots')
check('새 배포: 처음 열 때 자동 백업', snapshot.items?.length === 1 && snapshot.items[0].documents === 2)
await page.getByRole('button', { name: '새 폴더' }).click()
await page.getByLabel('폴더 이름').fill('서류')
await page.keyboard.press('Enter')
await page.waitForTimeout(500)
await page.setInputFiles('input[type=file]', ['tests/fixtures/plan.docx', 'tests/fixtures/form.pdf'])
await page.getByText('문서 2개를 추가했습니다').waitFor()
await page.getByRole('button', { name: /^전체 문서/ }).click()
await page.getByRole('button', { name: 'application.pdf 휴지통으로 옮기기' }).click()
await page.waitForTimeout(500)

// 3. 업데이트 전 상태로 되돌리기
await fresh('/app/settings/')
page.on('dialog', (dialog) => void dialog.accept())
await page.getByRole('button', { name: '업데이트 전으로 되돌리기' }).click()
await page.getByText(/업데이트 전 상태로 되돌렸습니다/).waitFor()
const restored = await read('paperly', 'documents')
check('자동 백업으로 되돌리기: 휴지통의 문서가 돌아오고 새 문서는 유지', same(restored.items) && restored.items.length === 4 && !restored.items.find((item) => item.name === 'application.pdf').trashedAt)

// 4. 이전 배포로 롤백합니다.
use(old)
await fresh('/app/documents/')
const opened = await page.getByText('application.pdf').first().waitFor({ timeout: 10_000 }).then(() => true, () => false)
check('이전 배포로 롤백해도 문서함이 열림', opened)
const id = before.items.find((item) => item.name === 'application.pdf').id
await fresh(`/editor/?doc=${id}`)
await page.locator('canvas').first().waitFor()
await page.waitForTimeout(1200)
await page.screenshot({ path: 'tests/output/ui/rollback.png' })
check('이전 배포로 롤백한 뒤 문서 편집 화면이 열림', (await page.locator('canvas').count()) > 0)

// 5. 다시 새 배포로
use('out')
await fresh('/app/documents/')
await page.getByText('plan.docx').first().waitFor()
const again = await read('doitgo-extra', 'folders')
check('다시 새 배포: 폴더와 문서가 그대로', again.items?.[0]?.name === '서류' && (await read('paperly', 'documents')).items.length === 4)

// 6. 시험 배포(저장소 버전 2)에서 온 이용자
const trial = await browser.newContext({ locale: 'ko-KR', serviceWorkers: 'block' })
page = await trial.newPage()
page.setDefaultTimeout(30_000)
await page.goto(`${base}/robots.txt`)
await page.evaluate(() => new Promise((resolve) => { const r = indexedDB.open('paperly', 2); r.onupgradeneeded = () => { const db = r.result; db.createObjectStore('documents', { keyPath: 'id' }); db.createObjectStore('signatures', { keyPath: 'id' }); db.createObjectStore('activity', { keyPath: 'id' }).createIndex('by-at', 'at'); db.createObjectStore('settings', { keyPath: 'key' }); db.createObjectStore('folders', { keyPath: 'id' }); db.createObjectStore('versions', { keyPath: 'id' }).createIndex('by-doc', 'docId') }; r.onsuccess = () => { const db = r.result; const tx = db.transaction(['documents', 'folders', 'versions'], 'readwrite'); const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' }); tx.objectStore('documents').put({ id: 'd', name: '시험 배포 문서.pdf', mime: 'application/pdf', size: 8, kind: 'pdf', blob, createdAt: 1, updatedAt: 1, folderId: 'f' }); tx.objectStore('folders').put({ id: 'f', name: '시험 폴더', createdAt: 1 }); tx.objectStore('versions').put({ id: 'd:1', docId: 'd', blob, size: 8, createdAt: 1 }); tx.oncomplete = () => { db.close(); resolve() } } }))
await page.goto(`${base}/app/documents/`)
await page.getByRole('button', { name: /시험 폴더/ }).waitFor()
check('시험 배포에서 만든 폴더·버전 기록을 이어받음', (await read('doitgo-extra', 'versions')).items.length === 1)
await browser.close(); site.close()
console.log(failed ? `\n실패 ${failed}건` : '\n모두 통과')
process.exit(failed ? 1 : 0)
