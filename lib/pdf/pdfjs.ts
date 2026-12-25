import type { PDFDocumentProxy, PDFPageProxy, PDFWorker } from 'pdfjs-dist'
import { getLocale, tr } from '@/lib/i18n'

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

const LOAD_OPTIONS = {
  cMapUrl: '/pdfjs/cmaps/',
  cMapPacked: true,
  standardFontDataUrl: '/pdfjs/standard_fonts/',
  wasmUrl: '/pdfjs/wasm/',
  isEvalSupported: false,
} as const

export async function loadPdfDocument(data: ArrayBuffer | Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfjs()
  const copy = data instanceof Uint8Array ? new Uint8Array(data) : new Uint8Array(data.slice(0))
  const task = pdfjs.getDocument({ data: copy, worker: getWorker(pdfjs), ...LOAD_OPTIONS })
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

export function isPasswordError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    (error as { name?: string }).name === 'PasswordException'
  )
}

/** 화면에 보여 주려고 직접 쓴 문구인지 확인합니다. */
function isOwnMessage(message: string): boolean {
  return getLocale() === 'ko' ? /[가-힣]/.test(message) : !/^(?:Failed to parse|Expected|Cannot read|Invalid|undefined|No PDF header|The input)/i.test(message)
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
  // 한글로 작성한 안내 문구는 그대로, 라이브러리의 영어 오류는 알기 쉬운 문구로 바꿉니다.
  if (error instanceof Error && error.message && isOwnMessage(error.message)) return error.message
  return tr("PDF를 처리하는 중 문제가 발생했습니다.")
}

const MAX_CANVAS_PIXELS = 16_000_000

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

export async function renderPdfPage(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  options: {
    width?: number
    scale?: number
    rotation?: number
    maxPixelRatio?: number
    signal?: AbortSignal
  },
): Promise<PageRenderResult> {
  const rotation = options.rotation ?? page.rotate ?? 0
  const base = page.getViewport({ scale: 1, rotation })
  const scale = options.width ? options.width / base.width : (options.scale ?? 1)
  const cssWidth = base.width * scale
  const cssHeight = base.height * scale
  const ratio = Math.min(
    options.maxPixelRatio ?? 2,
    typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    // iPhone Safari는 약 1,600만 화소를 넘는 캔버스를 빈 화면으로 그립니다.
    Math.sqrt(MAX_CANVAS_PIXELS / Math.max(1, cssWidth * cssHeight)),
  )
  const viewport = page.getViewport({ scale: scale * ratio, rotation })

  // 별도 캔버스에 끝까지 그린 뒤 한 번에 옮깁니다. 이전 내용을 그리던 작업이 새 화면에 섞이지 않습니다.
  const buffer = window.document.createElement('canvas')
  buffer.width = Math.max(1, Math.round(cssWidth * ratio))
  buffer.height = Math.max(1, Math.round(cssHeight * ratio))
  const context = buffer.getContext('2d')
  if (!context) throw new Error(tr("캔버스를 초기화할 수 없습니다."))
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, buffer.width, buffer.height)

  const task = page.render({ canvas: null, canvasContext: context, viewport })
  const abort = () => task.cancel()
  options.signal?.addEventListener('abort', abort, { once: true })
  try {
    await task.promise
    if (!options.signal?.aborted) {
      canvas.width = buffer.width
      canvas.height = buffer.height
      canvas.style.width = `${cssWidth}px`
      canvas.style.height = `${cssHeight}px`
      canvas.getContext('2d')?.drawImage(buffer, 0, 0)
    }
  } finally {
    options.signal?.removeEventListener('abort', abort)
    // Safari는 크기를 0으로 줄여야 캔버스 메모리를 바로 돌려줍니다.
    buffer.width = 0
    buffer.height = 0
  }

  return { cssWidth, cssHeight, width: base.width, height: base.height, rotation }
}

/** PDF.js가 단어 사이 공백을 따로 알려 주므로 임의로 공백을 넣지 않습니다(전화번호·이메일이 갈라지지 않게). */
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
      page.cleanup()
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
      canvas.width = 0
      canvas.height = 0
      page.cleanup()
      results.push({ pageNumber, blob })
      options.onProgress?.(index + 1, targets.length)
    }
    return results
  } finally {
    await destroyPdfDocument(doc)
  }
}

/** PDF 처리기와 작업자를 미리 준비해 첫 미리보기를 앞당깁니다. */
export function preloadPdfjs(): void {
  getPdfjs().then(getWorker).catch(() => {})
}
