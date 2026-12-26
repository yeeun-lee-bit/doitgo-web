import { clip, endPath, lineTo, moveTo, PDFDocument, popGraphicsState, pushGraphicsState, rectangle, rgb, setDashPattern, setLineWidth, setStrokingRgbColor, stroke, type RGB } from 'pdf-lib'
import { FontCache } from '@/lib/pdf/edit'
import { normalizeText } from '@/lib/pdf/fonts'
import { inside, parseRange, type Range } from './refs'
import type { SheetSession } from './session'
import type { Border, CellStyle, SheetPart } from './workbook'
import { tr } from '@/lib/i18n'

const PAPER: Record<number, [number, number]> = { 1: [612, 792], 5: [612, 1008], 8: [841.89, 1190.55], 9: [595.28, 841.89], 11: [419.53, 595.28], 12: [728.5, 1031.8], 13: [515.9, 728.5] }
const LINE: Record<string, { width: number; dash?: number[] }> = { hair: { width: 0.25 }, thin: { width: 0.5 }, medium: { width: 1.25 }, thick: { width: 2 }, double: { width: 0.4 }, dotted: { width: 0.5, dash: [1, 1.5] }, dashed: { width: 0.5, dash: [3, 2] }, dashDot: { width: 0.5, dash: [4, 2, 1, 2] }, dashDotDot: { width: 0.5, dash: [4, 2, 1, 2, 1, 2] }, mediumDashed: { width: 1.25, dash: [4, 3] }, mediumDashDot: { width: 1.25, dash: [5, 2, 1.5, 2] }, mediumDashDotDot: { width: 1.25, dash: [5, 2, 1.5, 2, 1.5, 2] }, slantDashDot: { width: 1.25, dash: [5, 2, 1.5, 2] } }
const color = (hex: string | null): RGB => rgb(...((hex ?? '000000').match(/../g)!.map((part) => parseInt(part, 16) / 255) as [number, number, number]))
/** Excel 열 너비(글자 수)를 포인트로 */
export const columnPoints = (width: number) => (width <= 0 ? 0 : Math.trunc((256 * width + Math.trunc(128 / 7)) / 256 * 7) * 0.75)
const isSerif = (name: string) => /명조|바탕|궁서|serif|times|batang|myeongjo|garamond|cambria|georgia/i.test(name) && !/sans/i.test(name)

type Item = { row: number; column: number; range: Range; text: string; style: CellStyle; color: string | null; numeric: boolean }

/** 인쇄 영역, 용지, 방향, 여백, 반복 줄, 쪽 나눔, 너비 맞춤을 지켜 시트를 PDF로 만듭니다. */
export async function sheetToPdf(session: SheetSession, sheets: SheetPart[], title: string): Promise<{ bytes: Uint8Array; pageCount: number; notes: string[]; text: string }> {
  const doc = await PDFDocument.create()
  const fonts = new FontCache(doc)
  const notes = new Set<string>()
  const jobs = sheets.map((sheet) => prepare(session, sheet, fonts, notes)).filter((job) => job !== null)
  if (jobs.length === 0) throw new Error(tr("내보낼 내용이 없습니다."))
  fonts.request('0123456789 /-')
  const missing = new Set<string>()
  await fonts.prepareLenient(missing)
  if (missing.size > 0) notes.add(tr("그릴 수 없는 글자가 {0}종 있습니다: {1}", [missing.size, [...missing].slice(0, 10).join(' ')]))
  const layouts = jobs.map((job) => layout(job, fonts))
  const total = layouts.reduce((sum, item) => sum + item.pages.length, 0)
  let number = 0
  for (const [index, item] of layouts.entries()) for (const page of item.pages) draw(doc, jobs[index], item, page, fonts, (number += 1), total, notes)
  doc.setTitle(title)
  doc.setCreator('DOITGO')
  doc.setProducer('DOITGO')
  notes.add(tr("글꼴이 달라 Excel에서 인쇄한 것과 줄바꿈이나 쪽 나눔이 조금 다를 수 있습니다."))
  return { bytes: await doc.save(), pageCount: total, notes: [...notes], text: jobs.flatMap((job) => [...job.items.values()].flat().map((item) => item.text)).join('\n') }
}

type Job = { sheet: SheetPart; areas: Range[]; items: Map<number, Item[]>; covered: Set<string>; setup: ReturnType<SheetPart['print']> }

function prepare(session: SheetSession, sheet: SheetPart, fonts: FontCache, notes: Set<string>): Job | null {
  const setup = sheet.print()
  const filled = sheet.filled()
  const listed = setup.area ? setup.area.split(',').flatMap((item) => parseRange(item) ?? []) : []
  if (listed.length === 0 && !filled) return null
  // 테두리만 있는 빈 칸도 양식의 일부이므로 인쇄 범위에 넣습니다.
  const extent = { ...(filled ?? { top: 0, left: 0, bottom: 0, right: 0 }), top: 0, left: 0 }
  for (const { row, column } of sheet.each()) {
    if (row <= extent.bottom && column <= extent.right) continue
    const style = session.book.style(sheet.styleId(row, column))
    if (Object.keys(style.borders).length > 0 || style.fill) [extent.bottom, extent.right] = [Math.max(extent.bottom, row), Math.max(extent.right, column)]
  }
  for (const merge of sheet.merges()) if (merge.top <= extent.bottom && merge.left <= extent.right) [extent.bottom, extent.right] = [Math.max(extent.bottom, merge.bottom), Math.max(extent.right, merge.right)]
  const areas = listed.length > 0 ? listed : [extent]
  const title = /^(\d+):(\d+)$/.exec(setup.titleRows)
  const wanted = (row: number, column: number) => areas.some((area) => inside(area, row, column) || (title && row >= Number(title[1]) - 1 && row < Number(title[2]) && column >= area.left && column <= area.right))
  if (areas.reduce((sum, area) => sum + (area.bottom - area.top + 1) * (area.right - area.left + 1), 0) > 400_000) throw new Error(tr("시트가 너무 커서 PDF로 만들 수 없습니다. 인쇄 영역을 정한 뒤 다시 시도해 주세요."))
  const covered = new Set<string>()
  const merged = new Map<string, Range>()
  for (const merge of sheet.merges()) {
    merged.set(`${merge.top},${merge.left}`, merge)
    for (let row = merge.top; row <= merge.bottom; row += 1) for (let column = merge.left; column <= merge.right; column += 1) if (row !== merge.top || column !== merge.left) covered.add(`${row},${column}`)
  }
  const items = new Map<number, Item[]>()
  for (const { row, column } of sheet.each()) {
    if (!wanted(row, column)) continue
    const style = session.book.style(sheet.styleId(row, column))
    const shown = session.display(row, column, sheet)
    const text = covered.has(`${row},${column}`) ? '' : normalizeText(shown.text)
    if (!text && !style.fill && Object.keys(style.borders).length === 0) continue
    const list = items.get(row) ?? []
    list.push({ row, column, range: merged.get(`${row},${column}`) ?? { top: row, left: column, bottom: row, right: column }, text, style, color: shown.color ?? style.font.color, numeric: shown.value.type === 'number' })
    items.set(row, list)
    if (text) fonts.request(`${text}#`, isSerif(style.font.name) ? 'serif' : 'sans', style.font.bold ? 'bold' : 'regular')
  }
  if (session.book.related(sheet.path, 'drawing').length > 0) notes.add(tr("시트 위의 그림과 차트는 PDF에 넣지 않았습니다. Excel에서 인쇄해 주세요."))
  if (Array.from(sheet.root.children).some((node) => node.localName === 'conditionalFormatting')) notes.add(tr("조건부 서식의 색은 PDF에 반영하지 않았습니다."))
  fonts.request(`${headerText(setup.header, sheet.name, 1, 1).join('')}${headerText(setup.footer, sheet.name, 1, 1).join('')} `)
  return { sheet, areas, items, covered, setup }
}

type Layout = { paper: [number, number]; scale: number; widths: Map<number, number>; heights: Map<number, number>; titles: number[]; pages: { rows: number[]; columns: number[] }[] }

const fontOf = (fonts: FontCache, style: CellStyle) => fonts.get(isSerif(style.font.name) ? 'serif' : 'sans', style.font.bold ? 'bold' : 'regular')

function wrapLines(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const piece of paragraph.split(/(?<=\s)/)) {
      if (measure((line + piece).trimEnd()) <= width || !line) {
        if (measure(piece.trimEnd()) <= width) {
          line += piece
          continue
        }
      } else {
        lines.push(line.trimEnd())
        line = ''
      }
      // 한 단어가 칸보다 길면 글자 단위로 나눕니다.
      for (const char of piece) {
        if (line && measure(line + char) > width) {
          lines.push(line)
          line = ''
        }
        line += char
      }
    }
    lines.push(line.trimEnd())
  }
  return lines
}

function layout(job: Job, fonts: FontCache): Layout {
  const { sheet, setup } = job
  const base = PAPER[setup.paper] ?? PAPER[9]
  const paper: [number, number] = setup.landscape ? [base[1], base[0]] : [base[0], base[1]]
  const room = [paper[0] - (setup.margins.left + setup.margins.right) * 72, paper[1] - (setup.margins.top + setup.margins.bottom) * 72]
  const widths = new Map<number, number>()
  const heights = new Map<number, number>()
  const title = /^(\d+):(\d+)$/.exec(setup.titleRows)
  const titles = title ? Array.from({ length: Number(title[2]) - Number(title[1]) + 1 }, (_, index) => Number(title[1]) - 1 + index) : []
  const width = (column: number) => widths.get(column) ?? widths.set(column, columnPoints(sheet.columnWidth(column))).get(column)!
  const height = (row: number) => {
    const known = heights.get(row)
    if (known !== undefined) return known
    const own = sheet.rowHeight(row)
    let value = own.hidden ? 0 : own.height
    if (!own.fixed && !own.hidden) {
      // 높이를 정하지 않은 줄은 내용에 맞춥니다.
      for (const item of job.items.get(row) ?? []) {
        if (!item.text || item.range.bottom !== item.range.top) continue
        const size = item.style.font.size
        const font = fontOf(fonts, item.style)
        let span = 0
        for (let column = item.range.left; column <= item.range.right; column += 1) span += width(column)
        const lines = item.style.align.wrap ? wrapLines(item.text, span - 4, (text) => font.widthOfTextAtSize(text, size)).length : 1
        value = Math.max(value, lines * size * 1.3 + 2)
      }
    }
    heights.set(row, value)
    return value
  }
  let scale = setup.scale / 100
  if (setup.fitWidth) {
    const widest = Math.max(...job.areas.map((area) => Array.from({ length: area.right - area.left + 1 }, (_, index) => width(area.left + index)).reduce((sum, value) => sum + value, 0)))
    scale = Math.min(1, Math.max(0.1, room[0] / Math.max(1, widest)))
  }
  const limit = [room[0] / scale + 0.01, room[1] / scale + 0.01]
  const split = (from: number, to: number, size: (index: number) => number, max: number, breaks: number[], reserved: number): number[][] => {
    const groups: number[][] = []
    let group: number[] = []
    let sum = 0
    for (let index = from; index <= to; index += 1) {
      const value = size(index)
      const full = sum + value > max - (groups.length > 0 ? reserved : 0)
      if (group.length > 0 && (full || breaks.includes(index))) {
        groups.push(group)
        group = []
        sum = 0
      }
      if (value > 0) group.push(index)
      sum += value
    }
    if (group.length > 0) groups.push(group)
    return groups
  }
  const reserved = titles.reduce((sum, row) => sum + height(row), 0)
  const pages = job.areas.flatMap((area) => {
    const columns = split(area.left, area.right, width, limit[0], setup.columnBreaks, 0)
    const rows = split(area.top, area.bottom, height, limit[1], setup.rowBreaks, reserved)
    // 아래로 먼저, 그다음 오른쪽으로. Excel의 기본 순서입니다.
    return columns.flatMap((group) => rows.map((lines, index) => ({ columns: group, rows: index > 0 && titles.length > 0 && !lines.includes(titles[0]) ? [...titles, ...lines] : lines })))
  })
  return { paper, scale, widths, heights, titles, pages }
}

/** Excel 머리말·꼬리말 부호를 왼쪽·가운데·오른쪽 글자로 풉니다. */
function headerText(source: string, sheet: string, page: number, total: number): [string, string, string] {
  const parts: [string, string, string] = ['', '', '']
  let at = 1
  const today = new Date()
  for (const [, code, plain] of source.matchAll(/&(\d+|"[^"]*"|K[0-9A-Fa-f]{6}|[A-Za-z&+-])|([^&]+)/g)) {
    if (plain) parts[at] += plain
    else if (code === 'L') at = 0
    else if (code === 'C') at = 1
    else if (code === 'R') at = 2
    else if (code === 'P') parts[at] += page
    else if (code === 'N') parts[at] += total
    else if (code === 'A') parts[at] += sheet
    else if (code === 'D') parts[at] += today.toLocaleDateString('sv')
    else if (code === '&') parts[at] += '&'
  }
  return parts
}

function draw(doc: PDFDocument, job: Job, plan: Layout, group: Layout['pages'][number], fonts: FontCache, number: number, total: number, notes: Set<string>): void {
  const page = doc.addPage(plan.paper)
  const { scale } = plan
  const { setup } = job
  const lefts = new Map<number, number>()
  const tops = new Map<number, number>()
  let x = setup.margins.left * 72
  const width = group.columns.reduce((sum, column) => sum + plan.widths.get(column)! * scale, 0)
  if (setup.centered) x = (plan.paper[0] - width) / 2
  for (const column of group.columns) {
    lefts.set(column, x)
    x += plan.widths.get(column)! * scale
  }
  let y = plan.paper[1] - setup.margins.top * 72
  for (const row of group.rows) {
    tops.set(row, y)
    y -= plan.heights.get(row)! * scale
  }
  const box = (range: Range) => {
    const columns = group.columns.filter((column) => column >= range.left && column <= range.right)
    const rows = group.rows.filter((row) => row >= range.top && row <= range.bottom)
    if (columns.length === 0 || rows.length === 0) return null
    const left = lefts.get(columns[0])!
    const top = tops.get(rows[0])!
    return { left, top, width: columns.reduce((sum, column) => sum + plan.widths.get(column)! * scale, 0), height: rows.reduce((sum, row) => sum + plan.heights.get(row)! * scale, 0) }
  }
  const visible = group.rows.flatMap((row) => (job.items.get(row) ?? []).filter((item) => lefts.has(item.column)))
  for (const item of visible) {
    if (!item.style.fill || job.covered.has(`${item.row},${item.column}`)) continue
    const area = box(item.range)
    if (area) page.drawRectangle({ x: area.left, y: area.top - area.height, width: area.width, height: area.height, color: color(item.style.fill) })
  }
  const busy = new Set(visible.filter((item) => item.text).map((item) => `${item.row},${item.column}`))
  for (const item of visible) if (item.text) write(item)
  for (const item of visible) {
    const area = box({ top: item.row, left: item.column, bottom: item.row, right: item.column })!
    const [left, right, top, bottom] = [area.left, area.left + area.width, area.top, area.top - area.height]
    const merge = job.covered.has(`${item.row},${item.column}`) || item.range.right > item.range.left || item.range.bottom > item.range.top ? job.sheet.merges().find((range) => inside(range, item.row, item.column)) : undefined
    const { borders } = item.style
    // 병합된 칸은 바깥쪽 선만 그립니다.
    if (borders.top && (!merge || merge.top === item.row)) line(borders.top, left, top, right, top)
    if (borders.bottom && (!merge || merge.bottom === item.row)) line(borders.bottom, left, bottom, right, bottom)
    if (borders.left && (!merge || merge.left === item.column)) line(borders.left, left, top, left, bottom)
    if (borders.right && (!merge || merge.right === item.column)) line(borders.right, right, top, right, bottom)
  }
  const small = fonts.get()
  for (const [source, height] of [[setup.header, plan.paper[1] - 0.3 * 72 - 8], [setup.footer, 0.3 * 72]] as const) {
    headerText(source, job.sheet.name, number, total).forEach((text, index) => {
      if (!text.trim()) return
      const size = small.widthOfTextAtSize(text, 9)
      small.draw(page, text, { x: index === 0 ? setup.margins.left * 72 : index === 1 ? (plan.paper[0] - size) / 2 : plan.paper[0] - setup.margins.right * 72 - size, y: height, size: 9 })
    })
  }

  function line(border: Border, x1: number, y1: number, x2: number, y2: number) {
    const kind = LINE[border.style] ?? LINE.thin
    const tone = color(border.color)
    const put = (dx: number, dy: number) => page.pushOperators(pushGraphicsState(), setStrokingRgbColor(tone.red, tone.green, tone.blue), setLineWidth(kind.width * Math.max(0.6, scale)), ...(kind.dash ? [setDashPattern(kind.dash, 0)] : []), moveTo(x1 + dx, y1 + dy), lineTo(x2 + dx, y2 + dy), stroke(), popGraphicsState())
    if (border.style === 'double') {
      const flat = y1 === y2
      put(flat ? 0 : -0.7, flat ? 0.7 : 0)
      put(flat ? 0 : 0.7, flat ? -0.7 : 0)
    } else put(0, 0)
  }

  function write(item: Item) {
    const area = box(item.range)
    if (!area) return
    const font = fontOf(fonts, item.style)
    let size = item.style.font.size * scale
    const { align } = item.style
    const horizontal = align.horizontal && align.horizontal !== 'general' ? align.horizontal : item.numeric ? 'right' : 'left'
    const pad = 2 * scale + align.indent * 7 * scale
    const measure = (text: string) => font.widthOfTextAtSize(text, size)
    let lines = align.wrap || item.text.includes('\n') ? wrapLines(item.text, Math.max(1, area.width - pad - 2 * scale), measure) : [item.text]
    let [left, span] = [area.left, area.width]
    const longest = Math.max(...lines.map(measure))
    if (lines.length === 1 && longest > area.width - pad) {
      if (item.numeric) {
        // 대신 쓴 글꼴이 조금 넓어 넘치는 숫자는 살짝 줄이고, 그래도 넘치면 Excel처럼 #으로 표시하고 알립니다.
        const fit = (area.width - 1) / longest
        if (fit >= 0.6) size *= Math.min(1, fit)
        else notes.add(tr("칸이 좁아 ###으로 표시된 숫자나 날짜가 있습니다. Excel에서 열 너비를 넓힌 뒤 다시 만들어 주세요."))
        if (fit < 0.6) lines = ['#'.repeat(Math.max(1, Math.floor(area.width / measure('#'))))]
      } else if (item.range.left === item.range.right && horizontal === 'left') {
        // 옆 칸이 비어 있으면 글자가 이어서 보입니다.
        for (let column = item.column + 1; span < longest + pad && lefts.has(column) && !busy.has(`${item.row},${column}`) && !job.covered.has(`${item.row},${column}`); column += 1) span += plan.widths.get(column)! * scale
      } else if (item.range.left === item.range.right && horizontal === 'center') {
        for (let step = 1; span < longest && lefts.has(item.column + step) && lefts.has(item.column - step) && !busy.has(`${item.row},${item.column + step}`) && !busy.has(`${item.row},${item.column - step}`); step += 1) {
          left -= plan.widths.get(item.column - step)! * scale
          span += (plan.widths.get(item.column - step)! + plan.widths.get(item.column + step)!) * scale
        }
      }
    }
    if (align.rotation === 255) lines = [...item.text]
    const step = size * 1.25
    if (align.rotation === 255 && lines.length * step > area.height) size *= area.height / (lines.length * step)
    const block = lines.length * step
    const first = align.vertical === 'top' ? area.top - size * 0.95 : align.vertical === 'center' ? area.top - (area.height - block) / 2 - size * 0.95 : area.top - area.height + block - size * 0.95 + size * 0.03
    page.pushOperators(pushGraphicsState(), rectangle(left, area.top - area.height, span, area.height), clip(), endPath())
    const rotate = align.rotation > 0 && align.rotation <= 90 ? align.rotation : align.rotation > 90 && align.rotation <= 180 ? 90 - align.rotation : 0
    lines.forEach((text, index) => {
      const length = measure(text)
      const at = align.rotation === 255 || horizontal === 'center' || horizontal === 'centerContinuous' || horizontal === 'distributed' ? left + (span - length) / 2 : horizontal === 'right' ? left + span - length - pad : left + pad
      const base = first - index * step
      if (rotate === 90) font.draw(page, text, { x: area.left + (area.width + size * 0.7) / 2, y: area.top - area.height + (area.height - length) / 2, size, rotate, color: color(item.color) })
      else font.draw(page, text, { x: at, y: base, size, rotate: rotate || undefined, color: color(item.color) })
      if (item.style.font.underline || item.style.font.strike) {
        const height = base + (item.style.font.strike ? size * 0.3 : -size * 0.12)
        const tone = color(item.color)
        page.pushOperators(setStrokingRgbColor(tone.red, tone.green, tone.blue), setLineWidth(size * 0.05), moveTo(at, height), lineTo(at + length, height), stroke())
      }
    })
    page.pushOperators(popGraphicsState())
  }
}
