import {
  PDFDocument,
  degrees,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib'
import { embedKoreanFont } from './fonts'
import { wrapText } from './text'
import {
  TEXT_COLOR_VALUE,
  type EditorPage,
  type Overlay,
  type TextColor,
} from '../editor/types'
import { tr } from '@/lib/i18n'

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? ''
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

function hexToRgb(hex: string): ReturnType<typeof rgb> {
  const value = hex.replace('#', '')
  const r = parseInt(value.slice(0, 2), 16) / 255
  const g = parseInt(value.slice(2, 4), 16) / 255
  const b = parseInt(value.slice(4, 6), 16) / 255
  return rgb(r, g, b)
}

/** Maps a point in the displayed (rotated) page to the unrotated PDF page coordinates. */
function displayToPdf(
  dx: number,
  dy: number,
  width: number,
  height: number,
  rotation: number,
): [number, number] {
  switch (rotation) {
    case 90:
      return [width - dy, dx]
    case 180:
      return [width - dx, height - dy]
    case 270:
      return [dy, height - dx]
    default:
      return [dx, dy]
  }
}

export type ExportEditedPdfInput = {
  source: ArrayBuffer | Uint8Array
  pages: EditorPage[]
  overlays: Overlay[]
  title?: string
}

type ExportTarget = {
  editorPage: EditorPage
  page: PDFPage
  rotation: number
  baseWidth: number
  baseHeight: number
  displayWidth: number
  displayHeight: number
}

function finalRotation(page: PDFPage, delta: number): number {
  return ((((page.getRotation().angle + delta) % 360) + 360) % 360)
}

export async function exportEditedPdf(
  input: ExportEditedPdfInput,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (input.pages.length === 0) throw new Error(tr("문서에 남은 페이지가 없습니다."))

  const sourceCopy =
    input.source instanceof Uint8Array
      ? new Uint8Array(input.source)
      : new Uint8Array(input.source.slice(0))
  const source = await PDFDocument.load(sourceCopy)

  // When every page is kept in its original order, edit the loaded document in place.
  // Copying pages into a new document would re-embed the original fonts and images.
  const keepInPlace =
    input.pages.length === source.getPageCount() &&
    input.pages.every((page, index) => page.sourceIndex === index)

  const out = keepInPlace ? source : await PDFDocument.create()
  const targets: ExportTarget[] = []

  if (keepInPlace) {
    for (const editorPage of input.pages) {
      const page = source.getPage(editorPage.sourceIndex)
      const { width: baseWidth, height: baseHeight } = page.getCropBox()
      const rotation = finalRotation(page, editorPage.rotation)
      if (editorPage.rotation !== 0) page.setRotation(degrees(rotation))
      targets.push({
        editorPage,
        page,
        rotation,
        baseWidth,
        baseHeight,
        displayWidth: rotation % 180 === 0 ? baseWidth : baseHeight,
        displayHeight: rotation % 180 === 0 ? baseHeight : baseWidth,
      })
    }
  } else {
    // 한 번에 복사해야 공유 글꼴·이미지가 페이지마다 중복 저장되지 않습니다.
    const copiedPages = await out.copyPages(
      source,
      input.pages.map((page) => page.sourceIndex),
    )
    input.pages.forEach((editorPage, index) => {
      const copied = copiedPages[index]
      const { width: baseWidth, height: baseHeight } = copied.getCropBox()
      const rotation = finalRotation(copied, editorPage.rotation)
      copied.setRotation(degrees(rotation))
      out.addPage(copied)
      targets.push({
        editorPage,
        page: copied,
        rotation,
        baseWidth,
        baseHeight,
        displayWidth: rotation % 180 === 0 ? baseWidth : baseHeight,
        displayHeight: rotation % 180 === 0 ? baseHeight : baseWidth,
      })
    })
  }

  const regularOverlays = input.overlays.filter(
    (overlay) => overlay.type === 'text' && !overlay.bold,
  )
  const boldOverlays = input.overlays.filter(
    (overlay) => overlay.type === 'text' && overlay.bold,
  )
  let regular: PDFFont | null = null
  let bold: PDFFont | null = null
  if (regularOverlays.length > 0) regular = await embedKoreanFont(out, 'regular')
  if (boldOverlays.length > 0) bold = await embedKoreanFont(out, 'bold')
  // 글꼴에 없는 글자(일부 한자·이모지)는 빈칸이 되므로 저장 전에 알립니다.
  const missing = new Set<string>()
  for (const overlay of input.overlays) {
    if (overlay.type !== 'text') continue
    const font = overlay.bold ? bold : regular
    if (!font) continue
    const supported = new Set(font.getCharacterSet())
    for (const char of overlay.text) {
      if (!/\s/.test(char) && !supported.has(char.codePointAt(0)!)) missing.add(char)
    }
  }
  if (missing.size > 0) {
    throw new Error(tr("글꼴에서 지원하지 않는 글자가 있습니다: {0}", [[...missing].slice(0, 10).join(' ')]))
  }

  const imageCache = new Map<string, PDFImage>()

  for (const target of targets) {
    const { editorPage, page, rotation, baseWidth, baseHeight, displayWidth, displayHeight } =
      target
    const pageOverlays = input.overlays.filter((overlay) => overlay.pageId === editorPage.id)
    const origin = page.getCropBox()

    for (const overlay of pageOverlays) {
      const centerDisplayX = overlay.cx * displayWidth
      const centerDisplayY = (1 - overlay.cy) * displayHeight

      if (overlay.type === 'text') {
        const font = overlay.bold ? bold : regular
        if (!font) continue
        const size = overlay.fontSize
        const lineHeight = size * 1.35
        const lines = wrapText(overlay.text || ' ', overlay.widthPt, (value) =>
          font.widthOfTextAtSize(value, size),
        )
        const effectiveLines = lines.length > 0 ? lines : ['']
        const boxHeight = effectiveLines.length * lineHeight
        const leftDisplay = centerDisplayX - overlay.widthPt / 2
        const topDisplay = centerDisplayY + boxHeight / 2
        const color = hexToRgb(TEXT_COLOR_VALUE[overlay.color as TextColor])

        effectiveLines.forEach((line, index) => {
          if (!line) return
          const lineWidth = font.widthOfTextAtSize(line, size)
          const xDisplay =
            overlay.align === 'center'
              ? leftDisplay + (overlay.widthPt - lineWidth) / 2
              : leftDisplay
          const baselineDisplay = topDisplay - size * 0.9 - index * lineHeight
          const [x, y] = displayToPdf(xDisplay, baselineDisplay, baseWidth, baseHeight, rotation)
          page.drawText(line, {
            x: x + origin.x,
            y: y + origin.y,
            size,
            font,
            color,
            rotate: degrees(rotation),
          })
        })
        continue
      }

      // Signature or image overlay
      const heightPt = overlay.widthPt / Math.max(overlay.aspect, 0.05)
      let image = imageCache.get(overlay.src)
      if (!image) {
        const imageBytes = dataUrlToBytes(overlay.src)
        image = overlay.src.startsWith('data:image/jpeg')
          ? await out.embedJpg(imageBytes)
          : await out.embedPng(imageBytes)
        imageCache.set(overlay.src, image)
      }
      const leftDisplay = centerDisplayX - overlay.widthPt / 2
      const bottomDisplay = centerDisplayY - heightPt / 2
      const [x, y] = displayToPdf(leftDisplay, bottomDisplay, baseWidth, baseHeight, rotation)
      page.drawImage(image, {
        x: x + origin.x,
        y: y + origin.y,
        width: overlay.widthPt,
        height: heightPt,
        rotate: degrees(rotation),
      })
    }
  }

  out.setTitle(input.title ?? tr("PAPERLY에서 편집한 문서"))
  out.setAuthor('PAPERLY')
  out.setCreator('PAPERLY')
  out.setProducer('PAPERLY')
  out.setCreationDate(new Date())

  return { bytes: await out.save(), pageCount: out.getPageCount() }
}
