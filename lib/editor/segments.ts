import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { TextSpan } from '@/lib/pdf/content'

/** 화면에서 한 줄로 이어진 원본 글자 묶음 */
export type TextSegment = {
  text: string
  span: TextSpan
  size: number
  /** 표시 페이지 기준 비율 */
  box: { left: number; top: number; width: number; height: number }
  /** 화면에서 글자가 기울어진 각도(시계 방향, 0이면 바로 읽힘) */
  turn: number
}

/** PDF는 한 줄을 여러 조각으로 저장하는 일이 많아, 같은 줄에서 붙어 있는 조각을 하나로 묶습니다. */
export async function readSegments(doc: PDFDocumentProxy, pageNumber: number, rotation: number): Promise<TextSegment[]> {
  const page = await doc.getPage(pageNumber)
  const viewport = page.getViewport({ scale: 1, rotation })
  const content = await page.getTextContent()
  type Piece = { text: string; x: number; y: number; ux: number; uy: number; width: number; size: number }
  const groups: Piece[][] = []
  for (const item of content.items) {
    if (!('str' in item) || !item.str) continue
    const [a, b, c, d, x, y] = item.transform as number[]
    const length = Math.hypot(a, b)
    if (length === 0) continue
    const piece: Piece = { text: item.str, x, y, ux: a / length, uy: b / length, width: item.width, size: Math.hypot(c, d) }
    const group = groups[groups.length - 1]
    const last = group?.[group.length - 1]
    if (last) {
      const [dx, dy] = [piece.x - last.x, piece.y - last.y]
      const gap = dx * last.ux + dy * last.uy - last.width
      const drop = Math.abs(dx * last.uy - dy * last.ux)
      if (Math.abs(last.ux - piece.ux) < 0.01 && drop < last.size * 0.1 && gap > -last.size * 0.3 && gap < last.size * 0.75 && Math.abs(last.size - piece.size) < 0.6) {
        group.push(piece)
        continue
      }
    }
    groups.push([piece])
  }
  return groups.flatMap((group): TextSegment[] => {
    while (group.length > 0 && !group[group.length - 1].text.trim()) group.pop()
    while (group.length > 0 && !group[0].text.trim()) group.shift()
    if (group.length === 0) return []
    let text = ''
    group.forEach((piece, index) => {
      const last = group[index - 1]
      if (last && !/\s$/.test(text) && !/^\s/.test(piece.text)) {
        const gap = (piece.x - last.x) * last.ux + (piece.y - last.y) * last.uy - last.width
        if (gap > last.size * 0.15) text += ' '
      }
      text += piece.text
    })
    const [first, last] = [group[0], group[group.length - 1]]
    const span = { x: first.x, y: first.y, endX: last.x + last.ux * last.width, endY: last.y + last.uy * last.width }
    const { size, ux, uy } = first
    // 기준선 아래로 0.24, 위로 0.92만큼을 글자 상자로 봅니다.
    const corners = [[span.x, span.y], [span.endX, span.endY]].flatMap(([x, y]) => [
      viewport.convertToViewportPoint(x + uy * size * 0.24, y - ux * size * 0.24),
      viewport.convertToViewportPoint(x - uy * size * 0.92, y + ux * size * 0.92),
    ])
    const [x0, x1] = [Math.min(...corners.map((point) => point[0])), Math.max(...corners.map((point) => point[0]))]
    const [y0, y1] = [Math.min(...corners.map((point) => point[1])), Math.max(...corners.map((point) => point[1]))]
    const [startX, startY] = viewport.convertToViewportPoint(span.x, span.y)
    const [endX, endY] = viewport.convertToViewportPoint(span.endX, span.endY)
    return [{
      text: text.trim(), span, size: size * (page.userUnit || 1),
      box: { left: x0 / viewport.width, top: y0 / viewport.height, width: (x1 - x0) / viewport.width, height: (y1 - y0) / viewport.height },
      turn: (Math.round((Math.atan2(endY - startY, endX - startX) * 180) / Math.PI) + 360) % 360,
    }]
  })
}
