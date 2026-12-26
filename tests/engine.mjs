// 문서 엔진 테스트. 실제 브라우저에서 합성 문서를 편집·저장한 뒤 다시 열어 확인합니다.
// 실행: pnpm test:engine   결과 PDF는 tests/output/에 남습니다(저장소에는 올리지 않음).
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import * as playwright from 'playwright'
import { serve } from './server.mjs'

const engine = process.env.BROWSER ?? 'chromium'
const out = 'tests/output'
rmSync(out, { recursive: true, force: true })
mkdirSync(`${out}/app`, { recursive: true })
await build({
  entryPoints: ['tests/harness.ts'], bundle: true, format: 'esm', splitting: true, outdir: `${out}/app`, entryNames: 'harness',
  tsconfig: 'tsconfig.json', external: ['fs', 'path', 'crypto', 'module', 'url'], define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'error', jsx: 'automatic',
})
writeFileSync(`${out}/app/index.html`, '<!doctype html><meta charset="utf-8"><script type="module" src="/harness.js"></script>')
const server = await serve([`${out}/app`, 'public', 'tests/fixtures'])
const browser = await playwright[engine].launch({ channel: process.env.CHANNEL || undefined })
const page = await browser.newPage({ locale: 'ko-KR' })
await page.goto(`http://127.0.0.1:${server.port}/`)
await page.waitForFunction(() => window.T)
await page.evaluate(() => {
  window.load = async (name) => new Uint8Array(await (await fetch(`/${name}`)).arrayBuffer())
  window.save = {}
  window.pagesOf = (count, extra = {}) => Array.from({ length: count }, (_, index) => ({ id: `p${index}`, sourceIndex: index, rotation: 0, ...(extra[index] ?? {}) }))
  window.text = (over = {}) => ({ id: `t${Math.random()}`, type: 'text', pageId: 'p0', cx: 0.5, cy: 0.3, widthPt: 260, fontSize: 14, bold: false, color: 'ink', align: 'left', text: '추가한 글자 ABC 123', ...over })
  window.expected = async (source, pages, overlays) => {
    const info = await T.pdfjs.getPdfPageInfo(source)
    return pages.map((item) => {
      const origin = item.blank ? { width: item.blank.width, height: item.blank.height } : info.pages[item.sourceIndex]
      const turned = item.rotation % 180 !== 0
      const [width, height] = turned ? [origin.height, origin.width] : [origin.width, origin.height]
      const own = overlays.filter((overlay) => overlay.pageId === item.id)
      return {
        sourceIndex: item.blank ? null : item.sourceIndex, rotation: item.rotation, width, height, redacted: own.some((overlay) => overlay.type === 'redact'),
        allowed: own.map((o) => ({ left: o.cx - o.widthPt / 2 / width, right: o.cx + o.widthPt / 2 / width, top: o.cy - 0.12, bottom: o.cy + 0.12 })),
        added: own.filter((o) => o.type === 'text').map((o) => o.text), removed: own.filter((o) => o.replaces).map((o) => o.replaces.text),
      }
    })
  }
  window.textItems = async (bytes, number) => {
    const doc = await T.pdfjs.loadPdfDocument(bytes)
    const content = await (await doc.getPage(number)).getTextContent()
    const items = content.items.filter((item) => item.str?.trim()).map((item) => {
      const [a, b, , , x, y] = item.transform
      const length = Math.hypot(a, b)
      return { str: item.str, size: length, span: { x, y, endX: x + (a / length) * item.width, endY: y + (b / length) * item.width } }
    })
    await T.pdfjs.destroyPdfDocument(doc)
    return items
  }
})

const results = []
async function test(name, body, arg) {
  const start = Date.now()
  try {
    const value = await page.evaluate(body, arg)
    const files = await page.evaluate(() => {
      const list = Object.entries(window.save).map(([key, bytes]) => {
        let binary = ''
        for (let index = 0; index < bytes.length; index += 30000) binary += String.fromCharCode(...bytes.subarray(index, index + 30000))
        return [key, btoa(binary)]
      })
      window.save = {}
      return list
    })
    for (const [key, data] of files) {
      const path = `${out}/${key}`
      writeFileSync(path, Buffer.from(data, 'base64'))
      // 앱 안의 검사와 별개인 도구로 한 번 더 확인합니다.
      if (key.endsWith('.pdf')) execFileSync('qpdf', ['--check', path], { stdio: 'pipe' })
    }
    results.push({ name, ok: true })
    console.log(`통과  ${name}  (${Date.now() - start}ms)${value ? `  ${value}` : ''}`)
  } catch (error) {
    results.push({ name, ok: false })
    console.log(`실패  ${name}\n      ${String(error.message).split('\n').slice(0, 3).join('\n      ')}`)
  }
}

// ---------- 원본 보존과 좌표 ----------
for (const [file, count] of [['application.pdf', 2], ['bank-statement.pdf', 0], ['card-statement.pdf', 0], ['multilingual.pdf', 1], ['scan.pdf', 1], ['office-export.pdf', 1], ['chrome-print.pdf', 1], ['form.pdf', 2], ['unbalanced.pdf', 1], ['rotated.pdf', 7]]) {
  await test(`글자 추가 후 재열기·비교: ${file}`, async ([name, total]) => {
    const source = await load(name)
    const count = total || (await T.pdfjs.getPdfPageInfo(source)).pageCount
    const pages = pagesOf(count)
    const overlays = pages.map((item) => text({ pageId: item.id }))
    const { bytes } = await T.edit.exportEditedPdf({ source, pages, overlays })
    save[`edit-${name}`] = bytes
    const report = await T.verify.verifyPdf(source, bytes, await expected(source, pages, overlays))
    if (report.status !== 'pass') throw new Error(JSON.stringify(report.items.filter((item) => item.status !== 'pass')))
    return `${count}쪽, ${source.length} → ${bytes.length}바이트`
  }, [file, count])
}
await test('스캔 원본 반복 렌더링: 검증 오차와 치수 불일치 확인', async () => {
  const source = await load('scan.pdf')
  const doc1 = await T.pdfjs.loadPdfDocument(source, { stableImages: true })
  const doc2 = await T.pdfjs.loadPdfDocument(source, { stableImages: true })
  let a, b
  try {
    a = await T.render.renderPage(doc1, 1, { width: 640 })
    b = await T.render.renderPage(doc2, 1, { width: 640 })
    const first = a.context.getImageData(0, 0, a.canvas.width, a.canvas.height)
    const second = b.context.getImageData(0, 0, b.canvas.width, b.canvas.height)
    const repeat = T.verify.differenceRatio(first, second, [])
    if (repeat > 0.0006) throw new Error(`같은 파일 반복 비교 ${(repeat * 100).toFixed(2)}%`)
    if (T.verify.differenceRatio(first, new ImageData(1, 1), []) !== 1) throw new Error('치수 불일치 미검출')
    // 검증 기준을 완화하지 않고 실제 변경도 계속 발견하는지 확인합니다.
    const altered = new ImageData(new Uint8ClampedArray(first.data), first.width, first.height)
    for (let i = 0; i < Math.min(5000, altered.width * altered.height); i++) {
      for (let c = 0; c < 3; c++) altered.data[i * 4 + c] = 255 - altered.data[i * 4 + c]
    }
    if (T.verify.differenceRatio(first, altered, []) <= 0.0006) throw new Error('실제 변경 미검출')
    return `동일 원본 비교 ${(repeat * 100).toFixed(4)}%`
  } finally {
    if (a) T.render.releaseCanvas(a.canvas)
    if (b) T.render.releaseCanvas(b.canvas)
    await T.pdfjs.destroyPdfDocument(doc1)
    await T.pdfjs.destroyPdfDocument(doc2)
  }
})
await test('추가한 글자의 위치 오차 1pt 이하 (회전·자르기·큰 단위 포함 7쪽)', async () => {
  const source = await load('rotated.pdf')
  const pages = pagesOf(7)
  const overlays = pages.map((item) => text({ pageId: item.id, text: '좌표확인', cx: 0.4, cy: 0.6, widthPt: 120 }))
  const { bytes } = await T.edit.exportEditedPdf({ source, pages, overlays })
  const doc = await T.pdfjs.loadPdfDocument(bytes)
  let worst = 0
  for (let number = 1; number <= 7; number += 1) {
    const view = await doc.getPage(number)
    const viewport = view.getViewport({ scale: 1 })
    const item = (await view.getTextContent()).items.find((entry) => entry.str === '좌표확인')
    const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5])
    const wantX = 0.4 * viewport.width - 60
    const wantY = 0.6 * viewport.height - (14 * 1.35) / 2 + 14 * 0.9
    worst = Math.max(worst, Math.abs(x - wantX), Math.abs(y - wantY))
  }
  if (worst > 1) throw new Error(`오차 ${worst.toFixed(2)}pt`)
  return `최대 오차 ${worst.toFixed(3)}pt`
})
await test('원본을 바꾸지 않음', async () => {
  const source = await load('application.pdf')
  const before = source.slice()
  await T.edit.exportEditedPdf({ source, pages: pagesOf(2), overlays: [text()] })
  if (source.some((byte, index) => byte !== before[index])) throw new Error('원본 바이트가 바뀜')
})
await test('연속 공백과 빈 줄 유지', async () => {
  const lines = T.layout.layoutText('  앞 공백\n\n두  칸', 500, (value) => value.length * 5)
  if (JSON.stringify(lines) !== JSON.stringify(['  앞 공백', '', '두  칸'])) throw new Error(JSON.stringify(lines))
})
await test('한글·영문·한자·일본어·기호 저장 후 추출', async () => {
  const source = await load('application.pdf')
  const sample = ['가힣뷁 자모분리: 한글'.normalize('NFD'), '中文简体 漢字 金永洙', 'ひらがな カタカナ 日本', '☑ ☐ ✓ ① Ⅱ ※ ㎡ € “따옴표” —', 'Ação œuvre ß Ω π']
  const overlays = [text({ text: sample.join('\n'), widthPt: 400 }), text({ pageId: 'p1', family: 'serif', bold: true, text: sample.join('\n'), widthPt: 400 })]
  const { bytes } = await T.edit.exportEditedPdf({ source, pages: pagesOf(2), overlays })
  save['multilingual-added.pdf'] = bytes
  const { pages } = await T.pdfjs.extractPdfText(bytes)
  for (const body of pages) for (const line of sample) {
    const want = line.normalize('NFC').replace(/\s/g, '')
    if (!body.replace(/\s/g, '').includes(want)) throw new Error(`없음: ${want}`)
  }
  return `${bytes.length}바이트`
})
await test('그릴 수 없는 글자는 저장 전에 알림', async () => {
  const source = await load('application.pdf')
  let message = ''
  await T.edit.exportEditedPdf({ source, pages: pagesOf(2), overlays: [text({ text: '𓀀' })] }).catch((error) => { message = error.message })
  if (!message.includes('𓀀')) throw new Error('오류가 나지 않음')
})
await test('작성자·제목 유지', async () => {
  const { bytes } = await T.edit.exportEditedPdf({ source: await load('application.pdf'), pages: pagesOf(2), overlays: [text()] })
  const doc = await T.doc.loadForEdit(bytes)
  if (doc.getTitle() !== '입사지원서' || doc.getAuthor() !== '합성기관 인사팀') throw new Error(`${doc.getTitle()} / ${doc.getAuthor()}`)
})

// ---------- 본문 글자 수정 ----------
for (const [file, from, to] of [['application.pdf', '합성대학교', '새이름대학교'], ['bank-statement.pdf', '급여', '상여금'], ['office-export.pdf', '세로 병합', '바꾼 칸'], ['chrome-print.pdf', '1,200,000', '980,000'], ['operators.pdf', 'Next line', 'Changed'], ['operators.pdf', 'Total', 'Sum'], ['operators.pdf', 'Narrow text', 'Wide']]) {
  await test(`본문 글자 수정: ${file} "${from}" → "${to}"`, async ([name, before, after]) => {
    const source = await load(name)
    const info = await T.pdfjs.getPdfPageInfo(source)
    const items = await textItems(source, 1)
    const target = items.find((item) => item.str.trim() === before) ?? items.find((item) => item.str.includes(before))
    if (!target) throw new Error(`대상 없음: ${items.map((item) => item.str).join('|').slice(0, 200)}`)
    const next = target.str.replace(before, after)
    const page = info.pages[0]
    const width = Math.max(40, (target.span.endX - target.span.x) * 1.6)
    const overlays = [text({ text: next, widthPt: width, fontSize: target.size, cx: (target.span.x + width / 2) / page.width, cy: 1 - (target.span.y + target.size * 0.225) / page.height, replaces: { text: target.str, span: target.span } })]
    const pages = pagesOf(info.pageCount)
    const { bytes } = await T.edit.exportEditedPdf({ source, pages, overlays })
    save[`replace-${after}-${name}`] = bytes
    const want = await expected(source, pages, overlays)
    want[0].allowed = [{ left: target.span.x / page.width, right: (target.span.x + width) / page.width, top: overlays[0].cy - 0.012, bottom: overlays[0].cy + 0.012 }]
    const report = await T.verify.verifyPdf(source, bytes, want)
    if (report.status !== 'pass') throw new Error(JSON.stringify(report.items.filter((item) => item.status !== 'pass')))
    const count = (text) => text.split(before).length - 1
    const [was, now] = [count(items.map((item) => item.str).join('\n')), count((await textItems(bytes, 1)).map((item) => item.str).join('\n'))]
    if (now !== was - 1) throw new Error(`지운 뒤에도 ${now}개 (원래 ${was}개)`)
  }, [file, from, to])
}

// ---------- 페이지 구성 ----------
await test('순서 변경·삭제·복제·빈 페이지·회전, 삭제한 내용은 파일에 남지 않음', async () => {
  const source = await load('application.pdf')
  const pages = [{ id: 'b', sourceIndex: 1, rotation: 90 }, { id: 'n', sourceIndex: -1, rotation: 0, blank: { width: 595, height: 842 } }, { id: 'c', sourceIndex: 1, rotation: 0 }]
  const { bytes, pageCount } = await T.edit.exportEditedPdf({ source, pages, overlays: [text({ pageId: 'n' })] })
  save['arranged.pdf'] = bytes
  const report = await T.verify.verifyPdf(source, bytes, await expected(source, pages, [text({ pageId: 'n' })]))
  const body = (await T.pdfjs.extractPdfText(bytes)).text
  if (pageCount !== 3 || report.status !== 'pass' || body.includes('합성대학교')) throw new Error(JSON.stringify(report.items))
  // 삭제한 1쪽에서만 쓰던 콘텐츠가 어떤 객체에도 없어야 합니다.
  const doc = await T.doc.loadForEdit(bytes)
  if (doc.context.enumerateIndirectObjects().filter(([, item]) => item.dict?.get && String(item.dict).includes('/Contents')).length) throw new Error('남은 객체')
})
await test('페이지를 지워도 남은 양식 칸 유지', async () => {
  const { bytes } = await T.edit.exportEditedPdf({ source: await load('form.pdf'), pages: [{ id: 'a', sourceIndex: 0, rotation: 0 }], overlays: [] })
  save['form-page1.pdf'] = bytes
  const names = (await T.doc.loadForEdit(bytes)).getForm().getFields().map((field) => field.getName()).sort().join()
  if (names !== 'address,agree,kind,memo,name,region') throw new Error(names)
})
await test('병합: 양식 칸과 글자 유지, 같은 이름은 구분', async () => {
  const form = await load('form.pdf')
  const { bytes, pageCount } = await T.ops.mergePdfBytes([{ bytes: form }, { bytes: await load('rotated.pdf') }, { bytes: form }])
  save['merged.pdf'] = bytes
  const names = (await T.doc.loadForEdit(bytes)).getForm().getFields().map((field) => field.getName())
  if (pageCount !== 11 || names.length !== 14 || new Set(names).size !== 14) throw new Error(`${pageCount} ${names}`)
})
await test('분할·추출·회전 후 비교', async () => {
  const source = await load('rotated.pdf')
  const pieces = await T.ops.splitPdfIntoRanges(source, [[0, 1], [2, 3, 4], [5, 6]])
  for (const piece of pieces) {
    const pages = piece.indices.map((sourceIndex, index) => ({ id: `p${index}`, sourceIndex, rotation: 0 }))
    const report = await T.verify.verifyPdf(source, piece.bytes, await expected(source, pages, []))
    if (report.status !== 'pass') throw new Error(JSON.stringify(report.items))
  }
  const turned = await T.ops.rotatePdfPages(source, { 0: 90, 1: 270 })
  const report = await T.verify.verifyPdf(source, turned.bytes, await expected(source, pagesOf(7, { 0: { rotation: 90 }, 1: { rotation: 270 } }), []))
  if (report.status !== 'pass') throw new Error(JSON.stringify(report.items))
})
await test('머리말·꼬리말·쪽 번호·워터마크', async () => {
  const source = await load('rotated.pdf')
  const decor = { header: '머리말 기관명', footer: '꼬리말', pageNumber: 'n/total', pageNumberAt: 'bottom-center', fontSize: 9, watermark: '제출용 사본', watermarkOpacity: 0.18 }
  const { bytes } = await T.edit.exportEditedPdf({ source, pages: pagesOf(7), overlays: [], decor })
  save['decor.pdf'] = bytes
  const { pages } = await T.pdfjs.extractPdfText(bytes)
  pages.forEach((body, index) => { for (const part of ['머리말기관명', '꼬리말', `${index + 1}/7`, '제출용사본']) if (!body.replace(/\s/g, '').includes(part)) throw new Error(`${index + 1}쪽 ${part}`) })
})

// ---------- 양식 ----------
await test('양식 입력(한글·체크·선택·목록) 후 재열기', async () => {
  const source = await load('form.pdf')
  const formValues = { name: '홍길동', address: '경기도 시흥시 합성로 1', memo: 'English 메모', agree: true, kind: 'career', region: ['Busan'] }
  const { bytes } = await T.edit.exportEditedPdf({ source, pages: pagesOf(2), overlays: [], formValues })
  save['form-filled.pdf'] = bytes
  const form = (await T.doc.loadForEdit(bytes)).getForm()
  const got = [form.getTextField('name').getText(), form.getTextField('address').getText(), form.getCheckBox('agree').isChecked(), form.getRadioGroup('kind').getSelected(), form.getDropdown('region').getSelected()[0], form.getTextField('extra').getText()]
  if (JSON.stringify(got) !== JSON.stringify(['홍길동', '경기도 시흥시 합성로 1', true, 'career', 'Busan', 'keep'])) throw new Error(JSON.stringify(got))
})
await test('입력 칸 만들기(회전 페이지 포함)', async () => {
  const source = await load('rotated.pdf')
  const field = (over) => ({ id: over.name, type: 'field', kind: 'text', cx: 0.5, cy: 0.5, widthPt: 180, heightPt: 24, ...over })
  const { bytes } = await T.edit.exportEditedPdf({ source, pages: pagesOf(7), overlays: [field({ pageId: 'p0', name: '성명' }), field({ pageId: 'p1', name: '성명' }), field({ pageId: 'p2', name: '동의', kind: 'check', widthPt: 18, heightPt: 18 })] })
  save['form-created.pdf'] = bytes
  const names = (await T.doc.loadForEdit(bytes)).getForm().getFields().map((item) => item.getName()).join()
  if (names !== '성명,성명_2,동의') throw new Error(names)
  const again = await T.edit.exportEditedPdf({ source: bytes, pages: pagesOf(7), overlays: [], formValues: { 성명: '가나다', 성명_2: '라마바', 동의: true } })
  save['form-created-filled.pdf'] = again.bytes
})

// ---------- 가림, 압축, OCR ----------
await test('개인정보 가림: 글자·문서 정보가 파일에서 사라짐', async () => {
  const source = await load('application.pdf')
  const { bytes } = await T.edit.exportEditedPdf({ source, pages: pagesOf(2), overlays: [] })
  const output = await T.redact.applyRedactions(bytes, [{ pageIndex: 0, cx: 0.5, cy: 0.35, widthPt: 300, heightPt: 40 }])
  save['redacted.pdf'] = output
  const { pages } = await T.pdfjs.extractPdfText(output)
  if (pages[0].trim() !== '' || !pages[1].includes('자기소개서')) throw new Error(pages[0].slice(0, 80))
  if (new TextDecoder('latin1').decode(output).includes('StructTreeRoot')) throw new Error('태그 남음')
})
await test('압축: 스캔 문서 용량 감소, 글자 문서는 원본 유지', async () => {
  const scan = await load('scan.pdf')
  const small = await T.compress.compressPdf(scan, 'normal')
  save['compressed.pdf'] = small.bytes
  const plain = await load('multilingual.pdf')
  const same = await T.compress.compressPdf(plain, 'strong')
  if (!small.reduced || (!same.reduced && same.bytes.length !== plain.length)) throw new Error(JSON.stringify([small.after, same.after]))
  return `${small.before} → ${small.after}`
})
await test('OCR: 스캔 지원서에서 한글 인식, 검색 가능한 PDF', async () => {
  const source = await load('scan.pdf')
  const result = await T.ocr.makeSearchable(source, { language: 'kor+eng' })
  save['ocr.pdf'] = result.bytes
  const body = (await T.pdfjs.extractPdfText(result.bytes)).text.replace(/\s/g, '')
  const words = ['입사지원서', '생년월일', '연락처', '휴대전화', '합성대학교', '문서공학', '행정보조', '컴퓨터활용능력', '대한상공회의소', '개인정보']
  const found = words.filter((word) => body.includes(word))
  if (found.length < 7) throw new Error(`${found.length}/10: ${body.slice(0, 200)}`)
  return `핵심 단어 ${found.length}/10, 엔진 확신도 ${result.confidence}`
})

// ---------- 예외 파일 ----------
await test('암호 PDF: 비밀번호 요청 → 틀림 → 해제', async () => {
  const source = await load('encrypted-open.pdf')
  const reason = async (password) => T.intake.openPdf(source, password).then((value) => value, (error) => `${error.name}:${error.reason}:${error.wrong}`)
  const steps = [await reason(), await reason('wrong'), await reason('open1234')]
  const opened = await reason('owner1234')
  const ok = opened.pageCount === 2 && opened.decrypted
  if (steps[0] !== 'PasswordNeeded:open:false' || steps[1] !== 'PasswordNeeded:open:true' || !ok) throw new Error(JSON.stringify(steps.map(String)))
  return `열기 비밀번호 결과: ${typeof steps[2] === 'string' ? steps[2] : '해제됨'}`
})
await test('편집 제한 PDF: 권한 비밀번호 없이는 풀지 않음', async () => {
  const source = await load('encrypted-restricted.pdf')
  const first = await T.intake.openPdf(source).catch((error) => error.reason)
  const empty = await T.intake.openPdf(source, '').catch((error) => error.reason)
  const opened = await T.intake.openPdf(source, 'owner1234')
  const wrong = await T.intake.openPdf(source, 'nope').then(() => 'opened', (error) => error.reason)
  if (first !== 'permission' || empty !== 'permission' || wrong === 'opened' || opened.pageCount !== 2) throw new Error(`${first} ${empty}`)
})
await test('손상된 목차 복구, 잘린 파일·가짜 파일·빈 파일 거절', async () => {
  const fixed = await T.intake.openPdf(await load('damaged-xref.pdf'))
  const messages = []
  for (const name of ['damaged-truncated.pdf', 'fake.pdf', 'empty.pdf']) messages.push(await T.intake.openPdf(await load(name)).then(() => 'opened', (error) => error.message))
  if (fixed.pageCount !== 2 || messages.includes('opened')) throw new Error(JSON.stringify([fixed.pageCount, messages]))
  return `복구 ${fixed.pageCount}쪽 (${fixed.repaired ? '복구 사본 사용' : '뷰어가 바로 읽음'})`
})
await test('스캔·전자서명 문서 자동 구분과 안내', async () => {
  const scan = await T.intake.openPdf(await load('scan.pdf'))
  const signed = await T.intake.openPdf(await load('signed.pdf'))
  const plain = await T.intake.openPdf(await load('application.pdf'))
  if (scan.scannedPages !== 1 || signed.traits.signatures !== 1 || !signed.notices.some((item) => item.includes('전자서명')) || plain.notices.length !== 0) throw new Error(JSON.stringify([scan.scannedPages, signed.notices, plain.notices]))
})
await test('검증기가 실제 손상을 잡아냄', async () => {
  const source = await load('application.pdf')
  const pages = pagesOf(2)
  const want = await expected(source, pages, [])
  const statuses = []
  const other = (await T.edit.exportEditedPdf({ source, pages, overlays: [text({ text: '몰래 들어간 글자' })] })).bytes
  statuses.push((await T.verify.verifyPdf(source, other, want)).status)
  statuses.push((await T.verify.verifyPdf(source, (await T.ops.extractPdfPages(source, [0])).bytes, want)).status)
  statuses.push((await T.verify.verifyPdf(source, (await T.ops.rotatePdfPages(source, { 0: 90 })).bytes, want)).status)
  statuses.push((await T.verify.verifyPdf(source, source.slice(0, 700), want)).status)
  if (statuses.includes('pass')) throw new Error(statuses.join())
  return statuses.join()
})
await test('긴 표 칸이 여러 쪽으로 나뉨', async () => {
  const long = Array.from({ length: 120 }, (_, index) => `${index + 1}번째 줄 내용`).join('\n')
  const bytes = await T.generate.generatePdf([{ type: 'table', columns: ['항목', '내용'], widths: [1, 4], rows: [['경력', long]], firstColumnBold: true }], {})
  save['long-table.pdf'] = bytes
  const { text: body, pageCount } = await T.pdfjs.extractPdfText(bytes)
  if (pageCount < 2 || !body.replace(/\s/g, '').includes('120번째줄내용')) throw new Error(String(pageCount))
})

// ---------- 형식 변환 ----------
const targets = { 'plan.docx': ['pdf', 'hwpx', 'hwp', 'xlsx', 'txt'], 'budget.xlsx': ['pdf', 'docx', 'hwpx', 'csv', 'txt'], 'slides.pptx': ['pdf', 'docx', 'hwpx', 'txt'], 'application.pdf': ['hwpx', 'hwp', 'docx', 'xlsx', 'txt'], 'bank-statement.pdf': ['xlsx', 'docx'] }
for (const [file, formats] of Object.entries(targets)) for (const target of formats) {
  await test(`변환 ${file} → ${target}`, async ([name, target]) => {
    const result = await T.hub.convertDocument({ name, bytes: await load(name), target })
    for (const item of result.files) save[`${name.split('.').pop()}-${item.name}`] = item.bytes
    if (result.kept.ratio < 0.995) throw new Error(JSON.stringify(result.kept))
    return `글자 보존 ${(result.kept.ratio * 100).toFixed(1)}%`
  }, [file, target])
}
await test('HWP·HWPX 왕복: 표·병합 칸 유지', async () => {
  const bytes = await load('plan.docx')
  const counts = []
  let current = { name: 'plan.docx', bytes }
  for (const target of ['hwpx', 'hwp', 'docx']) {
    const [file] = (await T.hub.convertDocument({ ...current, target })).files
    current = { name: file.name, bytes: file.bytes }
  }
  const { blocks } = T.docx.parseDocx(current.bytes)
  counts.push(T.blocks.countBlocks(blocks))
  if (counts[0].tables !== 1 || counts[0].merged !== 2 || counts[0].images !== 1) throw new Error(JSON.stringify(counts))
  return JSON.stringify(counts[0])
})
await test('CSV: 앞자리 0, 쉼표, 따옴표, CP949', async () => {
  const cp949 = new Uint8Array([0xc7, 0xd7, 0xb8, 0xf1, 0x2c, 0xb0, 0xaa, 0x0a, 0x30, 0x30, 0x31, 0x32, 0x2c, 0x22, 0x31, 0x2c, 0x30, 0x30, 0x30, 0x22, 0x0a])
  const { files } = await T.hub.convertDocument({ name: '목록.csv', bytes: cp949, target: 'xlsx' })
  const { sheets } = T.sheet.parseXlsx(files[0].bytes)
  if (JSON.stringify(sheets[0].rows) !== JSON.stringify([['항목', '값'], ['0012', '1,000']])) throw new Error(JSON.stringify(sheets[0].rows))
  return JSON.stringify(sheets[0].rows)
})

// ---------- 대용량 ----------
if (existsSync('/tmp/doitgo-large.pdf')) {
  const extra = await serve(['/tmp'])
  await page.route('**/doitgo-large.pdf', (route) => route.fulfill({ body: readFileSync('/tmp/doitgo-large.pdf') }))
  await test('대용량 300쪽: 열기·편집·검증', async () => {
    const source = await load('doitgo-large.pdf')
    const marks = [performance.now()]
    const info = await T.intake.openPdf(source)
    marks.push(performance.now())
    const pages = pagesOf(info.pageCount)
    const overlays = [text({ pageId: 'p150', cy: 0.95 })]
    const { bytes } = await T.edit.exportEditedPdf({ source, pages, overlays })
    marks.push(performance.now())
    const report = await T.verify.verifyPdf(source, bytes, await expected(source, pages, overlays))
    marks.push(performance.now())
    if (report.status !== 'pass') throw new Error(JSON.stringify(report.items.filter((item) => item.status !== 'pass')))
    const took = marks.slice(1).map((mark, index) => `${((mark - marks[index]) / 1000).toFixed(1)}초`)
    return `${(source.length / 1e6).toFixed(1)}MB, 열기 ${took[0]} / 저장 ${took[1]} / 검증 ${took[2]} (${report.comparedPages}쪽 모양 비교)`
  })
  extra.close()
} else console.log('건너뜀  대용량 테스트 (python3 tests/make_fixtures.py --large 실행 필요)')

const failed = results.filter((item) => !item.ok)
console.log(`\n${engine} ${browser.version()}: ${results.length - failed.length}/${results.length} 통과`)
await browser.close()
server.close()
process.exit(failed.length > 0 ? 1 : 0)
