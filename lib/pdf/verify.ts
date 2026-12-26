import type { PDFDocumentProxy } from 'pdfjs-dist'
import { destroyPdfDocument, loadPdfDocument } from './pdfjs'
import { checkStructure } from './qpdf'
import { releaseCanvas, renderPage } from './render'
import { normalizeText } from './fonts'
import { tr } from '@/lib/i18n'

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'skip'
export type CheckItem = { id: string; label: string; status: CheckStatus; detail: string }

/** 달라져도 되는 영역. 표시되는 페이지 기준 0~1 비율 */
export type AllowedArea = { left: number; top: number; right: number; bottom: number }

export type ExpectedPage = {
  /** 원본 페이지 번호. 빈 페이지는 null */
  sourceIndex: number | null
  /** 추가 회전 */
  rotation: number
  width: number
  height: number
  allowed: AllowedArea[]
  /** 저장본에서 읽을 수 있어야 하는 새 글자 */
  added: string[]
  /** 의도적으로 지운 원본 글자 */
  removed: string[]
  /** 이미지로 바꾼 페이지(마스킹) */
  redacted: boolean
}

export type VerifyReport = {
  status: 'pass' | 'warn' | 'fail'
  items: CheckItem[]
  comparedPages: number
  totalPages: number
}

const squash = (text: string) => normalizeText(text).replace(/\s+/g, '')

async function pageText(doc: PDFDocumentProxy, number: number): Promise<string> {
  const page = await doc.getPage(number)
  const content = await page.getTextContent()
  return squash(content.items.map((item) => ('str' in item ? item.str : '')).join(''))
}

function countCharacters(text: string): Map<string, number> {
  const counts = new Map<string, number>()
  for (const char of text) counts.set(char, (counts.get(char) ?? 0) + 1)
  return counts
}

/** 두 화면에서 눈에 띄게 다른 화소의 비율. 허용 영역은 제외합니다. */
export function differenceRatio(before: ImageData, after: ImageData, allowed: AllowedArea[]): number {
  const { width, height } = before
  const mask = new Uint8Array(width * height)
  const pad = Math.ceil(width * 0.008) + 1
  for (const area of allowed) {
    const left = Math.max(0, Math.floor(area.left * width) - pad)
    const right = Math.min(width, Math.ceil(area.right * width) + pad)
    const top = Math.max(0, Math.floor(area.top * height) - pad)
    const bottom = Math.min(height, Math.ceil(area.bottom * height) + pad)
    for (let y = top; y < bottom; y += 1) mask.fill(1, y * width + left, y * width + right)
  }
  let different = 0
  let compared = 0
  for (let index = 0; index < mask.length; index += 1) {
    if (mask[index]) continue
    compared += 1
    const offset = index * 4
    const gap =
      Math.abs(before.data[offset] - after.data[offset]) +
      Math.abs(before.data[offset + 1] - after.data[offset + 1]) +
      Math.abs(before.data[offset + 2] - after.data[offset + 2])
    if (gap > 120) different += 1
  }
  return compared === 0 ? 0 : different / compared
}

const MAX_COMPARED = 24

/** 저장본을 다시 열어 구조·페이지·글자·모양을 원본과 비교합니다. */
export async function verifyPdf(
  source: Uint8Array, output: Uint8Array, expected: ExpectedPage[], options: { watermark?: boolean } = {},
): Promise<VerifyReport> {
  const items: CheckItem[] = []
  let comparedPages = 0
  const add = (id: string, label: string, status: CheckStatus, detail: string) => items.push({ id, label, status, detail })
  const finish = (): VerifyReport => ({
    status: items.some((item) => item.status === 'fail') ? 'fail' : items.some((item) => item.status === 'warn') ? 'warn' : 'pass',
    items, comparedPages, totalPages: expected.length,
  })

  try {
    const structure = await checkStructure(output)
    if (structure.code === 0) add('structure', tr("파일 구조"), 'pass', tr("qpdf 구조 검사에서 오류가 없습니다."))
    else if (structure.code === 3) add('structure', tr("파일 구조"), 'warn', tr("열리지만 표준과 다른 부분이 있습니다. 원본에 있던 문제일 수 있습니다."))
    else add('structure', tr("파일 구조"), 'fail', tr("구조 검사에서 오류가 발견됐습니다."))
  } catch {
    add('structure', tr("파일 구조"), 'skip', tr("구조 검사 도구를 불러오지 못해 건너뛰었습니다."))
  }

  let after: PDFDocumentProxy | null = null
  let before: PDFDocumentProxy | null = null
  try {
    after = await loadPdfDocument(output)
  } catch {
    add('reopen', tr("다시 열기"), 'fail', tr("저장한 파일을 다시 열지 못했습니다."))
    return finish()
  }
  try {
    before = await loadPdfDocument(source)
    if (after.numPages !== expected.length) {
      add('reopen', tr("다시 열기"), 'fail', tr("페이지 수가 다릅니다: 예상 {0}쪽, 저장본 {1}쪽", [expected.length, after.numPages]))
      return finish()
    }
    add('reopen', tr("다시 열기"), 'pass', tr("저장본을 다시 열어 {0}쪽을 모두 확인했습니다.", [after.numPages]))

    // 페이지 크기는 전체, 글자와 모양은 고친 페이지를 먼저 확인합니다.
    const wrongSize: number[] = []
    const changed: number[] = []
    const untouched: number[] = []
    for (let index = 0; index < expected.length; index += 1) {
      const page = await after.getPage(index + 1)
      const view = page.getViewport({ scale: 1 })
      if (Math.abs(view.width - expected[index].width) > 0.6 || Math.abs(view.height - expected[index].height) > 0.6) wrongSize.push(index + 1)
      const item = expected[index]
      if (item.allowed.length > 0 || item.added.length > 0 || item.removed.length > 0 || item.redacted) changed.push(index)
      else untouched.push(index)
      page.cleanup()
    }
    add(
      'size', tr("페이지 크기·방향"), wrongSize.length > 0 ? 'fail' : 'pass',
      wrongSize.length > 0 ? tr("크기가 달라진 페이지: {0}", [wrongSize.slice(0, 8).join(', ')]) : tr("모든 페이지의 크기와 방향이 같습니다."),
    )

    const room = Math.max(4, MAX_COMPARED - changed.length)
    const step = Math.max(1, untouched.length / room)
    const sample = [
      ...changed.slice(0, MAX_COMPARED * 2),
      ...Array.from({ length: Math.min(room, untouched.length) }, (_, index) => untouched[Math.floor(index * step)]),
    ].sort((a, b) => a - b)

    const lost: number[] = []
    const notReadable: string[] = []
    const stillThere: string[] = []
    const leaked: number[] = []
    const moved: { page: number; ratio: number }[] = []
    for (const index of sample) {
      const item = expected[index]
      const text = await pageText(after, index + 1)
      if (item.redacted) {
        if (text.length > 0) leaked.push(index + 1)
        continue
      }
      const counts = countCharacters(text)
      const original = item.sourceIndex === null ? '' : await pageText(before, item.sourceIndex + 1)
      const needed = countCharacters(original)
      for (const char of squash(item.removed.join(''))) needed.set(char, (needed.get(char) ?? 0) - 1)
      for (const char of squash(item.added.join(''))) needed.set(char, (needed.get(char) ?? 0) + 1)
      let shortage = 0
      for (const [char, count] of needed) shortage += Math.max(0, count - (counts.get(char) ?? 0))
      if (shortage > 0) lost.push(index + 1)
      for (const line of item.added) if (line.trim() && !text.includes(squash(line))) notReadable.push(line)
      let surplus = 0
      for (const [char, count] of counts) surplus += Math.max(0, count - Math.max(0, needed.get(char) ?? 0))
      if (item.removed.length > 0 && surplus > 0) stillThere.push(...item.removed)

      if (options.watermark || item.sourceIndex === null) continue
      const width = 640
      const first = await before.getPage(item.sourceIndex + 1)
      const rotation = ((first.rotate + item.rotation) % 360 + 360) % 360
      const viewport = first.getViewport({ scale: 1, rotation })
      const scale = width / viewport.width
      const { canvas: afterCanvas, context: afterContext } = await renderPage(after, index + 1, { width })
      const beforeCanvas = document.createElement('canvas')
      beforeCanvas.width = afterCanvas.width
      beforeCanvas.height = afterCanvas.height
      const beforeContext = beforeCanvas.getContext('2d', { willReadFrequently: true })!
      beforeContext.fillStyle = '#ffffff'
      beforeContext.fillRect(0, 0, beforeCanvas.width, beforeCanvas.height)
      await first.render({ canvas: null, canvasContext: beforeContext, viewport: first.getViewport({ scale, rotation }) }).promise
      const ratio = differenceRatio(
        beforeContext.getImageData(0, 0, beforeCanvas.width, beforeCanvas.height),
        afterContext.getImageData(0, 0, afterCanvas.width, afterCanvas.height),
        item.allowed,
      )
      releaseCanvas(beforeCanvas)
      releaseCanvas(afterCanvas)
      first.cleanup()
      comparedPages += 1
      if (ratio > 0.0006) moved.push({ page: index + 1, ratio })
    }

    if (lost.length > 0) add('text', tr("원본 글자 보존"), 'fail', tr("글자가 줄어든 페이지: {0}", [lost.slice(0, 8).join(', ')]))
    else add('text', tr("원본 글자 보존"), 'pass', tr("확인한 {0}쪽에서 사라진 글자가 없습니다.", [sample.length]))
    if (expected.some((item) => item.added.length > 0)) {
      add(
        'added', tr("추가한 글자"), notReadable.length > 0 ? 'warn' : 'pass',
        notReadable.length > 0
          ? tr("검색·복사가 되지 않을 수 있는 글자: {0}", [notReadable[0].slice(0, 30)])
          : tr("추가한 글자를 저장본에서 그대로 읽을 수 있습니다."),
      )
    }
    if (expected.some((item) => item.removed.length > 0)) {
      add(
        'removed', tr("고친 본문"), stillThere.length > 0 ? 'fail' : 'pass',
        stillThere.length > 0 ? tr("지운 글자가 파일에 남아 있습니다: {0}", [stillThere[0].slice(0, 30)]) : tr("고치기 전 글자가 파일에 남아 있지 않습니다."),
      )
    }
    if (expected.some((item) => item.redacted)) {
      add(
        'redacted', tr("개인정보 가림"), leaked.length > 0 ? 'fail' : 'pass',
        leaked.length > 0 ? tr("가린 페이지에서 글자가 추출됩니다: {0}", [leaked.join(', ')]) : tr("가린 페이지에서 추출되는 글자가 없습니다."),
      )
    }
    if (options.watermark) add('visual', tr("모양 비교"), 'skip', tr("워터마크가 전체 페이지에 겹쳐 모양은 자동 비교하지 않았습니다. 미리보기로 확인해 주세요."))
    else {
      const worst = moved.sort((a, b) => b.ratio - a.ratio)[0]
      add(
        'visual', tr("모양 비교"), !worst ? 'pass' : worst.ratio > 0.01 ? 'fail' : 'warn',
        worst
          ? tr("편집하지 않은 부분이 {0}쪽에서 {1}% 달라졌습니다. 미리보기로 확인해 주세요.", [worst.page, (worst.ratio * 100).toFixed(2)])
          : tr("{0}쪽 중 {1}쪽을 비교했고 편집하지 않은 부분은 같습니다.", [expected.length, comparedPages]),
      )
    }
    return finish()
  } catch (error) {
    add('compare', tr("원본과 비교"), 'warn', error instanceof Error ? error.message : tr("비교를 끝내지 못했습니다."))
    return finish()
  } finally {
    await destroyPdfDocument(before)
    await destroyPdfDocument(after)
  }
}
