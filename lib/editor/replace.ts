import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { TextStyle } from '@/lib/pdf/content'
import { inspectTextSpan } from '@/lib/pdf/content'
import { loadForEdit } from '@/lib/pdf/document'
import { loadMeasurer } from '@/lib/pdf/fonts'
import { renderPdfPage } from '@/lib/pdf/pdfjs'
import { releaseCanvas } from '@/lib/pdf/render'
import { uid } from '@/lib/format'
import { readSegments, type TextSegment } from './segments'
import { TEXT_BASELINE, TEXT_LINE_HEIGHT, type EditorPage, type Overlay, type PageMeta, type TextOverlay } from './types'

/** 글자 상자 안에서 가장 많은 색을 배경색으로 봅니다(편집 화면 표시용). */
export function sampleBackground(canvas: HTMLCanvasElement | null, box: TextSegment['box']): string {
  try {
    const context = canvas?.getContext('2d')
    if (!canvas || !context || canvas.width === 0) return '#ffffff'
    const counts = new Map<string, number>()
    const { data } = context.getImageData(
      Math.max(0, Math.floor(box.left * canvas.width)), Math.max(0, Math.floor(box.top * canvas.height)),
      Math.max(1, Math.floor(box.width * canvas.width)), Math.max(1, Math.floor(box.height * canvas.height)),
    )
    for (let index = 0; index < data.length; index += 16) {
      const key = `rgb(${data[index]},${data[index + 1]},${data[index + 2]})`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '#ffffff'
  } catch {
    return '#ffffff'
  }
}

/** 원본 글자 한 줄을 고칠 수 있는 요소로 바꿉니다. 위치·크기·굵기·색을 원본에 맞춥니다. */
export async function toReplacement(
  segment: TextSegment, style: TextStyle, page: EditorPage, size: { width: number; height: number }, background: string, nextText = segment.text,
): Promise<TextOverlay> {
  const weight = style.bold ? 'bold' : 'regular'
  const measurer = await loadMeasurer(segment.text + nextText, style.family, weight)
  const natural = measurer.widthOfTextAtSize(segment.text, segment.size)
  const upright = segment.turn === 0
  const original = segment.turn % 180 === 0 ? segment.box.width * size.width : segment.box.height * size.height
  // 대체 글꼴의 폭이 다르면 원래 폭에 가깝게 크기를 조금만(±8%) 맞춥니다.
  const fontSize = Math.round(segment.size * Math.min(1.08, Math.max(0.92, original / Math.max(natural, 0.1))) * 100) / 100
  const widthPt = Math.max(24, measurer.widthOfTextAtSize(nextText, fontSize) + fontSize * 0.6)
  const { box } = segment
  return {
    id: uid('ov'), type: 'text', pageId: page.id,
    cx: upright ? box.left + widthPt / 2 / size.width : box.left + box.width / 2,
    // 새 글자의 기준선을 원본 기준선에 맞춥니다.
    cy: upright ? box.top + box.height * (0.92 / 1.16) - ((TEXT_BASELINE - TEXT_LINE_HEIGHT / 2) * fontSize) / size.height : box.top + box.height / 2,
    widthPt, fontSize, bold: style.bold, family: style.family, color: 'ink', align: 'left', text: nextText, turn: segment.turn || undefined,
    customColor: style.color ? `#${style.color.map((value) => Math.round(Math.min(1, Math.max(0, value)) * 255).toString(16).padStart(2, '0')).join('')}` : undefined,
    replaces: { text: segment.text, span: segment.span, cover: { ...box, color: background } },
  }
}

export const segmentKey = (span: { x: number; y: number }) => `${span.x},${span.y}`

export function replacedKeys(overlays: Overlay[], pageId: string): Set<string> {
  return new Set(overlays.flatMap((overlay) => (overlay.type === 'text' && overlay.pageId === pageId && overlay.replaces ? [segmentKey(overlay.replaces.span)] : [])))
}

export type FindMatch = { page: EditorPage; pageNumber: number; segment: TextSegment }

const escapePattern = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const findPattern = (query: string, matchCase: boolean) => new RegExp(escapePattern(query.normalize('NFC')), matchCase ? 'g' : 'gi')

/** 원본 본문에서 찾습니다. 한 줄 안에 있는 글자만 찾습니다. */
export async function findInDocument(
  pdfDoc: PDFDocumentProxy, pages: EditorPage[], meta: Record<number, PageMeta>, overlays: Overlay[], query: string, matchCase: boolean,
): Promise<FindMatch[]> {
  if (!query.trim()) return []
  const pattern = findPattern(query, matchCase)
  const matches: FindMatch[] = []
  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index]
    if (page.blank) continue
    const taken = replacedKeys(overlays, page.id)
    for (const segment of await readSegments(pdfDoc, page.sourceIndex + 1, (meta[page.sourceIndex].rotate + page.rotation) % 360)) {
      pattern.lastIndex = 0
      if (!taken.has(segmentKey(segment.span)) && pattern.test(segment.text.normalize('NFC'))) matches.push({ page, pageNumber: index + 1, segment })
    }
  }
  return matches
}

export async function buildReplacements(
  pdfDoc: PDFDocumentProxy, sourceBytes: Uint8Array, meta: Record<number, PageMeta>, matches: FindMatch[], query: string, replacement: string, matchCase: boolean,
): Promise<{ overlays: TextOverlay[]; skipped: number }> {
  const doc = await loadForEdit(sourceBytes)
  const overlays: TextOverlay[] = []
  let skipped = 0
  const canvases = new Map<string, HTMLCanvasElement>()
  for (const { page, segment } of matches) {
    const style = inspectTextSpan(doc, doc.getPage(page.sourceIndex), segment.span)
    if (!style) {
      skipped += 1
      continue
    }
    const info = meta[page.sourceIndex]
    const rotation = (info.rotate + page.rotation) % 360
    const size = rotation % 180 === 0 ? { width: info.width, height: info.height } : { width: info.height, height: info.width }
    if (!canvases.has(page.id)) {
      const canvas = document.createElement('canvas')
      await renderPdfPage(await pdfDoc.getPage(page.sourceIndex + 1), canvas, { width: 900, rotation, maxPixelRatio: 1 })
      canvases.set(page.id, canvas)
    }
    const next = segment.text.normalize('NFC').replace(findPattern(query, matchCase), () => replacement)
    overlays.push(await toReplacement(segment, style, page, size, sampleBackground(canvases.get(page.id)!, segment.box), next))
  }
  canvases.forEach(releaseCanvas)
  return { overlays, skipped }
}
