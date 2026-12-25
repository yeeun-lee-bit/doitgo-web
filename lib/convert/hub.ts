import { PDFDocument } from 'pdf-lib'
import type { HwpDocument } from '@rhwp/core'
import { createHwp, loadHwpEngine, openHwp } from '@/lib/hwp/engine'
import { SvgPdfWriter } from '@/lib/pdf/svg'
import { extractPdfText } from '@/lib/pdf/pdfjs'
import { normalizeText } from '@/lib/pdf/fonts'
import { blocksToHtml, blocksToText, countBlocks, type Block, type ParsedDocument } from './blocks'
import { parseDocx, writeDocx } from './docx'
import { parseHwpx } from './hwpx'
import { parsePdf } from './pdf-blocks'
import { parsePptx } from './pptx'
import { decodeText, documentToSheets, parseCsv, parseXlsx, sheetsToDocument, writeCsv, writeXlsx, type Workbook } from './sheet'
import { baseName, fileExtension, sanitizeFilename } from '@/lib/format'
import { tr } from '@/lib/i18n'

export type SourceFormat = 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'hwp' | 'hwpx' | 'txt' | 'csv'
export type TargetFormat = 'pdf' | 'docx' | 'xlsx' | 'hwpx' | 'hwp' | 'txt' | 'csv'

/** high: 배치까지 유지, medium: 내용·표 구조 유지, low: 글 위주 */
export type Fidelity = 'high' | 'medium' | 'low'

export const CONVERSIONS: Record<SourceFormat, Partial<Record<TargetFormat, Fidelity>>> = {
  hwp: { pdf: 'high', hwpx: 'high', docx: 'medium', xlsx: 'low', txt: 'low' },
  hwpx: { pdf: 'high', hwp: 'high', docx: 'medium', xlsx: 'low', txt: 'low' },
  pdf: { hwpx: 'high', hwp: 'high', docx: 'medium', xlsx: 'low', txt: 'low' },
  docx: { pdf: 'medium', hwpx: 'medium', hwp: 'medium', xlsx: 'low', txt: 'low' },
  xlsx: { pdf: 'high', hwpx: 'medium', docx: 'medium', csv: 'low', txt: 'low' },
  pptx: { pdf: 'low', docx: 'low', hwpx: 'low', txt: 'low' },
  csv: { xlsx: 'medium', pdf: 'medium', hwpx: 'medium', docx: 'medium', txt: 'low' },
  txt: { pdf: 'medium', docx: 'medium', hwpx: 'medium', hwp: 'medium' },
}

export const MIME: Record<TargetFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  hwpx: 'application/hwp+zip',
  hwp: 'application/x-hwp',
  txt: 'text/plain;charset=utf-8',
  csv: 'text/csv;charset=utf-8',
}

export const sourceMime = (source: SourceFormat): string =>
  source === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : MIME[source]

export type ConvertedFile = { name: string; bytes: Uint8Array; mime: string; pageCount?: number }

export type ConversionResult = {
  files: ConvertedFile[]
  warnings: string[]
  /** 결과를 다시 열어 원본 글자가 얼마나 남았는지 센 값 */
  kept: { source: number; result: number; ratio: number }
}

export function detectSource(name: string, bytes: Uint8Array): SourceFormat | null {
  const extension = fileExtension(name)
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) return 'pdf'
  if (zip && (['docx', 'xlsx', 'pptx', 'hwpx'] as string[]).includes(extension)) return extension as SourceFormat
  if ((ole || !zip) && extension === 'hwp') return 'hwp'
  if (zip && extension === 'hwp') return 'hwpx'
  if (extension === 'csv' || extension === 'tsv') return 'csv'
  if (extension === 'txt' || extension === 'md') return 'txt'
  if (ole && ['docx', 'xlsx', 'pptx'].includes(extension)) return extension as SourceFormat
  return null
}

const characters = (text: string) => normalizeText(text).replace(/\s+/g, '')

function compareText(source: string, result: string) {
  const counts = new Map<string, number>()
  const [from, to] = [characters(source), characters(result)]
  for (const char of to) counts.set(char, (counts.get(char) ?? 0) + 1)
  let kept = 0
  for (const char of from) {
    const left = counts.get(char) ?? 0
    if (left > 0) {
      kept += 1
      counts.set(char, left - 1)
    }
  }
  const total = [...from].length
  return { source: total, result: kept, ratio: total === 0 ? 1 : kept / total }
}

/** 한글 문서를 화면 배치 그대로 PDF로 만듭니다. */
export async function hwpToPdf(
  doc: HwpDocument, title: string, onProgress?: (done: number, total: number) => void,
): Promise<{ bytes: Uint8Array; pageCount: number; warnings: string[] }> {
  const pdf = await PDFDocument.create()
  const writer = new SvgPdfWriter(pdf)
  const pageCount = doc.pageCount()
  for (let index = 0; index < pageCount; index += 1) writer.add(doc.renderPageSvg(index))
  await writer.finish(onProgress)
  pdf.setTitle(title)
  pdf.setCreator('DOITGO')
  pdf.setProducer('DOITGO')
  const warnings: string[] = []
  const info = JSON.parse(doc.getDocumentInfo()) as { fontsUsed?: string[] }
  const fonts = (info.fontsUsed ?? []).filter((font) => !/pretendard|nanum ?myeongjo|나눔명조/i.test(font))
  if (fonts.length > 0) warnings.push(tr("문서에 쓰인 글꼴({0})이 없어 비슷한 무료 글꼴로 바꿔 그렸습니다. 글자 모양이 원본과 다릅니다.", [fonts.slice(0, 4).join(', ')]))
  if (writer.missing.size > 0) warnings.push(tr("그릴 수 없는 글자가 {0}종 있습니다: {1}", [writer.missing.size, [...writer.missing].slice(0, 10).join(' ')]))
  return { bytes: await pdf.save(), pageCount, warnings }
}

/** 공통 모델을 한글 문서로 배치합니다. PDF로 내보낼 때도 이 배치를 씁니다. */
async function documentToHwp(parsed: ParsedDocument, warnings: string[]): Promise<HwpDocument> {
  const doc = await createHwp()
  if (parsed.page) {
    const { width, height, margin } = parsed.page
    const landscape = width > height
    const unit = (value: number) => Math.round(value * 100)
    const base = JSON.parse(doc.getPageDef(0)) as Record<string, unknown>
    doc.setPageDef(0, JSON.stringify({
      ...base, width: unit(landscape ? height : width), height: unit(landscape ? width : height), landscape,
      marginLeft: unit(margin), marginRight: unit(margin), marginTop: unit(Math.max(28, margin * 0.7)), marginBottom: unit(Math.max(28, margin * 0.7)), marginHeader: 1400, marginFooter: 1400,
    }))
  }
  // 쪽 나눔을 기준으로 나눠 붙입니다.
  const groups: Block[][] = [[]]
  for (const block of parsed.blocks) if (block.type === 'break') groups.push([])
  else groups[groups.length - 1].push(block)
  const pageGroups = groups.filter((group, index) => group.length > 0 || index === 0)
  let failedImages = 0
  const drawable = (blocks: Block[]): Block[] =>
    blocks.flatMap((block): Block[] => {
      if (block.type === 'image' && !/png|jpeg|gif|bmp/.test(block.mime)) {
        failedImages += 1
        return []
      }
      return [block]
    })
  const starts: number[] = []
  pageGroups.forEach((group, index) => {
    const html = blocksToHtml(drawable(group))
    if (!html) return
    let last = doc.getParagraphCount(0) - 1
    if (index > 0) {
      doc.splitParagraph(0, last, doc.getParagraphLength(0, last))
      last = doc.getParagraphCount(0) - 1
      starts.push(last)
    }
    const outcome = JSON.parse(doc.pasteHtml(0, last, doc.getParagraphLength(0, last), html)) as { ok?: boolean }
    if (!outcome.ok) throw new Error(tr("문서를 배치하지 못했습니다."))
  })
  // 붙여 넣은 뒤에 쪽을 나눠야 나눔 표시가 지워지지 않습니다. 뒤에서부터 넣어 번호가 밀리지 않게 합니다.
  for (const start of starts.reverse()) doc.insertPageBreak(0, start, 0)
  if (failedImages > 0) warnings.push(tr("지원하지 않는 형식의 그림 {0}개를 뺐습니다.", [failedImages]))
  return doc
}

const textToDocument = (text: string): ParsedDocument => ({
  blocks: text.replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n').flatMap((line): Block[] => [
    ...(line.includes('\f') ? [{ type: 'break' } as const] : []),
    { type: 'p', runs: line.replace(/\f/g, '') ? [{ text: line.replace(/\f/g, '') }] : [] },
  ]),
  warnings: [],
})

export type ConvertInput = { name: string; bytes: Uint8Array; target: TargetFormat; password?: string; onProgress?: (label: string) => void }

export async function convertDocument({ name, bytes, target, password, onProgress }: ConvertInput): Promise<ConversionResult> {
  const source = detectSource(name, bytes)
  if (!source) throw new Error(tr("지원하지 않는 형식이거나 확장자와 내용이 다른 파일입니다."))
  const fidelity = CONVERSIONS[source][target]
  if (!fidelity) throw new Error(tr("{0}에서 {1}(으)로 바꾸는 변환은 지원하지 않습니다.", [source.toUpperCase(), target.toUpperCase()]))
  const title = baseName(name)
  const base = sanitizeFilename(title)
  const warnings: string[] = []
  let sourceText = ''
  const progress = (done: number, total: number) => onProgress?.(tr("{0} / {1}쪽 처리 중", [done, total]))
  const file = (output: Uint8Array, extra: Partial<ConvertedFile> = {}): ConvertedFile => ({ name: `${base}.${target}`, bytes: output, mime: MIME[target], ...extra })

  const finish = async (files: ConvertedFile[]): Promise<ConversionResult> => {
    onProgress?.(tr("결과를 다시 열어 확인하는 중"))
    const texts: string[] = []
    for (const item of files) texts.push(await readBack(item.bytes, target))
    const kept = compareText(sourceText, texts.join('\n'))
    if (kept.ratio < 0.995) warnings.unshift(tr("원본 글자 {0}자 중 {1}자만 결과에서 확인됩니다. 빠진 내용이 있는지 꼭 확인해 주세요.", [kept.source, kept.result]))
    return { files, warnings: [...new Set(warnings)], kept }
  }

  onProgress?.(tr("문서를 읽는 중"))
  let parsed: ParsedDocument
  let book: Workbook | null = null

  if (source === 'hwp' || source === 'hwpx') {
    const doc = await openHwp(bytes, password)
    try {
      parsed = parseHwpx(doc.exportHwpx())
      sourceText = blocksToText(parsed.blocks)
      if (target === 'pdf') {
        const result = await hwpToPdf(doc, title, progress)
        warnings.push(...result.warnings)
        return await finish([file(result.bytes, { pageCount: result.pageCount })])
      }
      if (target === 'hwpx' || target === 'hwp') {
        const exported = target === 'hwpx' ? doc.exportHwpx() : doc.exportHwp()
        warnings.push(tr("공개 엔진으로 저장한 파일입니다. 제출 전에 한컴오피스나 한컴독스에서 열어 확인해 주세요."))
        return await finish([file(exported)])
      }
    } finally {
      doc.free()
    }
  } else if (source === 'pdf') {
    if (target === 'hwpx' || target === 'hwp') {
      const { HwpDocument: Doc } = await loadHwpEngine()
      sourceText = (await extractPdfText(bytes)).text
      if (!characters(sourceText)) throw new Error(tr("글자가 없는 스캔 PDF입니다. 먼저 문자 인식(OCR)을 실행한 뒤 변환해 주세요."))
      let doc: HwpDocument
      try {
        doc = Doc.importPdf(bytes, { layout: 'fidelity', resourceProfile: 'standard', ...(password ? { password } : {}) })
      } catch (error) {
        const code = String((error as Error)?.message ?? error)
        throw new Error(/RESOURCE_LIMIT/.test(code) ? tr("문서가 너무 커서 한 번에 바꿀 수 없습니다. 페이지를 나눈 뒤 다시 시도해 주세요.") : tr("이 PDF의 일부 표현은 한글 문서로 옮길 수 없습니다."))
      }
      try {
        warnings.push(
          tr("보이는 배치를 우선해 글상자와 선으로 옮겼습니다. 표처럼 보여도 한글의 표 기능으로는 편집되지 않습니다."),
          tr("공개 엔진으로 저장한 파일입니다. 제출 전에 한컴오피스나 한컴독스에서 열어 확인해 주세요."),
        )
        return await finish([file(target === 'hwpx' ? doc.exportHwpx() : doc.exportHwp())])
      } finally {
        doc.free()
      }
    }
    if (target === 'txt') {
      sourceText = (await extractPdfText(bytes)).text
      if (!characters(sourceText)) throw new Error(tr("글자가 없는 스캔 PDF입니다. 먼저 문자 인식(OCR)을 실행한 뒤 변환해 주세요."))
      return finish([file(new TextEncoder().encode(`${sourceText.replace(/\n{3,}/g, '\n\n').trim()}\n`))])
    }
    parsed = await parsePdf(bytes, progress)
    sourceText = (await extractPdfText(bytes)).text
  } else if (source === 'docx') parsed = parseDocx(bytes)
  else if (source === 'pptx') parsed = parsePptx(bytes)
  else if (source === 'xlsx') {
    book = parseXlsx(bytes)
    parsed = sheetsToDocument(book)
  } else {
    const { text, encoding } = decodeText(bytes)
    if (encoding !== 'UTF-8') warnings.push(tr("{0}(으)로 저장된 글자를 읽어 옮겼습니다.", [encoding]))
    if (text.includes('\ufffd')) warnings.push(tr("읽을 수 없는 글자가 있습니다. 원본의 문자 인코딩을 확인해 주세요."))
    if (source === 'csv') {
      const rows = parseCsv(text)
      const width = Math.max(1, ...rows.map((row) => row.length))
      book = { sheets: [{ name: title, rows: rows.map((row) => Array.from({ length: width }, (_, index) => row[index] ?? '')), merges: [] }], warnings: [] }
      parsed = sheetsToDocument(book)
    } else parsed = textToDocument(text)
  }

  sourceText ||= blocksToText(parsed.blocks)
  warnings.push(...parsed.warnings)
  if (source === 'docx' && target !== 'txt') warnings.push(tr("쪽 여백, 줄 간격, 글꼴은 새로 배치해 원본과 쪽수가 다를 수 있습니다."))

  if (target === 'txt') return finish([file(new TextEncoder().encode(`${blocksToText(parsed.blocks)}\n`))])
  if (source === 'xlsx' && target === 'pdf') {
    // 인쇄 영역, 용지 방향, 테두리, 반복 줄까지 지켜 옮깁니다.
    const [{ SheetSession }, { sheetToPdf }] = await Promise.all([import('@/lib/sheet/session'), import('@/lib/sheet/pdf')])
    const session = await SheetSession.open(name, bytes)
    const sheets = session.book.sheets.filter((sheet) => !sheet.hidden)
    const result = await sheetToPdf(session, sheets, title)
    warnings.length = 0
    warnings.push(...result.notes)
    if (sheets.some((sheet) => sheet.print().area)) warnings.push(tr("Excel에 정해 둔 인쇄 영역만 옮겼습니다."))
    // 인쇄 영역 밖의 글자는 빠지는 것이 맞으므로 인쇄 범위만 견줍니다.
    sourceText = result.text
    return finish([file(result.bytes, { pageCount: result.pageCount })])
  }
  if (target === 'docx') return finish([file(writeDocx(parsed, title))])
  if (target === 'xlsx') {
    if (!book && countBlocks(parsed.blocks).tables === 0) warnings.push(tr("표를 찾지 못해 본문을 한 줄에 한 행씩 옮겼습니다."))
    return finish([file(writeXlsx(book ? book.sheets : documentToSheets(parsed)))])
  }
  if (target === 'csv') {
    const { sheets } = book!
    sourceText = sheets.flatMap((sheet) => sheet.rows.flat()).join('')
    return finish(sheets.map((sheet) => ({ name: sheets.length > 1 ? `${base}-${sanitizeFilename(sheet.name)}.csv` : `${base}.csv`, bytes: writeCsv(sheet.rows), mime: MIME.csv })))
  }

  onProgress?.(tr("문서를 배치하는 중"))
  const doc = await documentToHwp(parsed, warnings)
  try {
    if (target === 'pdf') {
      const result = await hwpToPdf(doc, title, progress)
      warnings.push(...result.warnings.filter((item) => !item.includes('함초롬')))
      return await finish([file(result.bytes, { pageCount: result.pageCount })])
    }
    warnings.push(tr("공개 엔진으로 저장한 파일입니다. 제출 전에 한컴오피스나 한컴독스에서 열어 확인해 주세요."))
    return await finish([file(target === 'hwpx' ? doc.exportHwpx() : doc.exportHwp())])
  } finally {
    doc.free()
  }
}

/** 만든 파일을 실제로 다시 열어 글자를 읽습니다. */
async function readBack(bytes: Uint8Array, format: TargetFormat): Promise<string> {
  if (format === 'pdf') return (await extractPdfText(bytes)).text
  if (format === 'docx') return blocksToText(parseDocx(bytes).blocks)
  if (format === 'xlsx') return parseXlsx(bytes).sheets.flatMap((sheet) => sheet.rows.map((row) => row.join('\t'))).join('\n')
  if (format === 'txt' || format === 'csv') return new TextDecoder().decode(bytes)
  const doc = await openHwp(bytes)
  try {
    return blocksToText(parseHwpx(doc.exportHwpx()).blocks)
  } finally {
    doc.free()
  }
}
