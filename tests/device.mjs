// 실제 Safari(macOS·iPhone 시뮬레이터)와 Android Chrome에서 열기 → 편집 → 저장 → 다시 열기를 확인합니다.
// 실행: node tests/device.mjs safari|ios|android
import { mkdirSync, writeFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { unzipSync, strFromU8 } from 'fflate'
import { serve } from './server.mjs'

const kind = process.argv[2]
const out = 'tests/output/device'
mkdirSync(out, { recursive: true })
// iPhone 시뮬레이터: 원격 조종이 붙지 않아, 앱 화면을 안에 띄운 시험용 페이지가 명령을 받아 스스로 움직이고 결과를 돌려줍니다.
const inbox = []
let waiting = null
const answers = new Map()
const RUNNER = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;overflow:hidden}</style><iframe id="f"></iframe><script>
(async () => { const frame = document.getElementById('f'); for (;;) { try {
  const command = await (await fetch('/~next', { method: 'POST' })).json(); if (!command.id) continue
  let reply; try {
    if (command.url) { await new Promise((done) => { frame.onload = done; frame.src = command.url }); reply = { value: true } }
    else { const w = frame.contentWindow; reply = { value: await new Function('window', 'document', 'innerWidth', 'args', 'return (async (...args) => {' + command.code + '})(...args)')(w, w.document, w.innerWidth, command.args) } }
  } catch (error) { reply = { error: String(error) } }
  await fetch('/~done?id=' + command.id, { method: 'POST', body: JSON.stringify(reply) })
} catch (error) { await new Promise((done) => setTimeout(done, 500)) } } })()</script>`
const site = await serve(['out', 'tests'], 4173, (request, response) => {
  if (request.url.startsWith('/~runner')) return response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(RUNNER)
  if (request.url.startsWith('/~next')) {
    const send = (command) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(command))
    if (inbox.length) send(inbox.shift())
    else { waiting = send; setTimeout(() => { if (waiting === send) { waiting = null; send({}) } }, 20_000) }
    return true
  }
  if (request.url.startsWith('/~done')) {
    let body = ''
    request.on('data', (chunk) => { body += chunk }).on('end', () => { answers.get(new URL(request.url, 'http://x').searchParams.get('id'))?.(JSON.parse(body)); response.end('ok') })
    return true
  }
  return false
})
const base = process.env.BASE_URL?.replace(/\/$/, '') ?? 'http://localhost:4173'
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** 드라이버마다 같은 모양으로 씁니다: goto, run(문자열 함수), tap(x, y), type(글자), shot() */
async function webdriver(capabilities) {
  const root = 'http://127.0.0.1:4444'
  const call = async (method, path, body) => {
    const response = await fetch(root + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    const { value } = await response.json()
    if (value?.error) throw new Error(`${value.error}: ${value.message}`)
    return value
  }
  let session
  for (let count = 0; !session; count += 1) {
    try { session = await call('POST', '/session', { capabilities: { alwaysMatch: capabilities } }) } catch (error) { if (count >= 3) throw error; await wait(10_000) }
  }
  const at = `/session/${session.sessionId}`
  await call('POST', `${at}/timeouts`, { script: 60_000, pageLoad: 60_000 })
  // 1024px에 딱 걸치면 스크롤 막대가 생길 때 배치가 바뀌어 누를 자리가 움직입니다.
  await call('POST', `${at}/window/rect`, { x: 0, y: 0, width: 1280, height: 900 }).catch(() => {})
  return {
    about: `${session.capabilities.browserName} ${session.capabilities.browserVersion} / ${session.capabilities.platformName} ${session.capabilities['safari:platformVersion'] ?? ''}`,
    goto: (url) => call('POST', `${at}/url`, { url }),
    run: (code, ...args) => call('POST', `${at}/execute/async`, { script: `const done = arguments[arguments.length - 1]; (async (...args) => { ${code} })(...arguments).then((value) => done({ value }), (error) => done({ error: String(error) }))`, args }).then((result) => { if (result?.error) throw new Error(result.error); return result?.value }),
    tap: (x, y) => call('POST', `${at}/actions`, { actions: [{ type: 'pointer', id: 'p', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', duration: 0, x: Math.round(x), y: Math.round(y) }, { type: 'pointerDown', button: 0 }, { type: 'pause', duration: 60 }, { type: 'pointerUp', button: 0 }] }] }),
    type: async (text) => {
      await call('POST', `${at}/actions`, { actions: [{ type: 'key', id: 'k', actions: [...text].flatMap((value) => [{ type: 'keyDown', value }, { type: 'keyUp', value }]) }] })
    },
    shot: async () => Buffer.from(await call('GET', `${at}/screenshot`), 'base64'),
    close: () => call('DELETE', at),
  }
}
async function simulator() {
  const { execFileSync } = await import('node:child_process')
  const simctl = (...args) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8' })
  let number = 0
  const ask = (command) => new Promise((resolve, reject) => {
    const id = String((number += 1))
    const timer = setTimeout(() => reject(new Error('iPhone 화면이 응답하지 않음')), 90_000)
    answers.set(id, (reply) => { clearTimeout(timer); answers.delete(id); if (reply.error) reject(new Error(reply.error)); else resolve(reply.value) })
    if (process.env.TRACE) console.log(id, JSON.stringify(command).slice(0, 110))
    const message = { id, ...command }
    if (waiting) { const send = waiting; waiting = null; send(message) } else inbox.push(message)
  })
  simctl('openurl', 'booted', `${base}/~runner`)
  await ask({ url: '/robots.txt' })
  const agent = await ask({ code: 'return navigator.userAgent', args: [] })
  return {
    about: `iPhone 시뮬레이터 Safari ${agent.match(/Version\/([\d.]+)/)?.[1]} / iOS ${agent.match(/OS ([\d_]+)/)?.[1]?.replaceAll('_', '.')}`,
    goto: (url) => ask({ url }),
    run: (code, ...args) => ask({ code, args }),
    // 실제 손가락이 아니라 같은 순서의 누름 신호를 보냅니다.
    tap: (x, y) => ask({ code: `const [x, y] = args; const node = document.elementFromPoint(x, y); const base = { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0, view: window }
      node.dispatchEvent(new window.PointerEvent('pointerdown', { ...base, pointerType: 'touch', pointerId: 5 })); node.dispatchEvent(new window.PointerEvent('pointerup', { ...base, pointerType: 'touch', pointerId: 5 }))
      node.dispatchEvent(new window.MouseEvent('mousedown', base)); node.dispatchEvent(new window.MouseEvent('mouseup', base)); node.dispatchEvent(new window.MouseEvent('click', base))`, args: [x, y] }),
    type: (text) => ask({ code: `const node = document.querySelector('[data-grid] textarea') ?? document.activeElement; Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(node, args[0]); node.dispatchEvent(new window.Event('input', { bubbles: true }))`, args: [text] }),
    shot: async () => { simctl('io', 'booted', 'screenshot', '/tmp/ios.png'); return (await import('node:fs')).readFileSync('/tmp/ios.png') },
    close: async () => {},
  }
}
async function android() {
  const { _android } = await import('playwright')
  const [device] = await _android.devices()
  await device.shell('settings put global window_animation_scale 0')
  const context = await device.launchBrowser({ args: ['--no-first-run', '--disable-fre'] })
  const page = await context.newPage()
  return {
    about: `Chrome ${await page.evaluate(() => navigator.userAgent.match(/Chrome\/([\d.]+)/)[1])} / Android ${(await device.shell('getprop ro.build.version.release')).toString().trim()}`,
    goto: (url) => page.goto(url),
    run: (code, ...args) => page.evaluate(([body, list]) => new Function('args', `return (async (...args) => { ${body} })(...args)`)(list), [code, args]),
    tap: (x, y) => page.touchscreen.tap(x, y).catch(() => page.mouse.click(x, y)),
    type: (text) => page.keyboard.type(text),
    shot: () => page.screenshot(),
    close: () => context.close(),
  }
}

process.on('unhandledRejection', (error) => { console.log(`실패  준비: ${error?.message}`); process.exit(1) })
const d = kind === 'android' ? await android() : await (kind === 'ios' ? simulator() : webdriver(kind === 'webkitgtk' ? { 'webkitgtk:browserOptions': { binary: process.env.WEBKIT_BINARY, args: ['--automation'] } } : { browserName: 'Safari' })).catch((error) => { console.log(`실패  시작: ${error.message}`); process.exit(1) })
const visit = d.goto
d.goto = async (url) => { await visit(url); await d.run('window.__errors = []; for (const kind of ["error", "unhandledrejection"]) window.addEventListener(kind, (event) => window.__errors.push(String(event.message ?? event.reason)))').catch(() => {}) }
/** 스크린샷(PNG)의 한 영역에서 어두운 화소 수 */
function darkPixels(png, [left, top, width, height, view]) {
  let at = 8; let head; const parts = []
  while (at < png.length) { const size = png.readUInt32BE(at); const type = png.toString('latin1', at + 4, at + 8); const body = png.subarray(at + 8, at + 8 + size); if (type === 'IHDR') head = body; if (type === 'IDAT') parts.push(body); at += size + 12 }
  const [w, h, depth, color] = [head.readUInt32BE(0), head.readUInt32BE(4), head[8] / 8, head[9] === 6 ? 4 : 3]
  const raw = inflateSync(Buffer.concat(parts)); const bpp = depth * color; const line = w * bpp; const data = Buffer.alloc(line * h)
  for (let y = 0; y < h; y += 1) for (let x = 0; x < line; x += 1) {
    const a = x >= bpp ? data[y * line + x - bpp] : 0; const b = y ? data[(y - 1) * line + x] : 0; const c = y && x >= bpp ? data[(y - 1) * line + x - bpp] : 0
    const p = a + b - c; const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c
    data[y * line + x] = raw[y * (line + 1) + 1 + x] + [0, a, b, (a + b) >> 1, paeth][raw[y * (line + 1)]]
  }
  const scale = w / view; let count = 0
  for (let y = Math.max(0, Math.ceil((top + 4) * scale)); y < Math.min(h, (top + height - 4) * scale); y += 1) for (let x = Math.ceil((left + 4) * scale); x < Math.min(w, (left + width - 4) * scale); x += 1) if (data[y * line + x * bpp] < 160) count += 1
  return count
}
const results = []
async function test(name, action) {
  const started = Date.now()
  try {
    const detail = await action()
    results.push(true)
    console.log(`통과  ${name}  (${Date.now() - started}ms) ${detail ?? ''}`)
  } catch (error) {
    results.push(false)
    console.log(`실패  ${name}\n      ${String(error.message).slice(0, 900)}`)
  }
  writeFileSync(`${out}/${kind}-${results.length}.png`, await d.shot().catch(() => Buffer.alloc(0)))
}
const until = async (code, ...args) => {
  let last = null
  for (let count = 0; count < 80; count += 1) {
    const value = await d.run(code, ...args).catch((error) => { last = error.message; return null })
    if (value) return value
    if (value !== null) last = value
    await wait(500)
  }
  throw new Error(`기다리다 멈춤(${args} → ${last}): ${code.slice(0, 90)} / 화면: ${await d.run('return `${[...document.querySelectorAll("canvas")].slice(0, 2).map((item) => item.width + "x" + item.height)} ${[...document.querySelectorAll("aside input")].map((item) => item.type + ":" + item.value)} ${innerWidth} [${window.__errors}] ${document.visibilityState} ${document.hasFocus()} 그리기 ${await Promise.race([new Promise((done) => requestAnimationFrame(() => done("움직임"))), new Promise((done) => setTimeout(() => done("멈춤"), 2000))])} 단추 ${[...document.querySelectorAll("button")].filter((node) => /바꾸기|저장|텍스트/.test(node.innerText)).map((node) => JSON.stringify(node.innerText) + node.disabled + !!node.offsetParent)} 쪽 ${[...document.querySelectorAll("[data-page-id] canvas")].map((node) => node.width + "x" + node.height + getComputedStyle(node).opacity)}`').catch(() => '')}`)
}
/** 서버의 합성 문서를 받아 파일 선택 칸에 넣습니다. 이후 처리는 이용자가 고른 것과 같습니다. */
const choose = async (name) => {
  await until('return document.querySelector("input[type=file]") !== null')
  await d.run(`const blob = await (await fetch('/fixtures/' + args[0])).blob()
    const list = new (window.DataTransfer)(); list.items.add(new (window.File)([blob], args[0], { type: args[0].endsWith('.pdf') ? 'application/pdf' : '' }))
    const input = document.querySelector('input[type=file]'); input.files = list.files; input.dispatchEvent(new (window.Event)('change', { bubbles: true }))`, name)
}
const press = (text) => until(`const item = [...document.querySelectorAll('button')].find((node) => (node.getAttribute('aria-label') === args[0] || node.innerText.trim() === args[0]) && node.offsetParent && !node.disabled); if (!item) return false; item.click(); return true`, text)
const center = (selector) => until('const node = document.querySelector(args[0]); if (!node) return null; const box = node.getBoundingClientRect(); return { x: box.left + Math.min(20, box.width / 2), y: box.top + box.height / 2, width: box.width, height: box.height, left: box.left, top: box.top }', selector)
const documents = `const open = () => new Promise((resolve, reject) => { const request = indexedDB.open('paperly'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) }); const db = await open(); const list = await new Promise((resolve) => { const get = db.transaction('documents').objectStore('documents').getAll(); get.onsuccess = () => resolve(get.result) }); db.close(); list.sort((a, b) => b.updatedAt - a.updatedAt);`
const latest = async (extension) => {
  const found = await until(`${documents} const item = list.find((item) => item.name.endsWith(args[0]) && /편집|edited|워터마크|쪽 표시|page marks/.test(item.name)); if (!item) return null; const bytes = new Uint8Array(item.blob ? await item.blob.arrayBuffer() : item.bytes); let text = ''; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192)); return { id: item.id, name: item.name, data: btoa(text) }`, extension)
  return { ...found, bytes: new Uint8Array(Buffer.from(found.data, 'base64')) }
}
const expect = (value, message) => { if (!value) throw new Error(message) }

console.log(d.about)
await d.goto(`${base}/robots.txt`)
await d.run('localStorage.setItem("paperly.locale", "ko")')
// 저장할 때마다 뜨는 내려받기 창이 화면을 가리지 않게 자동 내려받기를 끕니다. 저장 자체는 그대로 시험합니다.
await d.goto(`${base}/app/`)
await wait(2500)
await d.run('const db = await new Promise((resolve, reject) => { const request = indexedDB.open("paperly"); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error) }); await new Promise((resolve) => { const tx = db.transaction("settings", "readwrite"); tx.objectStore("settings").put({ key: "autoDownload", value: false }); tx.oncomplete = resolve }); db.close()')
await test('첫 화면과 메뉴: 옆으로 넘치지 않음', async () => {
  await d.goto(`${base}/`)
  const size = await d.run('return [document.documentElement.scrollWidth, document.documentElement.clientWidth]')
  expect(size[0] <= size[1] + 1, `${size}`)
  return `너비 ${size[1]}`
})
await test('PDF: 열기 → 쪽 표시 → 저장 → 다시 열기', async () => {
  await d.goto(`${base}/editor/`)
  await choose('application.pdf')
  await until('const canvas = document.querySelector("[data-page-id] canvas"); return canvas && canvas.width > 10')
  // 실제로 그려졌는지(빈 화면이 아닌지) 화소로 봅니다.
  const ink = async (selector) => until(`const canvas = document.querySelector(args[0]); if (!canvas || canvas.width < 10) return false
    const probe = document.createElement('canvas'); probe.width = 200; probe.height = 280; const context = probe.getContext('2d', { willReadFrequently: true })
    context.fillStyle = '#fff'; context.fillRect(0, 0, 200, 280); context.drawImage(canvas, 0, 0, 200, 280)
    const data = context.getImageData(0, 0, 200, 280).data; let count = 0; for (let i = 0; i < data.length; i += 4) if (data[i] < 200) count += 1
    return count > 100 ? count : false`, selector)
  await ink('[data-page-id] canvas').catch(async (error) => {
    if (kind !== 'safari') throw error
    // 이용자가 보는 화면(스크린샷)에 실제로 글자가 있는지와, 어느 단계에서 비는지를 함께 남깁니다.
    const box = await d.run('const box = document.querySelector("[data-page-id] canvas").getBoundingClientRect(); return [box.left, box.top, box.width, box.height, innerWidth]')
    const seen = darkPixels(await d.shot(), box)
    const detail = await d.run(`const count = (canvas) => { try { const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data; let dark = 0, clear = 0; for (let i = 0; i < data.length; i += 4) { if (data[i + 3] === 0) clear += 1; else if (data[i] < 200) dark += 1 } return dark + '/투명' + clear } catch (error) { return String(error) } }
      const draw = (release) => { const a = document.createElement('canvas'); a.width = 531; a.height = 751; const c = a.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 100, 100); const b = document.createElement('canvas'); b.width = 531; b.height = 751; b.getContext('2d').drawImage(a, 0, 0); if (release) { a.width = 0; a.height = 0 } return count(b) }
      return JSON.stringify({ 쪽: [...document.querySelectorAll('[data-page-id] canvas')].map(count), 전체: [...document.querySelectorAll('canvas')].map(count), 보통: draw(false), 바로비움: draw(true) })`)
    // 우리 코드를 거치지 않은 빈 캔버스에도 그리지 못하면 브라우저(가상 컴퓨터) 문제이므로 그림 확인만 건너뛰고 나머지를 시험합니다.
    if (/"보통":"InvalidStateError/.test(detail)) return console.log('참고  이 컴퓨터의 Safari는 어떤 캔버스도 그리지 못해 그림 확인을 건너뜀')
    if (seen < 500) throw new Error(`화면 화소 ${seen} ${detail}`)
    console.log(`참고  화면에는 글자가 보임(화소 ${seen}) ${detail}`)
  })
  await press('텍스트')
  const page = await center('[data-page-id]')
  await d.tap(page.left + page.width / 2, page.top + Math.min(page.height, 500) * 0.55)
  await until('return document.querySelector("textarea") !== null')
  await d.run('const area = [...document.querySelectorAll("textarea")].pop(); Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, "value").set.call(area, "기기 시험"); area.dispatchEvent(new (window.Event)("input", { bubbles: true }))')
  await d.run('const dialog = document.querySelector("dialog[open]"); if (dialog) dialog.dispatchEvent(new (window.Event)("cancel", { cancelable: true }))')
  await wait(400)
  await press('저장')
  const saved = await latest('.pdf')
  expect(Buffer.from(saved.bytes.subarray(0, 5)).toString() === '%PDF-', 'PDF 머리')
  await d.goto(`${base}/editor/?doc=${saved.id}`)
  await until('const canvas = document.querySelector("[data-page-id] canvas"); return canvas && canvas.width > 10')
  return `${saved.name} ${saved.bytes.length}바이트`
})
await test('한글: HWPX 열기 → 글자 바꾸기 → 저장 → 다시 열기', async () => {
  await d.goto(`${base}/app/hwp/`)
  await choose('consent.hwpx')
  await until('const canvas = document.querySelector("canvas[data-hwp-page]"); return canvas && canvas.width > 10')
  if (await d.run('return !(window.matchMedia("(min-width: 64rem)").matches)')) await press('도구')
  await until('return document.querySelectorAll("aside input.field:not([type=number])").length >= 2')
  await d.run('const set = (node, value) => { Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(node, value); node.dispatchEvent(new (window.Event)("input", { bubbles: true })) }; const inputs = [...document.querySelectorAll("aside input.field:not([type=number])")]; set(inputs[0], "개인정보"); set(inputs[1], "기기시험")')
  await press('모두 바꾸기')
  if (await d.run('return !(window.matchMedia("(min-width: 64rem)").matches)')) await press('닫기')
  await press('HWPX로 저장')
  const saved = await latest('.hwpx')
  expect(strFromU8(unzipSync(saved.bytes)['Contents/section0.xml']).includes('기기시험'), '저장된 내용')
  await d.goto(`${base}/app/hwp/?doc=${saved.id}`)
  await until('const canvas = document.querySelector("canvas[data-hwp-page]"); return canvas && canvas.width > 10')
  return saved.name
})
await test('Excel: 셀을 눌러 입력 → 합계 계산 → 저장 → 다시 열기', async () => {
  await d.goto(`${base}/app/sheet/`)
  await choose('settlement-calc.xlsx')
  await center('[data-cell="D4"]')
  await wait(1000)
  const cell = await center('[data-cell="D4"]')
  await d.tap(cell.x, cell.y)
  await wait(300)
  const label = await d.run('return document.querySelector("[data-grid] textarea").getAttribute("aria-label")')
  expect(label.includes('D4'), `다른 칸이 선택됨: ${label}`)
  await d.type('10')
  await until('return document.querySelector("[data-grid] textarea").value === "10"')
  // Enter를 누르지 않고 바로 저장해도 입력이 남아야 합니다.
  await press('XLSX로 저장')
  const saved = await latest('.xlsx')
  const files = unzipSync(saved.bytes)
  const xml = strFromU8(files['xl/worksheets/sheet1.xml'])
  expect(xml.includes('>1349800<'), `다시 계산한 합계: ${xml.match(/<c r="D4".*?<\/c>/)?.[0]} ${xml.match(/<c r="F12".*?<\/c>/)?.[0]}`)
  await d.goto(`${base}/app/sheet/?doc=${saved.id}`)
  await until('return document.querySelector("[data-cell=\\"D4\\"]")?.textContent === "10"')
  return saved.name
})
await d.close().catch(() => {})
site.close()
const passed = results.filter(Boolean).length
console.log(`${d.about}: ${passed}/${results.length} 통과`)
process.exit(passed === results.length ? 0 : 1)
