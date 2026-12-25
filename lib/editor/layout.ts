import { normalizePdfText, type TextMetrics } from '@/lib/pdf/fonts'
import { wrapText } from '@/lib/pdf/text'
import type { SignatureOverlay, TextOverlay } from './types'

/** 화면과 PDF가 함께 쓰는 줄 간격입니다. */
export const TEXT_LINE_HEIGHT = 1.35

export type OverlayBox = { left: number; top: number; width: number; height: number }
export type TextLayout = OverlayBox & {
  lines: { text: string; x: number }[]
  lineHeight: number
  /** 줄 상자 위쪽에서 글자 기준선까지의 거리 */
  baseline: number
}

/** 요소가 페이지 밖으로 나가 잘리지 않도록 시작 위치를 맞춥니다. */
function keepInside(start: number, inkStart: number, inkSize: number, limit: number): number {
  let shift = 0
  if (start + inkStart + inkSize > limit) shift = limit - (start + inkStart + inkSize)
  if (start + inkStart + shift < 0) shift = -(start + inkStart)
  return start + shift
}

/**
 * 텍스트 요소의 줄바꿈과 위치를 pt 단위로 계산합니다(왼쪽 위 기준).
 * 편집기 화면과 PDF 저장이 같은 결과를 쓰므로 보이는 그대로 저장됩니다.
 */
export function layoutText(
  overlay: TextOverlay,
  metrics: TextMetrics,
  page: { width: number; height: number },
): TextLayout {
  const size = overlay.fontSize
  const lineHeight = size * TEXT_LINE_HEIGHT
  const width = Math.min(overlay.widthPt, page.width)
  const measure = (value: string) => metrics.width(value, size)
  const texts = wrapText(normalizePdfText(overlay.text), width, measure)
  if (texts.length === 0) texts.push('')
  const lines = texts.map((text) => {
    const lineWidth = measure(text)
    return { text, lineWidth, x: overlay.align === 'center' ? (width - lineWidth) / 2 : 0 }
  })
  const height = lines.length * lineHeight
  const inkStart = Math.min(...lines.map((line) => line.x))
  const inkEnd = Math.max(...lines.map((line) => line.x + line.lineWidth))
  return {
    left: keepInside(overlay.cx * page.width - width / 2, inkStart, inkEnd - inkStart, page.width),
    top: keepInside(overlay.cy * page.height - height / 2, 0, height, page.height),
    width,
    height,
    lines: lines.map(({ text, x }) => ({ text, x })),
    lineHeight,
    baseline: metrics.baseline(size, lineHeight),
  }
}

export function layoutImage(
  overlay: SignatureOverlay,
  page: { width: number; height: number },
): OverlayBox {
  const aspect = Math.max(overlay.aspect, 0.05)
  const width = Math.min(overlay.widthPt, page.width, page.height * aspect)
  const height = width / aspect
  return {
    left: keepInside(overlay.cx * page.width - width / 2, 0, width, page.width),
    top: keepInside(overlay.cy * page.height - height / 2, 0, height, page.height),
    width,
    height,
  }
}
