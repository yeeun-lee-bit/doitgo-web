import {
  PDFName, appendBezierCurve, beginText, clip, closePath, concatTransformationMatrix, drawObject, endPath, endText, fill, fillAndStroke, lineTo, moveTo,
  PDFOperator as PDFOperatorClass, popGraphicsState, pushGraphicsState, rectangle, setDashPattern, setFillingRgbColor, setFontAndSize, setGraphicsState, setLineJoin,
  setLineWidth, setStrokingRgbColor, setTextRenderingMode, showText, stroke, TextRenderingMode,
  type PDFDocument, type PDFFont, type PDFImage, type PDFOperator, type PDFPage,
} from 'pdf-lib'
import { svgPathToOperators as pathToOperators } from 'pdf-lib/es/api/svgPath'
import { FontCache } from './edit'
import { findUserFont } from '@/lib/fonts/user-fonts'
import { normalizeText, type FontFamily } from './fonts'
import { canvasToBytes, releaseCanvas } from './render'

/** 화면 배치용 SVG를 글자가 살아 있는 PDF로 옮깁니다. 글자는 검색·복사할 수 있습니다. */

// 같은 모듈의 ESM 판이라 실제 클래스는 같고 타입 선언 경로만 다릅니다.
const svgPathToOperators = pathToOperators as unknown as (path: string) => PDFOperator[]

type Color = [number, number, number]
type Box = { width: number; height: number }

const num = (element: Element, key: string, fallback = 0) => {
  const value = parseFloat(element.getAttribute(key) ?? '')
  return Number.isFinite(value) ? value : fallback
}

const colorCache = new Map<string, Color | null>()
function parseColor(value: string | null): Color | null {
  if (!value || value === 'none' || value === 'transparent') return null
  let color = colorCache.get(value)
  if (color === undefined) {
    const context = document.createElement('canvas').getContext('2d')!
    context.fillStyle = '#000000'
    context.fillStyle = value
    const hex = String(context.fillStyle)
    color = /^#[0-9a-f]{6}$/i.test(hex)
      ? [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255]
      : [0, 0, 0]
    colorCache.set(value, color)
  }
  return color
}

function parseTransform(value: string | null): [number, number, number, number, number, number][] {
  const list: [number, number, number, number, number, number][] = []
  for (const [, kind, body] of (value ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = body.split(/[\s,]+/).filter(Boolean).map(Number)
    if (kind === 'matrix' && v.length === 6) list.push(v as [number, number, number, number, number, number])
    else if (kind === 'translate') list.push([1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0])
    else if (kind === 'scale') list.push([v[0], 0, 0, v[1] ?? v[0], 0, 0])
    else if (kind === 'rotate') {
      const a = ((v[0] ?? 0) * Math.PI) / 180
      const [cx, cy] = [v[1] ?? 0, v[2] ?? 0]
      list.push([1, 0, 0, 1, cx, cy], [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0], [1, 0, 0, 1, -cx, -cy])
    }
  }
  return list
}

const KAPPA = 0.5522847498
function ellipse(cx: number, cy: number, rx: number, ry: number): PDFOperator[] {
  const [ox, oy] = [rx * KAPPA, ry * KAPPA]
  return [
    moveTo(cx - rx, cy),
    appendBezierCurve(cx - rx, cy - oy, cx - ox, cy - ry, cx, cy - ry),
    appendBezierCurve(cx + ox, cy - ry, cx + rx, cy - oy, cx + rx, cy),
    appendBezierCurve(cx + rx, cy + oy, cx + ox, cy + ry, cx, cy + ry),
    appendBezierCurve(cx - ox, cy + ry, cx - rx, cy + oy, cx - rx, cy),
    closePath(),
  ]
}

function roundedRect(x: number, y: number, w: number, h: number, rx: number, ry: number): PDFOperator[] {
  if (rx <= 0 || ry <= 0) return [rectangle(x, y, w, h)]
  const [r, s] = [Math.min(rx, w / 2), Math.min(ry, h / 2)]
  const [ox, oy] = [r * (1 - KAPPA), s * (1 - KAPPA)]
  return [
    moveTo(x + r, y), lineTo(x + w - r, y), appendBezierCurve(x + w - ox, y, x + w, y + oy, x + w, y + s),
    lineTo(x + w, y + h - s), appendBezierCurve(x + w, y + h - oy, x + w - ox, y + h, x + w - r, y + h),
    lineTo(x + r, y + h), appendBezierCurve(x + ox, y + h, x, y + h - oy, x, y + h - s),
    lineTo(x, y + s), appendBezierCurve(x, y + oy, x + ox, y, x + r, y), closePath(),
  ]
}

const styleOf = (element: Element) => {
  const families = element.getAttribute('font-family') ?? ''
  const weight = element.getAttribute('font-weight') ?? ''
  const serif = /,?\s*serif\s*$/.test(families) && !/sans-serif\s*$/.test(families)
  // 문서가 부른 글꼴을 이용자가 불러왔고 문서에 넣어도 되는 글꼴이면 그대로 씁니다.
  const user = families.split(',').slice(0, 5).map((name) => findUserFont(name.trim())).find((font) => font?.embeddable)
  const family: FontFamily = user ? `user:${user.family}` : serif ? 'serif' : 'sans'
  return { family, weight: weight === 'bold' || parseInt(weight, 10) >= 600 ? ('bold' as const) : ('regular' as const) }
}

const textOf = (element: Element) => normalizeText((element.textContent ?? '').replace(/[\u00a0\u2000-\u200a\u3000]/g, ' '))

async function loadImage(source: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = source
  await image.decode()
  return image
}

export class SvgPdfWriter {
  private images = new Map<string, PDFImage | null>()
  private fonts: FontCache
  readonly missing = new Set<string>()
  private pages: { svg: Element; size: Box }[] = []

  constructor(private doc: PDFDocument) {
    this.fonts = new FontCache(doc)
  }

  add(svgText: string): void {
    const svg = new DOMParser().parseFromString(svgText, 'image/svg+xml').documentElement
    if (svg.querySelector('parsererror')) throw new Error('invalid page')
    this.pages.push({ svg, size: { width: num(svg, 'width'), height: num(svg, 'height') } })
    for (const element of svg.querySelectorAll('text')) {
      const { family, weight } = styleOf(element)
      this.fonts.request(textOf(element), family, weight)
    }
  }

  async finish(onProgress?: (done: number, total: number) => void): Promise<void> {
    await this.fonts.prepareLenient(this.missing)
    for (let index = 0; index < this.pages.length; index += 1) {
      const { svg, size } = this.pages[index]
      const page = this.doc.addPage([size.width * 0.75, size.height * 0.75])
      const operators: PDFOperator[] = [pushGraphicsState(), concatTransformationMatrix(0.75, 0, 0, -0.75, 0, size.height * 0.75)]
      const context = { page, svg, size, operators, fontKeys: new Map<PDFFont, PDFName>(), states: new Map<string, PDFName>() }
      for (const child of svg.children) await this.draw(child, context)
      operators.push(popGraphicsState())
      // 한 쪽에 명령이 수만 개일 수 있어 나눠서 넣습니다.
      for (let from = 0; from < operators.length; from += 5000) page.pushOperators(...operators.slice(from, from + 5000))
      onProgress?.(index + 1, this.pages.length)
      if (index % 5 === 4) await new Promise((resolve) => setTimeout(resolve, 0))
    }
  }

  private async draw(element: Element, context: Context): Promise<void> {
    const { operators, svg } = context
    const tag = element.localName
    if (tag === 'defs' || tag === 'style' || tag === 'title' || tag === 'clipPath' || tag === 'metadata') return

    const paint = `${element.getAttribute('fill') ?? ''}${element.getAttribute('stroke') ?? ''}`
    const known = ['g', 'text', 'rect', 'line', 'path', 'circle', 'ellipse', 'image', 'polygon', 'polyline'].includes(tag)
    if (!known || paint.includes('url(')) {
      await this.rasterize(element, context)
      return
    }

    operators.push(pushGraphicsState())
    for (const matrix of parseTransform(element.getAttribute('transform'))) operators.push(concatTransformationMatrix(...matrix))
    const clipId = element.getAttribute('clip-path')?.match(/#([^)]+)\)/)?.[1]
    if (clipId) {
      const shape = svg.querySelector(`[id="${CSS.escape(clipId)}"]`)?.firstElementChild
      if (shape?.localName === 'rect') {
        operators.push(rectangle(num(shape, 'x'), num(shape, 'y'), num(shape, 'width'), num(shape, 'height')), clip(), endPath())
      } else if (shape?.localName === 'path') {
        operators.push(...svgPathToOperators(shape.getAttribute('d') ?? ''), clip(), endPath())
      }
    }

    if (tag === 'g') for (const child of element.children) await this.draw(child, context)
    else if (tag === 'text') this.drawText(element, context)
    else if (tag === 'image') await this.drawImage(element, context)
    else this.drawShape(element, tag, context)
    operators.push(popGraphicsState())
  }

  private opacity(value: number, context: Context, kind: 'both' | 'fill' = 'both'): void {
    if (value >= 1) return
    const key = `${kind}${value}`
    let name = context.states.get(key)
    if (!name) {
      const state = this.doc.context.obj(kind === 'both' ? { Type: 'ExtGState', ca: value, CA: value } : { Type: 'ExtGState', ca: value })
      name = context.page.node.newExtGState('GS', this.doc.context.register(state))
      context.states.set(key, name)
    }
    context.operators.push(setGraphicsState(name))
  }

  private drawShape(element: Element, tag: string, context: Context): void {
    const { operators } = context
    const fillColor = tag === 'line' ? null : parseColor(element.getAttribute('fill') ?? '#000000')
    const strokeColor = parseColor(element.getAttribute('stroke'))
    const width = num(element, 'stroke-width', 1)
    if (!fillColor && !strokeColor) return
    this.opacity(num(element, 'opacity', 1) * (fillColor ? num(element, 'fill-opacity', 1) : num(element, 'stroke-opacity', 1)), context)
    if (fillColor) operators.push(setFillingRgbColor(...fillColor))
    if (strokeColor) {
      operators.push(setStrokingRgbColor(...strokeColor), setLineWidth(width))
      const dash = element.getAttribute('stroke-dasharray')
      if (dash && dash !== 'none') operators.push(setDashPattern(dash.split(/[\s,]+/).map(Number), 0))
      if (element.closest('[stroke-linejoin="round"]')) operators.push(setLineJoin(1))
    }
    if (tag === 'rect') operators.push(...roundedRect(num(element, 'x'), num(element, 'y'), num(element, 'width'), num(element, 'height'), num(element, 'rx'), num(element, 'ry', num(element, 'rx'))))
    else if (tag === 'line') operators.push(moveTo(num(element, 'x1'), num(element, 'y1')), lineTo(num(element, 'x2'), num(element, 'y2')))
    else if (tag === 'circle') operators.push(...ellipse(num(element, 'cx'), num(element, 'cy'), num(element, 'r'), num(element, 'r')))
    else if (tag === 'ellipse') operators.push(...ellipse(num(element, 'cx'), num(element, 'cy'), num(element, 'rx'), num(element, 'ry')))
    else if (tag === 'path') operators.push(...svgPathToOperators(element.getAttribute('d') ?? ''))
    else {
      const points = (element.getAttribute('points') ?? '').trim().split(/[\s,]+/).map(Number)
      for (let index = 0; index + 1 < points.length; index += 2) operators.push(index === 0 ? moveTo(points[0], points[1]) : lineTo(points[index], points[index + 1]))
      if (tag === 'polygon') operators.push(closePath())
    }
    const evenOdd = element.getAttribute('fill-rule') === 'evenodd'
    if (fillColor && strokeColor) operators.push(fillAndStroke())
    else if (fillColor) operators.push(evenOdd ? PDFOperatorClass.of('f*' as never) : fill())
    else operators.push(stroke())
  }

  private drawText(element: Element, context: Context): void {
    const { operators, page } = context
    const text = textOf(element)
    if (!text.trim()) return
    const { family, weight } = styleOf(element)
    const font = this.fonts.get(family, weight)
    const size = num(element, 'font-size', 13.33)
    const fillColor = parseColor(element.getAttribute('fill') ?? '#000000')
    const strokeColor = parseColor(element.getAttribute('stroke'))
    const fillOpacity = num(element, 'fill-opacity', 1) * num(element, 'opacity', 1)
    const natural = font.widthOfTextAtSize(text, size)
    const wanted = num(element, 'textLength', natural)
    const stretch = natural > 0 ? wanted / natural : 1
    const anchor = element.getAttribute('text-anchor')
    const shift = anchor === 'middle' ? -natural / 2 : anchor === 'end' ? -natural : 0
    const slant = /oblique|italic/.test(element.getAttribute('font-style') ?? '') ? 0.21 : 0
    operators.push(concatTransformationMatrix(stretch, 0, slant, -1, num(element, 'x') + shift * stretch, num(element, 'y')))
    if (fillColor) operators.push(setFillingRgbColor(...fillColor))
    if (strokeColor) operators.push(setStrokingRgbColor(...strokeColor), setLineWidth(num(element, 'stroke-width', 1)))
    const filled = fillColor && fillOpacity > 0
    if (filled) this.opacity(fillOpacity, context, 'fill')
    operators.push(setTextRenderingMode(filled ? (strokeColor ? TextRenderingMode.FillAndOutline : TextRenderingMode.Fill) : strokeColor ? TextRenderingMode.Outline : TextRenderingMode.Invisible))
    operators.push(beginText())
    for (const run of font.runs(text)) {
      if (!run.text) continue
      let key = context.fontKeys.get(run.font)
      if (!key) {
        key = page.node.newFontDictionary(run.font.name, run.font.ref)
        context.fontKeys.set(run.font, key)
      }
      operators.push(setFontAndSize(key, size), showText(run.font.encodeText(run.text)))
    }
    operators.push(endText())
  }

  private async drawImage(element: Element, context: Context): Promise<void> {
    const source = element.getAttribute('href') ?? element.getAttribute('xlink:href') ?? ''
    if (!source.startsWith('data:')) return
    let image = this.images.get(source)
    if (image === undefined) {
      image = await this.embed(source, num(element, 'width'), num(element, 'height')).catch(() => null)
      this.images.set(source, image)
    }
    if (!image) return
    const key = context.page.node.newXObject('Im', image.ref)
    const [x, y, w, h] = [num(element, 'x'), num(element, 'y'), num(element, 'width'), num(element, 'height')]
    this.opacity(num(element, 'opacity', 1), context)
    context.operators.push(concatTransformationMatrix(w, 0, 0, -h, x, y + h), drawObject(key))
  }

  private async embed(source: string, width: number, height: number): Promise<PDFImage> {
    if (/^data:image\/jpe?g/.test(source)) {
      try {
        return await this.doc.embedJpg(source)
      } catch {
        // CMYK 등 바로 넣을 수 없는 JPEG은 아래에서 다시 그립니다.
      }
    }
    const image = await loadImage(source)
    const vector = source.startsWith('data:image/svg')
    const scale = vector ? 2.6 : Math.min(1, 3000 / Math.max(image.naturalWidth, image.naturalHeight, 1))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round((vector ? width : image.naturalWidth) * scale))
    canvas.height = Math.max(1, Math.round((vector ? height : image.naturalHeight) * scale))
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    const bytes = await canvasToBytes(canvas, 'image/png')
    releaseCanvas(canvas)
    return this.doc.embedPng(bytes)
  }

  /** 그라데이션처럼 PDF로 바로 옮길 수 없는 도형만 그 부분을 이미지로 넣습니다. */
  private async rasterize(element: Element, context: Context): Promise<void> {
    const { size, svg, operators, page } = context
    const scale = 2.2
    const defs = svg.querySelector('defs')
    const markup = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size.width * scale}" height="${size.height * scale}" viewBox="0 0 ${size.width} ${size.height}">${defs ? new XMLSerializer().serializeToString(defs) : ''}${new XMLSerializer().serializeToString(element)}</svg>`
    const image = await this.embedRaster(markup, size, scale)
    if (!image) return
    const key = page.node.newXObject('Im', image.ref)
    operators.push(pushGraphicsState(), concatTransformationMatrix(size.width, 0, 0, -size.height, 0, size.height), drawObject(key), popGraphicsState())
  }

  private async embedRaster(markup: string, size: Box, scale: number): Promise<PDFImage | null> {
    try {
      const image = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`)
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(size.width * scale)
      canvas.height = Math.round(size.height * scale)
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
      const bytes = await canvasToBytes(canvas, 'image/png')
      releaseCanvas(canvas)
      return await this.doc.embedPng(bytes)
    } catch {
      return null
    }
  }
}

type Context = {
  page: PDFPage; svg: Element; size: Box; operators: PDFOperator[]
  fontKeys: Map<PDFFont, PDFName>; states: Map<string, PDFName>
}
