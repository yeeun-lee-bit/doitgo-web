import {
  PDFArray, PDFDict, PDFDocument, PDFName, PDFStream, concatTransformationMatrix, degrees, popGraphicsState, pushGraphicsState, rgb,
  setTextRenderingMode, TextRenderingMode, type PDFFont, type PDFImage, type PDFPage, type RGB,
} from 'pdf-lib'
import { readPageContent, removeTextSpans, stateBalance } from './content'
import {
  arrangePages, displayMatrix, displaySize, getPageBox, loadForEdit, removeUnusedObjects, stampEdited, type Bytes, type PageBox,
} from './document'
import { embedTextFont, findMissingCharacters, missingCharactersError, type FontFamily, type FontWeight, type TextFont } from './fonts'
import { fillForm } from './forms'
import { placeInside } from '../editor/layout'
import { layoutText } from './text-layout'
import {
  MARK_PATH, TEXT_BASELINE, TEXT_LINE_HEIGHT, overlayColor,
  type EditorPage, type FormValue, type Overlay, type PageDecor,
} from '../editor/types'
import { tr } from '@/lib/i18n'

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const binary = atob(dataUrl.split(',')[1] ?? '')
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

export function hexToRgb(hex: string): RGB {
  const value = hex.replace('#', '')
  return rgb(parseInt(value.slice(0, 2), 16) / 255, parseInt(value.slice(2, 4), 16) / 255, parseInt(value.slice(4, 6), 16) / 255)
}

/** 기존 내용의 좌표·클리핑 설정이 새로 그리는 내용에 영향을 주지 않게 감쌉니다. */
export function isolateContent(page: PDFPage): void {
  const contents = page.node.lookup(PDFName.of('Contents'))
  if (!contents) return
  const data = readPageContent(page)
  const balance = data ? stateBalance(data) : { before: 0, after: 0, openText: false }
  const { context } = page.doc
  const head = context.register(context.stream('q\n'.repeat(balance.before + 1)))
  const tail = context.register(context.stream(`\n${balance.openText ? 'ET\n' : ''}${'Q\n'.repeat(balance.after + 1)}`))
  const raw = page.node.get(PDFName.of('Contents'))!
  const middle = contents instanceof PDFArray ? contents.asArray() : contents instanceof PDFStream ? [raw] : []
  page.node.set(PDFName.of('Contents'), context.obj([head, ...middle, tail]))
}

/** 화면과 같은 방향·원점(왼쪽 아래)으로 그릴 수 있게 좌표계를 맞춘 뒤 그립니다. */
export function drawInDisplaySpace(page: PDFPage, box: PageBox, draw: () => void): void {
  page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...displayMatrix(box)))
  draw()
  page.pushOperators(popGraphicsState())
}

/** 요소를 가운데를 축으로 시계 방향으로 돌립니다. */
function turnAround(page: PDFPage, x: number, y: number, degreesClockwise = 0): void {
  if (!degreesClockwise) return
  const angle = (-degreesClockwise * Math.PI) / 180
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  page.pushOperators(concatTransformationMatrix(cos, sin, -sin, cos, x - cos * x + sin * y, y - sin * x - cos * y))
}

/** 화면에는 보이지 않지만 검색·복사가 되는 글자를 그립니다. */
export function drawInvisible(page: PDFPage, draw: () => void): void {
  page.pushOperators(pushGraphicsState(), setTextRenderingMode(TextRenderingMode.Invisible))
  draw()
  page.pushOperators(popGraphicsState())
}

export class FontCache {
  private fonts = new Map<string, TextFont>()
  private texts = new Map<string, string>()
  constructor(private doc: PDFDocument) {}
  request(text: string, family: FontFamily = 'sans', weight: FontWeight = 'regular'): void {
    const key = `${family}|${weight}`
    this.texts.set(key, (this.texts.get(key) ?? '') + text)
  }
  /** 저장 전에 그릴 수 없는 글자를 찾아 알립니다. */
  async prepare(): Promise<void> {
    const missing = new Set<string>()
    for (const [key, text] of this.texts) {
      const [family, weight] = key.split('|') as [FontFamily, FontWeight]
      for (const char of await findMissingCharacters(text, family, weight)) missing.add(char)
      this.fonts.set(key, await embedTextFont(this.doc, text, family, weight))
    }
    if (missing.size > 0) throw missingCharactersError([...missing])
  }
  /** 그릴 수 없는 글자가 있어도 계속하되 목록으로 남깁니다. 변환 결과에 경고로 보여 줍니다. */
  async prepareLenient(missing: Set<string>): Promise<void> {
    for (const [key, text] of this.texts) {
      const [family, weight] = key.split('|') as [FontFamily, FontWeight]
      for (const char of await findMissingCharacters(text, family, weight)) missing.add(char)
      this.fonts.set(key, await embedTextFont(this.doc, text, family, weight))
    }
  }
  get(family: FontFamily = 'sans', weight: FontWeight = 'regular'): TextFont {
    return this.fonts.get(`${family}|${weight}`)!
  }
}

export function requestDecorFonts(fonts: FontCache, decor: PageDecor): void {
  fonts.request(`${decor.header}${decor.footer}0123456789/- `)
  if (decor.watermark.trim()) fonts.request(decor.watermark, 'sans', 'bold')
}

export function drawDecor(page: PDFPage, box: PageBox, decor: PageDecor, fonts: FontCache, index: number, total: number): void {
  const { width, height } = displaySize(box)
  const size = decor.fontSize
  const margin = Math.max(18, Math.min(36, height * 0.035))
  const color = rgb(0.25, 0.25, 0.25)
  drawInDisplaySpace(page, box, () => {
    if (decor.watermark.trim()) {
      const bold = fonts.get('sans', 'bold')
      const angle = Math.atan2(height, width)
      const target = Math.hypot(width, height) * 0.62
      const markSize = Math.min(height * 0.14, target / Math.max(bold.widthOfTextAtSize(decor.watermark, 1), 0.1))
      const half = bold.widthOfTextAtSize(decor.watermark, markSize) / 2
      const drop = markSize * 0.35
      bold.draw(page, decor.watermark, {
        x: width / 2 - Math.cos(angle) * half + Math.sin(angle) * drop,
        y: height / 2 - Math.sin(angle) * half - Math.cos(angle) * drop,
        size: markSize,
        rotate: (angle * 180) / Math.PI,
        opacity: decor.watermarkOpacity,
        color: rgb(0.35, 0.35, 0.35),
      })
    }
    const regular = fonts.get()
    const place = (text: string, at: 'left' | 'center' | 'right', y: number) => {
      const textWidth = regular.widthOfTextAtSize(text, size)
      const x = at === 'left' ? margin : at === 'center' ? (width - textWidth) / 2 : width - margin - textWidth
      regular.draw(page, text, { x, y, size, color })
    }
    if (decor.header.trim()) place(decor.header, 'left', height - margin)
    if (decor.footer.trim()) place(decor.footer, 'left', margin - size * 0.3)
    if (decor.pageNumber !== 'none') {
      const label = decor.pageNumber === 'n' ? `${index + 1}` : decor.pageNumber === 'n/total' ? `${index + 1} / ${total}` : `- ${index + 1} -`
      if (decor.pageNumberAt === 'top-right') place(label, 'right', height - margin)
      else place(label, decor.pageNumberAt === 'bottom-center' ? 'center' : 'right', margin - size * 0.3)
    }
  })
}

export const hasDecor = (decor?: PageDecor | null): decor is PageDecor =>
  !!decor && (decor.header.trim() !== '' || decor.footer.trim() !== '' || decor.watermark.trim() !== '' || decor.pageNumber !== 'none')

export type ExportEditedPdfInput = {
  source: Bytes
  pages: EditorPage[]
  overlays: Overlay[]
  formValues?: Record<string, FormValue>
  decor?: PageDecor | null
}

export async function exportEditedPdf(input: ExportEditedPdfInput): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (input.pages.length === 0) throw new Error(tr("문서에 남은 페이지가 없습니다."))
  const doc = await loadForEdit(input.source)
  const { formValues = {}, decor } = input
  await fillForm(doc, formValues)

  const pages = arrangePages(
    doc,
    input.pages.map((page) => (page.blank ? { blank: page.blank } : { sourceIndex: page.sourceIndex })),
  )
  const boxes = input.pages.map((editorPage, index) => {
    const box = getPageBox(pages[index], editorPage.rotation)
    if (editorPage.rotation !== 0) pages[index].setRotation(degrees(box.rotation))
    return box
  })

  const fonts = new FontCache(doc)
  const pageIds = new Set(input.pages.map((page) => page.id))
  const overlays = input.overlays.filter((overlay) => pageIds.has(overlay.pageId))
  for (const overlay of overlays) {
    if (overlay.type === 'text') fonts.request(overlay.text, overlay.family, overlay.bold ? 'bold' : 'regular')
  }
  if (hasDecor(decor)) requestDecorFonts(fonts, decor)
  await fonts.prepare()

  const images = new Map<string, PDFImage>()
  const fieldNames = new Set<string>()
  const form = overlays.some((overlay) => overlay.type === 'field') ? doc.getForm() : null
  form?.getFields().forEach((field) => fieldNames.add(field.getName()))

  for (let index = 0; index < pages.length; index += 1) {
    const page = pages[index]
    const box = boxes[index]
    const { width, height } = displaySize(box)
    const pageOverlays = overlays.filter((overlay) => overlay.pageId === input.pages[index].id && overlay.type !== 'redact')

    const replaced = pageOverlays.flatMap((overlay) => (overlay.type === 'text' && overlay.replaces ? [overlay.replaces] : []))
    if (replaced.length > 0) {
      const result = removeTextSpans(doc, page, replaced.map((item) => item.span))
      if (!result.ok) {
        throw new Error(tr("원본 글자를 안전하게 지울 수 없어 저장을 멈췄습니다: {0}", [replaced[result.failed[0]].text.slice(0, 30)]))
      }
    }
    if (pageOverlays.length === 0 && !hasDecor(decor)) continue
    isolateContent(page)

    for (const overlay of pageOverlays) {
      // 화면과 같은 규칙으로, 페이지 밖으로 나가 잘리는 요소를 안으로 옮깁니다.
      const place = placeInside(overlay, { width, height }, overlay.type === 'text' ? fonts.get(overlay.family, overlay.bold ? 'bold' : 'regular') : null)
      const centerX = place.cx * width
      const centerY = (1 - place.cy) * height
      const left = centerX - overlay.widthPt / 2

      if (overlay.type === 'text') {
        const font = fonts.get(overlay.family, overlay.bold ? 'bold' : 'regular')
        const size = overlay.fontSize
        const lineHeight = size * TEXT_LINE_HEIGHT
        const lines = layoutText(overlay.text, overlay.widthPt, (value) => font.widthOfTextAtSize(value, size))
        const top = centerY + (lines.length * lineHeight) / 2
        const color = hexToRgb(overlayColor(overlay))
        drawInDisplaySpace(page, box, () => {
          turnAround(page, centerX, centerY, overlay.turn)
          lines.forEach((line, lineIndex) => {
            if (!line.trim()) return
            const slack = overlay.widthPt - font.widthOfTextAtSize(line, size)
            const x = left + (overlay.align === 'center' ? slack / 2 : overlay.align === 'right' ? slack : 0)
            font.draw(page, line, { x, y: top - size * TEXT_BASELINE - lineIndex * lineHeight, size, color })
          })
        })
      } else if (overlay.type === 'signature') {
        let image = images.get(overlay.src)
        if (!image) {
          const bytes = dataUrlToBytes(overlay.src)
          image = overlay.src.startsWith('data:image/jpeg') ? await doc.embedJpg(bytes) : await doc.embedPng(bytes)
          images.set(overlay.src, image)
        }
        const imageHeight = overlay.widthPt / Math.max(overlay.aspect, 0.05)
        drawInDisplaySpace(page, box, () =>
          page.drawImage(image, { x: left, y: centerY - imageHeight / 2, width: overlay.widthPt, height: imageHeight }),
        )
      } else if (overlay.type === 'mark') {
        const mark = MARK_PATH[overlay.shape]
        const color = hexToRgb(overlayColor(overlay))
        const scale = overlay.widthPt / 24
        drawInDisplaySpace(page, box, () =>
          page.drawSvgPath(mark.d, {
            x: left,
            y: centerY + overlay.widthPt / 2,
            scale,
            ...(mark.fill ? { color } : { borderColor: color, borderWidth: 2.4 }),
          }),
        )
      } else if (overlay.type === 'field' && form) {
        let fieldName = overlay.name.trim().replace(/\./g, '_') || 'field'
        for (let count = 2; fieldNames.has(fieldName); count += 1) fieldName = `${overlay.name.trim().replace(/\./g, '_') || 'field'}_${count}`
        fieldNames.add(fieldName)
        addField(doc, page, box, overlay, fieldName, (await embedTextFont(doc, '')).font, { left, bottom: centerY - overlay.heightPt / 2 })
      }
    }
    if (hasDecor(decor)) drawDecor(page, box, decor, fonts, index, pages.length)
  }

  stampEdited(doc)
  await doc.flush()
  removeUnusedObjects(doc)
  return { bytes: await doc.save({ updateFieldAppearances: false }), pageCount: doc.getPageCount() }
}

function addField(
  doc: PDFDocument, page: PDFPage, box: PageBox, overlay: Extract<Overlay, { type: 'field' }>, fieldName: string,
  font: PDFFont,
  at: { left: number; bottom: number },
): void {
  const form = doc.getForm()
  // 양식 칸은 좌표계 변환을 받지 않으므로 네 모서리를 직접 PDF 좌표로 옮깁니다.
  const [a, b, c, d, e, f] = displayMatrix(box)
  const corner = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f]
  const [x0, y0] = corner(at.left, at.bottom)
  const [x1, y1] = corner(at.left + overlay.widthPt, at.bottom + overlay.heightPt)
  const options = {
    x: x0, y: y0,
    width: overlay.widthPt / box.unit, height: overlay.heightPt / box.unit,
    borderWidth: 0.75, borderColor: rgb(0.45, 0.45, 0.45), backgroundColor: undefined,
    textColor: rgb(0.07, 0.07, 0.07),
    rotate: degrees(box.rotation), font,
  }
  const field = overlay.kind === 'check' ? form.createCheckBox(fieldName) : form.createTextField(fieldName)
  field.addToPage(page, options as never)
  const rect = { x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) }
  field.acroField.getWidgets().forEach((widget) => widget.setRectangle(rect))
  if ('setFontSize' in field && overlay.heightPt < 60) {
    field.setFontSize(Math.max(8, Math.min(12, (overlay.heightPt / box.unit) * 0.6)))
    field.updateAppearances(font)
  }
  const acroForm = doc.catalog.lookup(PDFName.of('AcroForm'))
  if (acroForm instanceof PDFDict) acroForm.delete(PDFName.of('XFA'))
}
