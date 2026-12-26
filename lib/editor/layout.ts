import { normalizeText, type TextMeasurer } from '@/lib/pdf/fonts'
import { layoutText } from '@/lib/pdf/text-layout'
import { TEXT_LINE_HEIGHT, type Overlay } from './types'

type Size = { width: number; height: number }

/** 요소가 페이지 밖으로 나가 잘리지 않도록 옮길 거리를 구합니다. 페이지보다 크면 왼쪽 위에 맞춥니다. */
function shiftInside(start: number, size: number, limit: number): number {
  if (start < 0) return -start
  if (start + size <= limit) return 0
  return Math.max(-start, limit - start - size)
}

/**
 * 편집 요소의 가운데 위치(0~1). 편집 화면과 PDF 저장이 함께 써서 보이는 그대로 저장됩니다.
 * 원본 글자를 고친 요소와 기울인 요소는 자리를 옮기지 않습니다.
 */
export function placeInside(overlay: Overlay, page: Size, measurer: TextMeasurer | null): { cx: number; cy: number } {
  const place = { cx: overlay.cx, cy: overlay.cy }
  if (overlay.turn || (overlay.type !== 'text' && overlay.type !== 'signature')) return place
  let [left, width, height] = [overlay.cx * page.width - overlay.widthPt / 2, overlay.widthPt, 0]
  if (overlay.type === 'text') {
    if (overlay.replaces || !measurer) return place
    const size = overlay.fontSize
    const widths = layoutText(normalizeText(overlay.text), overlay.widthPt, (value) => measurer.widthOfTextAtSize(value, size)).map((line) => measurer.widthOfTextAtSize(line, size))
    height = widths.length * size * TEXT_LINE_HEIGHT
    // 상자가 아니라 실제 글자가 있는 부분만 안에 들어오면 됩니다.
    const longest = Math.max(...widths)
    left += overlay.align === 'center' ? (width - longest) / 2 : overlay.align === 'right' ? width - longest : 0
    width = longest
  } else height = overlay.widthPt / Math.max(overlay.aspect, 0.05)
  return {
    cx: overlay.cx + shiftInside(left, width, page.width) / page.width,
    cy: overlay.cy + shiftInside(overlay.cy * page.height - height / 2, height, page.height) / page.height,
  }
}
