import { embedTextFont, normalizeText } from './fonts'
import { displaySize, getPageBox, loadForEdit, removeUnusedObjects, stampEdited } from './document'
import { drawInDisplaySpace, drawInvisible, isolateContent } from './edit'
import { destroyPdfDocument, loadPdfDocument } from './pdfjs'
import { releaseCanvas, renderPage } from './render'
import { hasPacked } from '@/lib/fetch-packed'
import { tr } from '@/lib/i18n'

export type OcrLanguage = 'kor+eng' | 'eng'
type Word = { text: string; confidence: number; bbox: { x0: number; y0: number; x1: number; y1: number } }
type Line = { words: Word[]; bbox: Word['bbox'] }

export type OcrResult = {
  bytes: Uint8Array
  text: string
  recognizedPages: number
  skippedPages: number
  /** 0~100. 엔진이 스스로 매긴 확신도이며 실제 정확도가 아닙니다. */
  confidence: number
}

/** 기기 안에서 글자를 인식하고, 원래 모양 위에 보이지 않는 글자층을 얹습니다. */
export async function makeSearchable(
  input: Uint8Array,
  options: { language: OcrLanguage; signal?: AbortSignal; onProgress?: (page: number, total: number) => void },
): Promise<OcrResult> {
  const module = await import('tesseract.js')
  // 번들 방식에 따라 기본 내보내기 안에 들어 있을 수 있습니다.
  const { createWorker, OEM, PSM } = (module as unknown as { default?: typeof module }).default ?? module
  const doc = await loadForEdit(input)
  const view = await loadPdfDocument(input)
  const worker = await createWorker(options.language.split('+'), OEM.LSTM_ONLY, {
    workerPath: '/engines/tesseract/worker.min.js',
    corePath: '/engines/tesseract',
    langPath: '/engines/tesseract',
    workerBlobURL: false,
    // Android 앱에는 압축이 풀린 자료가 들어 있습니다(lib/fetch-packed.ts).
    gzip: await hasPacked(`/engines/tesseract/${options.language.split('+')[0]}.traineddata.gz`),
  })
  // 자동 영역 분석(PSM 3)은 표를 세로쓰기로 오인하는 일이 있어, 한 단으로 읽고 결과가 나쁘면 흩어진 글자 방식으로 다시 읽습니다.
  const read = async (canvas: HTMLCanvasElement): Promise<Line[]> => {
    let best: { lines: Line[]; score: number } = { lines: [], score: -1 }
    for (const mode of [PSM.SINGLE_COLUMN, PSM.SPARSE_TEXT]) {
      await worker.setParameters({ tessedit_pageseg_mode: mode, user_defined_dpi: '300' })
      const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false })
      const lines = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines as Line[]))
      const words = lines.flatMap((line) => line.words)
      const score = words.length > 0 ? words.reduce((sum, word) => sum + word.confidence, 0) / words.length : 0
      if (score > best.score) best = { lines, score }
      if (best.score >= 60) break
    }
    return best.lines
  }
  const recognized: { pageIndex: number; lines: Line[]; scale: number }[] = []
  let skippedPages = 0
  try {
    for (let index = 0; index < view.numPages; index += 1) {
      if (options.signal?.aborted) throw new Error(tr("문자 인식을 취소했습니다."))
      options.onProgress?.(index + 1, view.numPages)
      const page = await view.getPage(index + 1)
      const content = await page.getTextContent()
      const characters = content.items.reduce((sum, item) => sum + ('str' in item ? item.str.trim().length : 0), 0)
      // 이미 글자가 있는 페이지에 덧씌우면 검색 결과가 두 번씩 나옵니다.
      if (characters >= 8) {
        skippedPages += 1
        continue
      }
      const { canvas, scale } = await renderPage(view, index + 1, { scale: 300 / 72 })
      const lines = await read(canvas)
      releaseCanvas(canvas)
      recognized.push({ pageIndex: index, lines, scale })
    }
  } finally {
    await worker.terminate()
    await destroyPdfDocument(view)
  }

  const usable = (word: Word) => word.confidence >= 30 && normalizeText(word.text).trim() !== ''
  const allText = recognized.flatMap(({ lines }) => lines.flatMap((line) => line.words.filter(usable).map((word) => word.text))).join('')
  const font = await embedTextFont(doc, allText)
  const pageTexts: string[] = []
  let confidence = 0
  let words = 0
  for (const { pageIndex, lines, scale } of recognized) {
    const page = doc.getPage(pageIndex)
    const box = getPageBox(page)
    const { height } = displaySize(box)
    isolateContent(page)
    const output: string[] = []
    drawInDisplaySpace(page, box, () =>
      drawInvisible(page, () => {
        for (const line of lines) {
          const good = line.words.filter(usable)
          if (good.length === 0) continue
          output.push(good.map((word) => normalizeText(word.text)).join(' '))
          const lineHeight = (line.bbox.y1 - line.bbox.y0) / scale
          for (const word of good) {
            const text = normalizeText(word.text)
            const width = (word.bbox.x1 - word.bbox.x0) / scale
            // 글자층의 폭을 이미지 속 단어의 폭에 맞춰 선택 영역이 겹쳐 보이게 합니다.
            const size = Math.max(2, Math.min(lineHeight * 1.4, width / Math.max(font.widthOfTextAtSize(text, 1), 0.01)))
            font.draw(page, `${text} `, { x: word.bbox.x0 / scale, y: height - line.bbox.y1 / scale + lineHeight * 0.18, size })
            confidence += word.confidence
            words += 1
          }
        }
      }),
    )
    pageTexts.push(output.join('\n'))
  }
  stampEdited(doc)
  await doc.flush()
  removeUnusedObjects(doc)
  return {
    bytes: recognized.length > 0 ? await doc.save({ updateFieldAppearances: false }) : input,
    text: pageTexts.join('\n\n'),
    recognizedPages: recognized.length,
    skippedPages,
    confidence: words > 0 ? Math.round(confidence / words) : 0,
  }
}
