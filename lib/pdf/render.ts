import type { PDFDocumentProxy } from 'pdfjs-dist'
import { tr } from '@/lib/i18n'

/** iOS Safari를 포함한 브라우저의 캔버스 한계(약 1,670만 화소)보다 조금 작게 잡습니다. */
export const MAX_CANVAS_PIXELS = 16_000_000

export function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(width))
  canvas.height = Math.max(1, Math.round(height))
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error(tr("캔버스를 초기화할 수 없습니다."))
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  return [canvas, context]
}

/** iOS는 쓰지 않는 캔버스의 메모리를 늦게 돌려받으므로 크기를 0으로 줄여 바로 비웁니다. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

export async function renderPage(
  doc: PDFDocumentProxy, pageNumber: number, options: { scale?: number; width?: number; rotation?: number },
): Promise<{ canvas: HTMLCanvasElement; context: CanvasRenderingContext2D; scale: number }> {
  const page = await doc.getPage(pageNumber)
  const rotation = options.rotation ?? page.rotate
  const natural = page.getViewport({ scale: 1, rotation })
  const wanted = options.width ? options.width / natural.width : (options.scale ?? 1)
  const scale = Math.min(wanted, Math.sqrt(MAX_CANVAS_PIXELS / (natural.width * natural.height)))
  const viewport = page.getViewport({ scale, rotation })
  const [canvas, context] = makeCanvas(viewport.width, viewport.height)
  await page.render({ canvas: null, canvasContext: context, viewport }).promise
  page.cleanup()
  return { canvas, context, scale }
}

export async function canvasToBytes(canvas: HTMLCanvasElement, type: 'image/jpeg' | 'image/png', quality?: number): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
  if (!blob) throw new Error(tr("이미지를 만들 수 없습니다."))
  return new Uint8Array(await blob.arrayBuffer())
}
