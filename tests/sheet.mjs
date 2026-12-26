// Excel 편집 엔진 시험. 결과 파일은 tests/output/sheet/에 남고, tests/check_sheets.py가 다른 프로그램으로 다시 확인합니다.
import { mkdirSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'
import * as playwright from 'playwright'
import { serve } from './server.mjs'
const out = 'tests/output/sheet'
mkdirSync(`${out}/app`, { recursive: true })
await build({ entryPoints: ['tests/harness.ts'], bundle: true, format: 'esm', splitting: true, outdir: `${out}/app`, entryNames: 'harness', tsconfig: 'tsconfig.json', external: ['fs', 'path', 'crypto', 'module', 'url'], define: { 'process.env.NODE_ENV': '"production"', global: 'window' }, logLevel: 'error', jsx: 'automatic' })
writeFileSync(`${out}/app/index.html`, '<!doctype html><meta charset="utf-8"><script type="module" src="/harness.js"></script>')
const server = await serve([`${out}/app`, 'public', 'tests/fixtures'])
const browser = await playwright[process.env.BROWSER ?? 'chromium'].launch({ channel: process.env.CHANNEL || undefined })
const page = await browser.newPage({ locale: 'ko-KR' })
page.on('pageerror', (error) => console.log('페이지 오류', error.message))
await page.goto(`http://127.0.0.1:${server.port}/`)
await page.waitForFunction(() => window.T)
await page.evaluate(() => {
  window.open_ = async (name) => T.sheetSession.SheetSession.open(name, new Uint8Array(await (await fetch(`/${name}`)).arrayBuffer()))
  window.R = (text) => T.refs.parseRange(text)
  window.C = (text) => { const { row, column } = T.refs.parseCell(text); return [row, column] }
  window.eq = (actual, expected, label) => { const [a, b] = [JSON.stringify(actual), JSON.stringify(expected)]; if (a !== b) throw new Error(`${label}: ${a} ≠ ${b}`) }
  window.refused = (action, label) => { try { action() } catch (error) { return error.message } throw new Error(`막아야 할 작업이 됨: ${label}`) }
  window.save = {}
})
const results = []
async function test(name, body) {
  const start = Date.now()
  try {
    const value = await page.evaluate(body)
    const files = await page.evaluate(() => { const list = Object.entries(window.save).map(([name, bytes]) => { let text = ''; for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768)); return [name, btoa(text)] }); window.save = {}; return list })
    for (const [file, data] of files) writeFileSync(`${out}/${file}`, Buffer.from(data, 'base64'))
    results.push(true)
    console.log(`통과  ${name}  (${Date.now() - start}ms)${value ? `  ${typeof value === 'string' ? value : JSON.stringify(value)}` : ''}`)
  } catch (error) {
    results.push(false)
    console.log(`실패  ${name}\n      ${String(error.message).split('\n').slice(0, 4).join('\n      ')}`)
  }
}

await test('주소: 수식 안의 주소만 옮기고 문자열·함수·이름은 유지', () => {
  const { moveFormula, restructureFormula, renameInFormula } = T.refs
  eq(moveFormula('SUM(A1:$B$2)+LOG10(C3)&"A1"&세율+\'내 시트\'!D4', 1, 1), 'SUM(B2:$B$2)+LOG10(D4)&"A1"&세율+\'내 시트\'!E5', '이동')
  eq(moveFormula('A1', -1, 0), '#REF!', '밖으로 나감')
  const add = { axis: 'row', at: 2, count: 2, remove: false }
  eq(restructureFormula('SUM(F4:F11)+A2+요약!A9+3:4+C:C', '정산서', true, add), 'SUM(F6:F13)+A2+요약!A9+5:6+C:C', '줄 넣기')
  const cut = { axis: 'row', at: 3, count: 2, remove: true }
  eq(restructureFormula('SUM(F4:F11)+F4+F8', '정산서', true, cut), 'SUM(F4:F9)+#REF!+F6', '줄 지우기')
  eq(restructureFormula('정산서!B9+B9', '정산서', false, cut), '정산서!B7+B9', '다른 시트')
  eq(renameInFormula("정산서!A1+'다른 것'!A1", '정산서', '2027 정산'), "'2027 정산'!A1+'다른 것'!A1", '이름 바꾸기')
})
await test('입력 해석: 앞자리 0·전화번호·긴 번호는 글자, 쉼표·백분율·날짜는 숫자', () => {
  const p = (text) => { const r = T.cellInput.parseInput(text); return [r.type, r.value] }
  eq(['0012', '010-1234-5678', '1234567890123456', '1,234', '12.5%', '2026-12-25', '2026-02-30', "'5", '=A1+1', 'true', '-3', '1e5', '00', '0.5'].map(p),
    [['text', '0012'], ['text', '010-1234-5678'], ['text', '1234567890123456'], ['number', 1234], ['number', 0.125], ['number', 46381], ['text', '2026-02-30'], ['text', '5'], ['formula', 'A1+1'], ['boolean', true], ['number', -3], ['text', '1e5'], ['text', '00'], ['number', 0.5]], '해석')
})
for (const file of ['settlement.xlsx', 'settlement-calc.xlsx']) {
  await page.evaluate((name) => { window.FILE = name }, file)
  await test(`${file}: 고치지 않고 저장하면 원본과 같음`, async () => {
    const s = await open_(FILE)
    const before = s.book.paths.map((path) => [path, s.book.part(path)])
    const report = s.save()
    const again = T.workbook.XlsxBook.open(report.bytes)
    for (const [path, data] of before) { const next = again.part(path); if (!next || next.length !== data.length || next.some((v, i) => v !== data[i])) throw new Error(`${path} 달라짐`) }
    return `${before.length}개 부분 모두 같음, 불확실한 수식 ${s.calc.distrustedCount}개`
  })
  await test(`${file}: 셀 고치기 → 연결된 수식 다시 계산, 나머지는 원본 유지`, async () => {
    const s = await open_(FILE)
    const before = new Map(s.book.paths.map((path) => [path, s.book.part(path)]))
    s.type(...C('D4'), '10'); s.type(...C('C5'), '외부 강사료'); s.type(...C('A20'), '0005')
    eq([s.display(...C('F4')).text, s.display(...C('F12')).text], ['120,000원', '₩1,349,800'], '계산')
    const report = s.save(); window.save[`edit-${FILE}`] = report.bytes
    const again = await T.sheetSession.SheetSession.open('a.xlsx', report.bytes)
    eq([again.sheet.value(...C('F12')).value, again.sheet.value(...C('F14')).value, again.book.sheets[1].value(1, 1).value, again.sheet.value(...C('A20')).value], [1349800, 600000, 1349800, '0005'], '저장된 계산값')
    const changed = [...before].filter(([path, data]) => { const next = again.book.part(path); return !next || next.length !== data.length || next.some((v, i) => v !== data[i]) }).map(([path]) => path)
    if (changed.some((path) => /chart|drawing|theme|comments|styles/.test(path))) throw new Error(`바뀌면 안 되는 부분: ${changed}`)
    return { changed, kept: before.size - changed.length, notes: report.notes }
  })
  await test(`${file}: 병합·테두리·글꼴·숫자 형식은 고른 칸에만 적용`, async () => {
    const s = await open_(FILE)
    const other = JSON.stringify(s.book.style(s.sheet.styleId(...C('E5'))))
    s.format(R('E4:E4'), { format: '#,##0.00', bold: true, fill: 'FFFF00', color: 'FF0000', horizontal: 'center' })
    s.apply((sheet) => sheet.outline(R('A22:C24'), 'all')); s.apply((sheet) => sheet.outline(R('A22:C24'), 'outer', 'medium'))
    eq(refused(() => s.apply((sheet) => sheet.merge(R('E12:F13'))), '겹친 병합').length > 0, true, '겹친 병합')
    s.type(...C('A22'), '새 표'); s.apply((sheet) => sheet.merge(R('A22:C22'))); s.apply((sheet) => sheet.unmerge(R('A17:A17')))
    eq(JSON.stringify(s.book.style(s.sheet.styleId(...C('E5')))), other, '옆 칸 서식')
    const style = s.book.style(s.sheet.styleId(...C('E4')))
    eq([style.format, style.font.bold, style.fill, style.font.color, style.borders.left?.style], ['#,##0.00', true, 'FFFF00', 'FF0000', 'thin'], '서식')
    window.save[`format-${FILE}`] = s.save().bytes
  })
  await test(`${file}: 정렬(수식·서식 함께 이동)과 중복 제거`, async () => {
    const s = await open_(FILE)
    s.sort(R('A3:F11'), [{ column: 5, descending: true }])
    eq([4, 5, 6, 11].map((r) => [s.display(r - 1, 2).text, s.sheet.formula(r - 1, 5), s.value(r - 1, 5).value]), [['강사료', 'D4*E4', 600000], ['강사료', 'D5*E5', 300000], ['임차료', 'D6*E6', 250000], ['교통비', 'D11*E11', 5800]], '정렬')
    eq(s.value(...C('F12')).value, 1265800, '합계 유지')
    s.active = 2; eq(s.removeDuplicates(R('A1:C6'), [0]), 1, '중복')
    eq([s.sheet.value(4, 0).value, s.sheet.value(5, 0).type], ['0100', 'empty'], '중복 제거 뒤')
    s.active = 0; refused(() => s.sort(R('A3:F12'), [{ column: 0, descending: false }]), '병합 있는 정렬')
    window.save[`sort-${FILE}`] = s.save().bytes
  })
  await test(`${file}: 필터 적용·해제`, async () => {
    const s = await open_(FILE)
    eq(s.filterValues(R('A3:F11'), 2).length, 6, '값 목록')
    eq(s.filter(R('A3:F11'), new Map([[2, ['강사료']]])), 2, '남은 줄')
    window.save[`filter-${FILE}`] = s.save().bytes
    s.clearFilter(); eq([s.sheet.rowHeight(3).hidden, s.sheet.filter()], [false, null], '해제')
  })
  await test(`${file}: 줄 넣기·지우기, 칸 넣기: 수식·병합·조건부 서식·차트·인쇄 영역이 함께 이동`, async () => {
    const s = await open_(FILE)
    const total = s.value(...C('F12')).value
    s.restructure({ axis: 'row', at: 5, count: 2, remove: false })
    eq([s.sheet.formula(...C('F14')), s.value(...C('F14')).value, s.sheet.print().area, s.sheet.print().rowBreaks, s.book.sheets[1].formula(2, 1)], ['SUM(F4:F13)', total, 'A1:F20', [14], '정산서!$C$8'], '줄 넣기')
    s.type(...C('D6'), '2'); s.type(...C('E6'), '1000'); s.type(...C('F6'), '=D6*E6'); eq(s.value(...C('F14')).value, total + 2000, '새 줄 합계')
    s.restructure({ axis: 'column', at: 3, count: 1, remove: false }); eq([s.sheet.formula(...C('G14')), s.sheet.columnWidth(4), s.sheet.merges().map(T.refs.rangeName).includes('A14:F14')], ['SUM(G4:G13)', 8, true], '칸 넣기')
    window.save[`structure-${FILE}`] = s.save().bytes
    s.restructure({ axis: 'row', at: 5, count: 1, remove: true }); eq([s.sheet.formula(...C('G13')), s.value(...C('G13')).value], ['SUM(G4:G12)', total], '줄 지우기')
    s.undo(); s.undo(); s.undo(); s.undo(); s.undo(); s.undo(); eq([s.sheet.formula(...C('F12')), s.value(...C('F12')).value, s.sheet.print().area], ['SUM(F4:F11)', total, 'A1:F18'], '되돌리기')
  })
  await test(`${file}: 시트 추가·이름 바꾸기·지우기`, async () => {
    const s = await open_(FILE)
    s.apply((_, book) => book.renameSheet(book.sheets[0], '2026 정산')); eq([s.book.sheets[1].formula(1, 1), s.value(1, 1, s.book.sheets[1]).value], ["'2026 정산'!F12", 1265800], '이름')
    refused(() => s.apply((_, book) => book.removeSheet(book.sheets[0])), '쓰이는 시트 삭제'); refused(() => s.apply((_, book) => book.addSheet('요약')), '같은 이름'); refused(() => s.apply((_, book) => book.addSheet('a/b')), '금지 문자')
    s.apply((_, book) => { const sheet = book.addSheet('새 시트'); sheet.type(0, 0, '첫 칸'); sheet.type(1, 0, "='2026 정산'!F12*2") }); s.active = 3; eq(s.value(1, 0).value, 2531600, '새 시트 계산')
    s.apply((_, book) => book.removeSheet(book.sheets[2])); window.save[`sheets-${FILE}`] = s.save().bytes
    return s.book.sheets.map((sheet) => sheet.name).join(', ')
  })
  await test(`${file}: 다른 파일 자료 합치기(아래에 붙이기, 기준 열로 찾기)`, async () => {
    const s = await open_(FILE); s.active = 2
    const other = await open_('contacts.xlsx')
    eq(s.combine(R('A1:C6'), other, R('A1:D4'), 'lookup', { own: 0, other: 0 }), { rows: 2, columns: 3, unmatched: 3, repeated: 0 }, '찾기')
    eq([s.sheet.value(2, 3).value, s.display(2, 5).text, s.sheet.value(1, 3).type], ['010-1234-5678', '2024-05-01', 'empty'], '찾은 값')
    s.undo(); eq(s.combine(R('A1:C6'), other, R('A1:D4'), 'append').rows, 3, '붙이기'); eq([s.sheet.value(6, 0).value, s.sheet.value(6, 1).value, s.sheet.value(0, 3).value, s.sheet.value(6, 3).value], ['0007', '이두리', '연락처', '010-1234-5678'], '붙인 값')
    window.save[`combine-${FILE}`] = s.save().bytes
  })
  await test(`${file}: 인쇄 설정 유지와 변경, PDF·CSV 내보내기`, async () => {
    const s = await open_(FILE)
    const p = s.sheet.print(); eq([p.area, p.titleRows, p.landscape, p.fitWidth, p.rowBreaks, p.centered], ['A1:F18', '3:3', true, true, [12], true], '원본 설정')
    const pdf = await T.sheetPdf.sheetToPdf(s, [s.sheet], '정산서'); const text = (await T.pdfjs.extractPdfText(pdf.bytes)).text.replace(/\s+/g, ''); window.save[`print-${FILE}.pdf`] = pdf.bytes
    for (const part of ['2026년사업비정산서', '₩1,265,800', '2026-03-02', '1/2', '부가세']) if (!text.includes(part)) throw new Error(`PDF에 없음: ${part}`)
    const info = await T.pdfjs.getPdfPageInfo(pdf.bytes); eq([info.pageCount, Math.round(info.pages[0].width)], [2, 842], '쪽')
    s.apply((sheet) => sheet.setPrint({ area: 'A1:F12', landscape: false, titleRows: '1:3' })); eq([s.sheet.print().area, s.sheet.print().landscape, s.sheet.print().titleRows], ['A1:F12', false, '1:3'], '바꾼 설정'); window.save[`setup-${FILE}`] = s.save().bytes
    const csv = new TextDecoder().decode(s.csv()); window.save[`csv-${FILE}.csv`] = s.csv()
    if (!csv.includes('001,2026-03-02,사무용품,3,"12,000","36,000원"')) throw new Error(csv.slice(0, 200))
    return pdf.notes.join(' ')
  })
}
await test('함수 계산: 자주 쓰는 함수 40가지', async () => {
  const s = await T.sheetSession.SheetSession.open('f.csv', new TextEncoder().encode('이름,부서,점수\n가,총무,90\n나,기획,70\n다,총무,80\n라,회계,\n마,기획,70\n'))
  const cases = { 'MAX(C2:C6)': 90, 'MIN(C2:C6)': 70, 'AVERAGE(C2:C6)': 77.5, 'COUNT(C2:C6)': 4, 'COUNTA(A2:C6)': 14, 'COUNTBLANK(C2:C6)': 1, 'MEDIAN(C2:C6)': 75, 'LARGE(C2:C6,2)': 80, 'SMALL(C2:C6,1)': 70, 'RANK(C4,C2:C6)': 2, 'SUMIF(B2:B6,"총무",C2:C6)': 170, 'SUMIFS(C2:C6,B2:B6,"기획",C2:C6,">=70")': 140, 'COUNTIF(C2:C6,">=80")': 2, 'COUNTIFS(B2:B6,"총*",C2:C6,"<90")': 1, 'AVERAGEIFS(C2:C6,B2:B6,"기획")': 70, 'VLOOKUP("다",A2:C6,3,FALSE)': 80, 'INDEX(A2:A6,MATCH(80,C2:C6,0))': '다', 'XLOOKUP("나",A2:A6,C2:C6,"없음")': 70, 'XLOOKUP("하",A2:A6,C2:C6,"없음")': '없음', 'IFERROR(VLOOKUP("하",A2:C6,3,FALSE),"없음")': '없음', 'IF(AND(C2>80,C3<80),"예","아니오")': '예', 'IFS(C2>95,"A",C2>85,"B")': 'B', 'LEN("가나다")': 3, 'LEFT("총무과",2)': '총무', 'MID("2026-12-25",6,2)': '12', 'SUBSTITUTE("010-1234","-","")': '0101234', 'TEXTJOIN(",",TRUE,A2:A4)': '가,나,다', 'CONCATENATE(A2,"님")': '가님', 'A2&B2': '가총무', 'ROUND(1234.567,1)': 1234.6, 'ROUNDDOWN(1239,-1)': 1230, 'INT(-1.5)': -2, 'MOD(10,3)': 1, 'SUMPRODUCT(C2:C3,C2:C3)': 13000, 'YEAR(46381)': 2026, 'MONTH(46381)': 12, 'EOMONTH(46381,0)': 46387, 'DATE(2026,12,25)': 46381, 'TEXT(1234.5,"#,##0")': '1,235', 'STDEV(C2:C6)': 9.574271077563381, '1/0': '#DIV/0!', 'NA()': '#N/A' }
  const bad = []
  Object.entries(cases).forEach(([formula, expected], index) => { s.type(20 + index, 5, `=${formula}`); const got = s.value(20 + index, 5); const same = typeof expected === 'number' ? Math.abs(Number(got.value) - expected) < 1e-9 : got.value === expected; if (!same || !got.trusted) bad.push(`${formula} = ${got.value} (${expected}) ${got.trusted}`) })
  s.type(19, 5, '=SUMPRODUCT((B2:B6="총무")*1)'); eq([s.value(19, 5).trusted, s.display(19, 5).text], [false, 'Excel에서 계산'], '계산할 수 없는 수식은 표시')
  window.save['functions.xlsx'] = s.save().bytes
  if (bad.length) throw new Error(bad.join(' | '))
  return `${Object.keys(cases).length}개`
})
await test('CSV 열기: 앞자리 0·수식 모양 글자 보존 후 XLSX 저장', async () => {
  const s = await T.sheetSession.SheetSession.open('명단.csv', new TextEncoder().encode('사번,금액,비고\n0012,"1,000",=1+1\n0003,2000,"줄\n바꿈"\n'))
  eq([s.sheet.value(1, 0).value, s.sheet.value(1, 1).value, s.sheet.value(1, 2).value, s.sheet.formula(1, 2), s.sheet.value(2, 2).value], ['0012', 1000, '=1+1', null, '줄\n바꿈'], '값'); window.save['from-csv.xlsx'] = s.save().bytes
})
await test('많은 자료: 20,000줄 열기·정렬·저장', async () => {
  const line = Array.from({ length: 20000 }, (_, i) => `${String((i * 7919) % 20000).padStart(6, '0')},이름${i},${(i * 37) % 1000}`).join('\n')
  let t = performance.now(); const time = () => { const v = Math.round(performance.now() - t); t = performance.now(); return v }
  const s = await T.sheetSession.SheetSession.open('big.csv', new TextEncoder().encode(`번호,이름,점수\n${line}`)); const opened = time()
  s.sort(R('A1:C20001'), [{ column: 0, descending: false }]); const sorted = time(); eq([s.sheet.value(1, 0).value, s.sheet.value(20000, 0).value], ['000000', '019999'], '정렬')
  s.type(0, 3, '=SUM(C2:C20001)'); const typed = time(); const report = s.save(); return `열기 ${opened}ms, 정렬 ${sorted}ms, 입력 ${typed}ms, 저장·검증 ${time()}ms, ${Math.round(report.bytes.length / 1024)}KB`
})
await browser.close(); server.close()
console.log(`\n${results.filter(Boolean).length}/${results.length} 통과`)
process.exit(results.every(Boolean) ? 0 : 1)
