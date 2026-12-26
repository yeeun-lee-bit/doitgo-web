import type { PDFDocumentProxy, PDFPageProxy, PDFWorker } from 'pdfjs-dist'
import { getLocale, tr } from '@/lib/i18n'
import { MAX_CANVAS_PIXELS, makeCanvas, releaseCanvas } from './render'

type PdfjsModule = typeof import('pdfjs-dist')

let pdfjsPromise: Promise<PdfjsModule> | null = null

export async function getPdfjs(): Promise<PdfjsModule> {
  if (typeof window === 'undefined') {
    throw new Error(tr("PDF 기능은 브라우저에서만 사용할 수 있습니다."))
  }
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist/legacy/build/pdf.mjs')
      .then((module) => {
        // 주소에 버전을 붙여 라이브러리를 올릴 때 이전 작업자 파일이 캐시에서 쓰이지 않게 합니다.
        module.GlobalWorkerOptions.workerSrc = `/pdf.worker.min.mjs?v=${module.version}`
        return module
      })
      .catch((error) => {
        pdfjsPromise = null
        throw error
      })
  }
  return pdfjsPromise
}

let sharedWorker: PDFWorker | null = null

/** 작업자(약 1.3MB)를 문서마다 새로 띄우지 않고 하나를 함께 씁니다. */
function getWorker(pdfjs: PdfjsModule): PDFWorker {
  if (!sharedWorker || sharedWorker.destroyed) sharedWorker = pdfjs.PDFWorker.create({})
  return sharedWorker
}

/** PDF 처리기와 작업자를 미리 준비해 첫 미리보기를 앞당깁니다. */
export function preloadPdfjs(): void {
  getPdfjs().then(getWorker).catch(() => {})
}

const LOAD_OPTIONS = {
  cMapUrl: '/pdfjs/cmaps/',
  cMapPacked: true,
  standardFontDataUrl: '/pdfjs/standard_fonts/',
  wasmUrl: '/pdfjs/wasm/',
  isEvalSupported: false,
} as const

export async function loadPdfDocument(data: ArrayBuffer | Uint8Array, options: { stableImages?: boolean } = {}): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfjs()
  const copy = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data.slice(0))
  // 원본·저장본의 모양 비교에는 브라우저별 이미지 디코더/오프스크린 캔버스 경로를 섞지 않습니다.
  // 일반 미리보기의 빠른 디코딩은 그대로 둡니다.
  const imageOptions = options.stableImages ? { isImageDecoderSupported: false, isOffscreenCanvasSupported: false } : {}
  const task = pdfjs.getDocument({ data: copy, worker: getWorker(pdfjs), ...LOAD_OPTIONS, ...imageOptions })
  return task.promise
}

export async function destroyPdfDocument(doc: PDFDocumentProxy | null | undefined): Promise<void> {
  if (!doc) return
  try {
    await doc.loadingTask.destroy()
  } catch {
    try {
      await doc.cleanup()
    } catch {
      // The document is already released.
    }
  }
}

/** 열 수는 있지만 편집이 제한된 PDF인지 확인합니다. 이런 파일은 저장 단계에서 실패하므로 먼저 안내합니다. */
export async function isEditRestricted(doc: PDFDocumentProxy): Promise<boolean> {
  const { info } = await doc.getMetadata()
  return Boolean((info as { EncryptFilterName?: string | null }).EncryptFilterName)
}

export function restrictedMessage(): string {
  return tr("암호화(편집 제한)된 PDF는 수정할 수 없습니다. 제한을 해제한 파일을 사용해 주세요.")
}

/** 화면에 보여 주려고 직접 쓴 문구인지 확인합니다. */
function isOwnMessage(message: string): boolean {
  return getLocale() === 'ko' ? /[가-힣]/.test(message) : !/^(?:Failed to parse|Expected|Cannot read|Invalid|undefined|No PDF header|The input)/i.test(message)
}

export function isPasswordError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: string }).name === 'PasswordException'
  )
}

export function describePdfError(error: unknown): string {
  const name =
    typeof error === 'object' && error !== null && 'name' in error
      ? (error as { name?: string }).name
      : undefined
  if (name === 'PasswordException') {
    return tr("암호로 보호된 PDF입니다. 비밀번호를 해제한 파일로 다시 시도해 주세요.")
  }
  if (error instanceof Error && /is encrypted/i.test(error.message)) {
    return restrictedMessage()
  }
  if (name === 'InvalidPDFException') {
    return tr("올바른 PDF 파일이 아니거나 파일이 손상되었습니다.")
  }
  if (error instanceof Error && error.message && isOwnMessage(error.message)) return error.message
  return tr("PDF를 처리하는 중 문제가 발생했습니다.")
}

/** PDF 좌표의 사각형을 화면 좌표 [왼쪽, 위, 오른쪽, 아래]로 바꿉니다. */
export function toViewRect(viewport: { convertToViewportPoint(x: number, y: number): number[] }, rect: number[]): [number, number, number, number] {
  const [x0, y0] = viewport.convertToViewportPoint(rect[0], rect[1])
  const [x1, y1] = viewport.convertToViewportPoint(rect[2], rect[3])
  return [Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)]
}

export type PageRenderResult = {
  cssWidth: number
  cssHeight: number
  width: number
  height: number
  rotation: number
}

export function getPageSize(
  page: PDFPageProxy,
  rotation?: number,
): { width: number; height: number; rotation: number } {
  const nextRotation = rotation ?? page.rotate ?? 0
  const viewport = page.getViewport({ scale: 1, rotation: nextRotation })
  return { width: viewport.width, height: viewport.height, rotation: nextRotation }
}

/**
 * 다른 캔버스에 먼저 그린 뒤 한 번에 옮깁니다. 확대·축소를 빠르게 반복해도
 * 이전 그리기와 섞이거나 화면이 비지 않습니다.
 */
export async function renderPdfPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  options: { width?: number; scale?: number; rotation?: number; maxPixelRatio?: number; signal?: AbortSignal },
): Promise<PageRenderResult> {
  const rotation = options.rotation ?? page.rotate ?? 0
  const base = page.getViewport({ scale: 1, rotation })
  const scale = options.width ? options.width / base.width : (options.scale ?? 1)
  const cssWidth = base.width * scale
  const cssHeight = base.height * scale
  // 기기 배율을 곱한 크기가 캔버스 한계를 넘으면 배율을 낮춥니다. 넘으면 iOS에서 빈 화면이 됩니다.
  const ratio = Math.min(
    options.maxPixelRatio ?? 2,
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    Math.sqrt(MAX_CANVAS_PIXELS / (cssWidth * cssHeight)),
  )
  const [buffer, context] = makeCanvas(cssWidth * ratio, cssHeight * ratio)
  const task = page.render({ canvas: null, canvasContext: context, viewport: page.getViewport({ scale: scale * ratio, rotation }) })
  const cancel = () => task.cancel()
  options.signal?.addEventListener('abort', cancel)
  try {
    await task.promise
    if (options.signal?.aborted) throw new DOMException('aborted', 'AbortError')
    canvas.width = buffer.width
    canvas.height = buffer.height
    canvas.style.width = `${cssWidth}px`
    canvas.style.height = `${cssHeight}px`
    canvas.getContext('2d')?.drawImage(buffer, 0, 0)
  } finally {
    options.signal?.removeEventListener('abort', cancel)
    releaseCanvas(buffer)
  }
  return { cssWidth, cssHeight, width: base.width, height: base.height, rotation }
}

function joinTextItems(items: { str?: string; hasEOL?: boolean }[]): string {
  let output = ''
  for (const item of items) {
    const str = item.str ?? ''
    if (!str) {
      if (item.hasEOL) output += '\n'
      continue
    }
    output += str
    if (item.hasEOL) output += '\n'
  }
  return output
}

export type PdfTextResult = {
  pageCount: number
  pages: string[]
  text: string
}

export async function extractPdfText(data: ArrayBuffer | Uint8Array): Promise<PdfTextResult> {
  const doc = await loadPdfDocument(data)
  try {
    const pages: string[] = []
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number)
      const content = await page.getTextContent()
      const items = content.items.flatMap((item) => {
        const candidate = item as { str?: unknown; hasEOL?: unknown }
        return typeof candidate.str === 'string'
          ? [{ str: candidate.str, hasEOL: candidate.hasEOL === true }]
          : []
      })
      pages.push(joinTextItems(items))
    }
    return { pageCount: doc.numPages, pages, text: pages.join('\n\n') }
  } finally {
    await destroyPdfDocument(doc)
  }
}

export type PdfPageInfo = {
  pageCount: number
  pages: { width: number; height: number; rotation: number; originalWidth: number; originalHeight: number }[]
}

export async function getPdfPageInfo(data: ArrayBuffer | Uint8Array): Promise<PdfPageInfo> {
  const doc = await loadPdfDocument(data)
  try {
    const pages: PdfPageInfo['pages'] = []
    for (let number = 1; number <= doc.numPages; number += 1) {
      const page = await doc.getPage(number)
      const size = getPageSize(page)
      const original = page.getViewport({ scale: 1, rotation: 0 })
      pages.push({
        width: size.width,
        height: size.height,
        rotation: size.rotation,
        originalWidth: original.width,
        originalHeight: original.height,
      })
    }
    return { pageCount: doc.numPages, pages }
  } finally {
    await destroyPdfDocument(doc)
  }
}

export async function renderPdfPagesToPng(
  data: ArrayBuffer | Uint8Array,
  options: { pages?: number[]; dpi?: number; onProgress?: (done: number, total: number) => void },
): Promise<{ pageNumber: number; blob: Blob }[]> {
  const doc = await loadPdfDocument(data)
  const dpi = options.dpi ?? 150
  const scale = dpi / 72
  try {
    const targets =
      options.pages && options.pages.length > 0
        ? options.pages.filter((n) => n >= 1 && n <= doc.numPages)
        : Array.from({ length: doc.numPages }, (_, index) => index + 1)
    const results: { pageNumber: number; blob: Blob }[] = []
    for (let index = 0; index < targets.length; index += 1) {
      const pageNumber = targets[index]
      const page = await doc.getPage(pageNumber)
      const natural = page.getViewport({ scale: 1 })
      // 브라우저 캔버스 한계(약 1,600만 화소)를 넘으면 해상도를 낮춥니다.
      const limit = Math.sqrt(16_000_000 / (natural.width * natural.height))
      const viewport = page.getViewport({ scale: Math.min(scale, limit) })
      const canvas = document.createElement('canvas')
      const ratio = 1
      canvas.width = Math.max(1, Math.round(viewport.width * ratio))
      canvas.height = Math.max(1, Math.round(viewport.height * ratio))
      const context = canvas.getContext('2d')
      if (!context) throw new Error(tr("캔버스를 초기화할 수 없습니다."))
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      await page.render({ canvas: null, canvasContext: context, viewport }).promise
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result)
          else reject(new Error(tr("이미지를 만들 수 없습니다.")))
        }, 'image/png')
      })
      results.push({ pageNumber, blob })
      options.onProgress?.(index + 1, targets.length)
    }
    return results
  } finally {
    await destroyPdfDocument(doc)
  }
}
