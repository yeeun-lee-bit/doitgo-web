import { PDFDocument, rgb, type PDFPage, type RGB } from 'pdf-lib'
import { embedTextFont, findMissingCharacters, missingCharactersError, normalizeText, type TextFont } from './fonts'
import { savePdf } from './optimize'
import { wrapText } from './text'
import { tr } from '@/lib/i18n'
import { getPaper, PAPER } from '@/lib/paper'

export const A4_SIZE: [number, number] = [595.28, 841.89]

const COLORS = {
  ink: rgb(0.07, 0.07, 0.07),
  body: rgb(0.13, 0.13, 0.13),
  muted: rgb(0.42, 0.42, 0.42),
  faint: rgb(0.62, 0.62, 0.62),
  line: rgb(0.84, 0.84, 0.84),
  fill: rgb(0.955, 0.955, 0.955),
} as const

export type PdfBlock =
  | { type: 'title'; text: string; size?: number; align?: 'left' | 'center' }
  | { type: 'subtitle'; text: string; align?: 'left' | 'center' }
  | { type: 'heading'; text: string }
  | { type: 'subheading'; text: string }
  | {
      type: 'paragraph'
      text: string
      size?: number
      muted?: boolean
      align?: 'left' | 'center'
      indent?: number
    }
  | { type: 'bullets'; items: string[] }
  | {
      type: 'table'
      columns: string[]
      widths: number[]
      rows: string[][]
      showHeader?: boolean
      firstColumnBold?: boolean
      emptyText?: string
    }
  | { type: 'divider' }
  | { type: 'spacer'; height: number }
  | { type: 'note'; text: string; label?: string }
  | {
      type: 'signature'
      label?: string
      dateText?: string
      name?: string
      imagePng?: Uint8Array | null
      caption?: string
    }

export type GeneratePdfOptions = {
  title?: string
  footerLeft?: string
  footerRight?: string
  margins?: { top?: number; bottom?: number; left?: number; right?: number }
  baseSize?: number
  lineHeight?: number
  pageSize?: [number, number]
}

/** 블록 안의 모든 문자열을 PDF에 쓸 수 있는 형태로 정리하면서 어떤 글자가 쓰이는지 모읍니다. */
function normalizeStrings<T>(value: T, collect: (text: string) => void): T {
  if (typeof value === 'string') {
    const text = normalizeText(value).replace(/\r\n?/g, '\n').replace(/\t/g, '    ')
    collect(text)
    return text as T
  }
  if (value instanceof Uint8Array || value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => normalizeStrings(item, collect)) as T
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, normalizeStrings(item, collect)]),
  ) as T
}

/** 너비를 넘는 한 줄 문구를 말줄임표로 줄입니다. */
function fitLine(text: string, maxWidth: number, font: TextFont, size: number): string {
  const line = text.replace(/\s+/g, ' ')
  if (font.widthOfTextAtSize(line, size) <= maxWidth) return line
  const chars = Array.from(line)
  while (chars.length > 0 && font.widthOfTextAtSize(`${chars.join('')}…`, size) > maxWidth) chars.pop()
  return `${chars.join('').trimEnd()}…`
}

export async function generatePdf(
  inputBlocks: PdfBlock[],
  inputOptions: GeneratePdfOptions = {},
): Promise<Uint8Array> {
  const texts = new Set<string>()
  const blocks = normalizeStrings(inputBlocks, (text) => texts.add(text))
  const options = normalizeStrings(inputOptions, (text) => texts.add(text))
  // 엔진이 직접 붙이는 문구(쪽 번호, 서명란, 안내 표시)까지 포함합니다.
  const fixed = [tr("안내"), tr("서명"), tr("(서명)"), tr("{0} (서명)", ['']), tr("위 기재 내용은 사실과 다름이 없습니다."), '0123456789 /·—…']
  const strong = blocks.flatMap((block) => {
    if (block.type === 'title' || block.type === 'heading' || block.type === 'subheading') return [block.text]
    if (block.type === 'table') return [...block.columns, ...block.rows.map((row) => row[0] ?? '')]
    if (block.type === 'signature') return [block.name ?? '']
    return []
  })
  const doc = await PDFDocument.create()
  const [pageWidth, pageHeight] = options.pageSize ?? [PAPER[getPaper()].width, PAPER[getPaper()].height]
  // 그릴 수 없는 글자는 빈칸으로 두지 않고 알립니다.
  const [regularText, boldText] = [[...texts, ...fixed].join(''), [...strong, ...fixed].join('')]
  const missing = await findMissingCharacters(regularText)
  if (missing.length > 0) throw missingCharactersError(missing)
  const [regular, bold] = await Promise.all([embedTextFont(doc, regularText, 'sans', 'regular'), embedTextFont(doc, boldText, 'sans', 'bold')])

  doc.setTitle(options.title ?? tr("DOITGO 문서"))
  doc.setAuthor('DOITGO')
  doc.setCreator('DOITGO')
  doc.setProducer('DOITGO')
  doc.setCreationDate(new Date())

  const marginTop = options.margins?.top ?? 58
  const marginBottom = options.margins?.bottom ?? 58
  const marginLeft = options.margins?.left ?? 58
  const marginRight = options.margins?.right ?? 58
  const contentWidth = pageWidth - marginLeft - marginRight
  const contentBottom = Math.max(marginBottom, 66)
  const baseSize = options.baseSize ?? 11
  const baseLineHeight = options.lineHeight ?? 1.65

  let page: PDFPage = doc.addPage([pageWidth, pageHeight])
  let y = pageHeight - marginTop

  const addPage = () => {
    page = doc.addPage([pageWidth, pageHeight])
    y = pageHeight - marginTop
  }

  const ensure = (height: number) => {
    if (y - height < contentBottom) addPage()
  }

  const measure = (font: TextFont, size: number) => (value: string) => font.widthOfTextAtSize(value, size)

  /** yTop is the top of the line box; baseline is derived from the font size. */
  const drawLine = (
    text: string,
    x: number,
    yTop: number,
    font: TextFont,
    size: number,
    color: RGB = COLORS.body,
  ) => {
    font.draw(page, text, { x, y: yTop - size * 0.9, size, color })
  }

  const drawCentered = (
    text: string,
    yTop: number,
    font: TextFont,
    size: number,
    color: RGB = COLORS.body,
  ) => {
    const width = font.widthOfTextAtSize(text, size)
    drawLine(text, marginLeft + (contentWidth - width) / 2, yTop, font, size, color)
  }

  for (const block of blocks) {
    switch (block.type) {
      case 'title': {
        const size = block.size ?? 23
        const lh = size * 1.34
        const font = bold
        const lines = wrapText(block.text, contentWidth, measure(font, size))
        for (const line of lines) {
          ensure(lh)
          if ((block.align ?? 'center') === 'center') {
            drawCentered(line, y, font, size, COLORS.ink)
          } else {
            drawLine(line, marginLeft, y, font, size, COLORS.ink)
          }
          y -= lh
        }
        y -= 10
        break
      }

      case 'subtitle': {
        const size = 10.5
        const lh = size * 1.55
        const lines = wrapText(block.text, contentWidth, measure(regular, size))
        for (const line of lines) {
          ensure(lh)
          if ((block.align ?? 'center') === 'center') {
            drawCentered(line, y, regular, size, COLORS.muted)
          } else {
            drawLine(line, marginLeft, y, regular, size, COLORS.muted)
          }
          y -= lh
        }
        y -= 16
        break
      }

      case 'heading': {
        const size = 13
        ensure(54)
        if (y < pageHeight - marginTop - 4) y -= 10
        const lh = size * 1.5
        const lines = wrapText(block.text, contentWidth - 12, measure(bold, size))
        ensure(lh * lines.length + 12)
        page.drawRectangle({
          x: marginLeft,
          y: y - size * 0.82,
          width: 5.5,
          height: 5.5,
          color: COLORS.ink,
        })
        for (const line of lines) {
          drawLine(line, marginLeft + 12, y, bold, size, COLORS.ink)
          y -= lh
        }
        page.drawLine({
          start: { x: marginLeft, y: y + 2 },
          end: { x: marginLeft + contentWidth, y: y + 2 },
          thickness: 0.6,
          color: COLORS.ink,
        })
        y -= 10
        break
      }

      case 'subheading': {
        const size = 11.5
        const lh = size * 1.55
        ensure(lh + 24)
        if (y < pageHeight - marginTop - 4) y -= 8
        const lines = wrapText(block.text, contentWidth, measure(bold, size))
        for (const line of lines) {
          ensure(lh)
          drawLine(line, marginLeft, y, bold, size, COLORS.ink)
          y -= lh
        }
        y -= 1
        break
      }

      case 'paragraph': {
        const size = block.size ?? baseSize
        const lh = size * baseLineHeight
        const indent = block.indent ?? 0
        const font = regular
        const color = block.muted ? COLORS.muted : COLORS.body
        const width = contentWidth - indent
        const lines = wrapText(block.text, width, measure(font, size))
        for (const line of lines) {
          if (!line) {
            y -= lh * 0.55
            continue
          }
          ensure(lh)
          if (block.align === 'center') {
            const lineWidth = font.widthOfTextAtSize(line, size)
            drawLine(
              line,
              marginLeft + indent + (width - lineWidth) / 2,
              y,
              font,
              size,
              color,
            )
          } else {
            drawLine(line, marginLeft + indent, y, font, size, color)
          }
          y -= lh
        }
        y -= 8
        break
      }

      case 'bullets': {
        const size = baseSize
        const lh = size * baseLineHeight
        const indent = 13
        for (const item of block.items) {
          const lines = wrapText(item, contentWidth - indent, measure(regular, size))
          lines.forEach((line, lineIndex) => {
            ensure(lh)
            if (lineIndex === 0) {
              page.drawCircle({
                x: marginLeft + 3.2,
                y: y - size * 0.9 + size * 0.34,
                size: 1.55,
                color: COLORS.body,
              })
            }
            drawLine(line, marginLeft + indent, y, regular, size, COLORS.body)
            y -= lh
          })
          y -= 2
        }
        y -= 8
        break
      }

      case 'table': {
        const size = 9.4
        const lh = size * 1.55
        const padX = 6
        const padY = 5.5
        const columnCount = block.columns.length
        const units = block.widths.reduce((sum, value) => sum + value, 0) || columnCount
        const widths = block.widths.map((value) => (value / units) * contentWidth)
        const colX: number[] = []
        let cursorX = marginLeft
        for (const width of widths) {
          colX.push(cursorX)
          cursorX += width
        }
        const showHeader = block.showHeader !== false && columnCount > 0
        const headerHeight = showHeader ? lh + padY * 2 : 0

        const strokeRow = (top: number, height: number) => {
          page.drawLine({
            start: { x: marginLeft, y: top },
            end: { x: marginLeft + contentWidth, y: top },
            thickness: 0.55,
            color: COLORS.line,
          })
          page.drawLine({
            start: { x: marginLeft, y: top - height },
            end: { x: marginLeft + contentWidth, y: top - height },
            thickness: 0.55,
            color: COLORS.line,
          })
          for (let index = 0; index <= columnCount; index += 1) {
            const x =
              index === columnCount ? marginLeft + contentWidth : colX[index]
            page.drawLine({
              start: { x, y: top },
              end: { x, y: top - height },
              thickness: 0.55,
              color: COLORS.line,
            })
          }
        }

        const drawHeader = () => {
          if (!showHeader) return
          page.drawRectangle({
            x: marginLeft,
            y: y - headerHeight,
            width: contentWidth,
            height: headerHeight,
            color: COLORS.fill,
          })
          block.columns.forEach((column, index) => {
            drawLine(
              fitLine(column, widths[index] - padX * 2, bold, size),
              colX[index] + padX,
              y - padY,
              bold,
              size,
              COLORS.ink,
            )
          })
          strokeRow(y, headerHeight)
          y -= headerHeight
        }

        ensure(headerHeight + lh + padY * 2)
        drawHeader()

        const rows =
          block.rows.length > 0
            ? block.rows
            : [
                [
                  block.emptyText ?? '',
                  ...Array.from({ length: Math.max(0, columnCount - 1) }, () => ''),
                ],
              ]

        for (const row of rows) {
          const cellLines = row.map((cell, index) => {
            const value = cell?.trim() ? cell : ''
            const innerWidth = Math.max(10, widths[index] - padX * 2)
            if (!value) return ['']
            const cellFont = block.firstColumnBold && index === 0 ? bold : regular
            return wrapText(value, innerWidth, measure(cellFont, size))
          })
          const lineCount = Math.max(1, ...cellLines.map((lines) => lines.length))
          // 한 쪽에 들어가는 행은 나누지 않고, 한 쪽보다 긴 행만 여러 쪽에 나눠 그립니다.
          const pageRoom = pageHeight - marginTop - headerHeight - contentBottom
          let drawn = 0
          while (drawn < lineCount) {
            const remaining = lineCount - drawn
            const fits = Math.floor((y - contentBottom - padY * 2) / lh)
            const splittable = remaining * lh + padY * 2 > pageRoom
            if (fits < (splittable ? Math.min(remaining, 3) : remaining)) {
              addPage()
              drawHeader()
              continue
            }
            const take = Math.min(remaining, fits)
            const rowTop = y
            const rowHeight = take * lh + padY * 2
            row.forEach((_, index) => {
              const strong = Boolean(block.firstColumnBold) && index === 0
              cellLines[index].slice(drawn, drawn + take).forEach((line, lineIndex) => {
                if (!line) return
                drawLine(
                  line,
                  colX[index] + padX,
                  rowTop - padY - lineIndex * lh,
                  strong ? bold : regular,
                  size,
                  strong ? COLORS.ink : COLORS.body,
                )
              })
            })
            y -= rowHeight
            strokeRow(rowTop, rowHeight)
            drawn += take
          }
        }
        y -= 14
        break
      }

      case 'divider': {
        ensure(14)
        page.drawLine({
          start: { x: marginLeft, y },
          end: { x: marginLeft + contentWidth, y },
          thickness: 0.6,
          color: COLORS.line,
        })
        y -= 16
        break
      }

      case 'spacer': {
        y -= block.height
        break
      }

      case 'note': {
        const size = 9.5
        const lh = size * 1.62
        const label = block.label ?? tr("안내")
        const text = `${label} — ${block.text}`
        const lines = wrapText(text, contentWidth - 14, measure(regular, size))
        ensure(Math.min(lines.length, 3) * lh + 12)
        for (const line of lines) {
          ensure(lh)
          page.drawRectangle({
            x: marginLeft,
            y: y - lh,
            width: 2,
            height: lh,
            color: COLORS.ink,
          })
          drawLine(line, marginLeft + 11, y, regular, size, COLORS.muted)
          y -= lh
        }
        y -= 16
        break
      }

      case 'signature': {
        const label = block.label ?? tr("위 기재 내용은 사실과 다름이 없습니다.")
        const size = 10.5
        const lh = size * 1.65
        const boxWidth = 126
        const boxHeight = 44

        let image: Awaited<ReturnType<PDFDocument['embedPng']>> | null = null
        if (block.imagePng) {
          try {
            image = await doc.embedPng(block.imagePng)
          } catch {
            image = null
          }
        }

        const totalHeight =
          lh + 10 + (block.dateText ? lh : 0) + 10 + lh + 8 + boxHeight + 28
        ensure(totalHeight)
        y -= 4

        const labelLines = wrapText(label, contentWidth, measure(regular, size))
        for (const line of labelLines) {
          drawCentered(line, y, regular, size, COLORS.body)
          y -= lh
        }
        y -= 10

        if (block.dateText) {
          drawCentered(block.dateText, y, regular, size, COLORS.body)
          y -= lh
        }
        y -= 10

        const nameLine = block.name ? tr("{0} (서명)", [block.name]) : tr("(서명)")
        drawCentered(fitLine(nameLine, contentWidth, bold, 11), y, bold, 11, COLORS.ink)
        y -= lh + 6

        const boxX = marginLeft + (contentWidth - boxWidth) / 2
        page.drawRectangle({
          x: boxX,
          y: y - boxHeight,
          width: boxWidth,
          height: boxHeight,
          borderColor: COLORS.line,
          borderWidth: 0.7,
        })
        if (image) {
          const scale = Math.min((boxWidth - 16) / image.width, (boxHeight - 8) / image.height)
          const width = image.width * scale
          const height = image.height * scale
          page.drawImage(image, {
            x: boxX + (boxWidth - width) / 2,
            y: y - boxHeight + (boxHeight - height) / 2,
            width,
            height,
          })
        } else {
          const hint = tr("서명")
          const hintWidth = regular.widthOfTextAtSize(hint, 9)
          regular.draw(page, hint, {
            x: boxX + (boxWidth - hintWidth) / 2,
            y: y - boxHeight / 2 - 3,
            size: 9,
            color: COLORS.faint,
          })
        }
        y -= boxHeight + 12

        if (block.caption) {
          const captionLines = wrapText(block.caption, contentWidth, measure(regular, 9))
          for (const line of captionLines) {
            drawCentered(line, y, regular, 9, COLORS.muted)
            y -= 9 * 1.6
          }
        }
        y -= 6
        break
      }
    }
  }

  const pages = doc.getPages()
  pages.forEach((currentPage, index) => {
    currentPage.drawLine({
      start: { x: marginLeft, y: 48 },
      end: { x: pageWidth - marginRight, y: 48 },
      thickness: 0.5,
      color: COLORS.line,
    })
    const pageText = `${index + 1} / ${pages.length}`
    const pageLabel = options.footerRight ? `  ·  ${pageText}` : pageText
    const rightRoom = contentWidth * 0.48 - regular.widthOfTextAtSize(pageLabel, 8)
    const rightText = `${options.footerRight ? fitLine(options.footerRight, rightRoom, regular, 8) : ''}${pageLabel}`
    if (options.footerLeft) {
      regular.draw(currentPage, fitLine(options.footerLeft, contentWidth * 0.48, regular, 8), {
        x: marginLeft,
        y: 34,
        size: 8,
        color: COLORS.muted,
      })
    }
    const rightWidth = regular.widthOfTextAtSize(rightText, 8)
    regular.draw(currentPage, rightText, {
      x: pageWidth - marginRight - rightWidth,
      y: 34,
      size: 8,
      color: COLORS.muted,
    })
  })

  return savePdf(doc)
}
