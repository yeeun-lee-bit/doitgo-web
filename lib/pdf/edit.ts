import {
  PDFDocument,
  degrees,
  rgb,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib'
import { layoutImage, layoutText } from '../editor/layout'
import { embedKoreanFont, normalizePdfText, type EmbeddedFont } from './fonts'
import { flattenForm } from './ops'
import { savePdf } from './optimize'
import {
  TEXT_COLOR_VALUE,
  type EditorPage,
  type Overlay,
  type TextOverlay,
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

/** 화면에 보이는 영역입니다. PDF.js처럼 CropBox와 MediaBox가 겹치는 부분만 씁니다. */
function visibleBox(page: PDFPage): { x: number; y: number; width: number; height: number } {
  const crop = page.getCropBox()
  const media = page.getMediaBox()
  const x = Math.max(crop.x, media.x)
  const y = Math.max(crop.y, media.y)
  const width = Math.min(crop.x + crop.width, media.x + media.width) - x
  const height = Math.min(crop.y + crop.height, media.y + media.height) - y
  return width > 0 && height > 0 ? { x, y, width, height } : media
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

  if (!keepInPlace) flattenForm(source)
  const out = keepInPlace ? source : await PDFDocument.create()
  const targets: ExportTarget[] = []

  if (keepInPlace) {
    for (const editorPage of input.pages) {
      const page = source.getPage(editorPage.sourceIndex)
      const { width: baseWidth, height: baseHeight } = visibleBox(page)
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
      const { width: baseWidth, height: baseHeight } = visibleBox(copied)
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

  // 저장할 페이지에 있는 글자만 모아 굵기별로 한 번씩 글꼴을 넣습니다.
  const pageIds = new Set(input.pages.map((page) => page.id))
  const textFor = (bold: boolean) =>
    input.overlays
      .filter((overlay): overlay is TextOverlay => overlay.type === 'text')
      .filter((overlay) => overlay.bold === bold && pageIds.has(overlay.pageId))
      .map((overlay) => normalizePdfText(overlay.text))
      .join('')
  const regularText = textFor(false)
  const boldText = textFor(true)
  const regular: EmbeddedFont | null = regularText.trim()
    ? await embedKoreanFont(out, 'regular', regularText)
    : null
  const bold: EmbeddedFont | null = boldText.trim()
    ? await embedKoreanFont(out, 'bold', boldText)
    : null

  const imageCache = new Map<string, PDFImage>()

  for (const target of targets) {
    const { editorPage, page, rotation, baseWidth, baseHeight, displayWidth, displayHeight } =
      target
    const pageOverlays = input.overlays.filter((overlay) => overlay.pageId === editorPage.id)
    const origin = visibleBox(page)

    const displaySize = { width: displayWidth, height: displayHeight }

    for (const overlay of pageOverlays) {
      if (overlay.type === 'text') {
        const font = overlay.bold ? bold : regular
        if (!font) continue
        const layout = layoutText(overlay, font, displaySize)
        const color = hexToRgb(TEXT_COLOR_VALUE[overlay.color as TextColor])

        layout.lines.forEach((line, index) => {
          if (!line.text) return
          const baseline = layout.top + index * layout.lineHeight + layout.baseline
          const [x, y] = displayToPdf(
            layout.left + line.x,
            displayHeight - baseline,
            baseWidth,
            baseHeight,
            rotation,
          )
          page.drawText(line.text, {
            x: x + origin.x,
            y: y + origin.y,
            size: overlay.fontSize,
            font: font.font,
            color,
            rotate: degrees(rotation),
          })
        })
        continue
      }

      // Signature or image overlay
      const box = layoutImage(overlay, displaySize)
      let image = imageCache.get(overlay.src)
      if (!image) {
        const imageBytes = dataUrlToBytes(overlay.src)
        image = overlay.src.startsWith('data:image/jpeg')
          ? await out.embedJpg(imageBytes)
          : await out.embedPng(imageBytes)
        imageCache.set(overlay.src, image)
      }
      const [x, y] = displayToPdf(
        box.left,
        displayHeight - box.top - box.height,
        baseWidth,
        baseHeight,
        rotation,
      )
      page.drawImage(image, {
        x: x + origin.x,
        y: y + origin.y,
        width: box.width,
        height: box.height,
        rotate: degrees(rotation),
      })
    }
  }

  out.setTitle(input.title ?? tr("DOITGO에서 편집한 문서"))
  out.setAuthor('DOITGO')
  out.setCreator('DOITGO')
  out.setProducer('DOITGO')
  out.setCreationDate(new Date())

  return { bytes: await savePdf(out), pageCount: out.getPageCount() }
}
