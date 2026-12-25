import { parseOperations, readPageContent } from '@/lib/pdf/content'
import { loadForEdit } from '@/lib/pdf/document'
import { destroyPdfDocument, loadPdfDocument } from '@/lib/pdf/pdfjs'
import type { Block, Cell, ParsedDocument, Paragraph, Run, Table } from './blocks'
import { tr } from '@/lib/i18n'

type Piece = { text: string; x: number; y: number; width: number; size: number; bold: boolean }
type Segment = { x0: number; y0: number; x1: number; y1: number }
type Matrix = [number, number, number, number, number, number]

/** 표의 괘선이 될 수 있는 가로·세로 선을 화면 좌표로 모읍니다. */
function collectLines(data: Uint8Array, toView: (x: number, y: number) => number[]): Segment[] {
  let ctm: Matrix = [1, 0, 0, 1, 0, 0]
  const stack: Matrix[] = []
  let path: Segment[] = []
  let point: [number, number] = [0, 0]
  let start: [number, number] = [0, 0]
  const lines: Segment[] = []
  const apply = (x: number, y: number) => toView(ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5])
  const add = (a: [number, number], b: [number, number]) => {
    const [x0, y0] = apply(...a)
    const [x1, y1] = apply(...b)
    path.push({ x0: Math.min(x0, x1), y0: Math.min(y0, y1), x1: Math.max(x0, x1), y1: Math.max(y0, y1) })
  }
  for (const { op, args } of parseOperations(data)) {
    const v = args.map((item) => (item.kind === 'number' ? item.value : 0))
    switch (op) {
      case 'q': stack.push(ctm); break
      case 'Q': ctm = stack.pop() ?? ctm; break
      case 'cm':
        ctm = [v[0] * ctm[0] + v[1] * ctm[2], v[0] * ctm[1] + v[1] * ctm[3], v[2] * ctm[0] + v[3] * ctm[2], v[2] * ctm[1] + v[3] * ctm[3], v[4] * ctm[0] + v[5] * ctm[2] + ctm[4], v[4] * ctm[1] + v[5] * ctm[3] + ctm[5]]
        break
      case 'm': point = start = [v[0], v[1]]; break
      case 'l': add(point, [v[0], v[1]]); point = [v[0], v[1]]; break
      case 'h': add(point, start); point = start; break
      case 're': {
        const [x, y, w, h] = v
        add([x, y], [x + w, y]); add([x + w, y], [x + w, y + h]); add([x, y + h], [x + w, y + h]); add([x, y], [x, y + h])
        break
      }
      case 'S': case 's': case 'B': case 'b': case 'B*': case 'b*': lines.push(...path); path = []; break
      // 얇게 칠한 사각형도 선으로 쓰는 문서가 많습니다.
      case 'f': case 'F': case 'f*': {
        const box = path.reduce((all, item) => ({ x0: Math.min(all.x0, item.x0), y0: Math.min(all.y0, item.y0), x1: Math.max(all.x1, item.x1), y1: Math.max(all.y1, item.y1) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity })
        if (path.length > 0 && path.length <= 5 && (box.x1 - box.x0 < 2.5 || box.y1 - box.y0 < 2.5)) lines.push(box)
        path = []
        break
      }
      case 'n': path = []; break
    }
  }
  return lines.filter((line) => (line.x1 - line.x0 < 2.5) !== (line.y1 - line.y0 < 2.5))
}

const cluster = (values: number[], gap = 2.5): number[] => {
  const sorted = [...values].sort((a, b) => a - b)
  const groups: number[][] = []
  for (const value of sorted) {
    const last = groups[groups.length - 1]
    if (last && value - last[last.length - 1] <= gap) last.push(value)
    else groups.push([value])
  }
  return groups.map((group) => group.reduce((sum, value) => sum + value, 0) / group.length)
}

type Grid = { box: Segment; xs: number[]; ys: number[]; horizontal: Segment[]; vertical: Segment[] }

function findGrids(lines: Segment[]): Grid[] {
  const parent = lines.map((_, index) => index)
  const root = (index: number): number => (parent[index] === index ? index : (parent[index] = root(parent[index])))
  const touch = (a: Segment, b: Segment) => a.x0 <= b.x1 + 2 && b.x0 <= a.x1 + 2 && a.y0 <= b.y1 + 2 && b.y0 <= a.y1 + 2
  if (lines.length > 6000) return []
  for (let a = 0; a < lines.length; a += 1) for (let b = a + 1; b < lines.length; b += 1) if (touch(lines[a], lines[b])) parent[root(a)] = root(b)
  const groups = new Map<number, Segment[]>()
  lines.forEach((line, index) => groups.set(root(index), [...(groups.get(root(index)) ?? []), line]))
  return [...groups.values()].flatMap((group): Grid[] => {
    const horizontal = group.filter((line) => line.y1 - line.y0 < 2.5)
    const vertical = group.filter((line) => line.x1 - line.x0 < 2.5)
    const xs = cluster(vertical.map((line) => (line.x0 + line.x1) / 2))
    const ys = cluster(horizontal.map((line) => (line.y0 + line.y1) / 2))
    if (xs.length < 2 || ys.length < 2 || (xs.length === 2 && ys.length === 2)) return []
    return [{ box: { x0: xs[0], y0: ys[0], x1: xs[xs.length - 1], y1: ys[ys.length - 1] }, xs, ys, horizontal, vertical }]
  })
}

function toLines(pieces: Piece[]): { pieces: Piece[]; y: number; size: number }[] {
  const lines: { pieces: Piece[]; y: number; size: number }[] = []
  for (const piece of [...pieces].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const line = lines.find((item) => Math.abs(item.y - piece.y) < Math.max(2, Math.min(item.size, piece.size) * 0.45))
    if (line) {
      line.pieces.push(piece)
      line.size = Math.max(line.size, piece.size)
    } else lines.push({ pieces: [piece], y: piece.y, size: piece.size })
  }
  lines.forEach((line) => line.pieces.sort((a, b) => a.x - b.x))
  return lines.sort((a, b) => a.y - b.y)
}

function lineRuns(pieces: Piece[]): Run[] {
  const runs: Run[] = []
  let right = 0
  for (const piece of pieces) {
    const gap = piece.x - right
    const last = runs[runs.length - 1]
    let text = piece.text
    if (last) {
      if (gap > piece.size * 2) text = `    ${text}`
      else if (gap > piece.size * 0.18 && !/\s$/.test(last.text) && !/^\s/.test(text)) text = ` ${text}`
    }
    const size = Math.round(piece.size * 2) / 2
    if (last && last.bold === (piece.bold || undefined) && last.size === size) last.text += text
    else runs.push({ text, size, bold: piece.bold || undefined })
    right = piece.x + piece.width
  }
  return runs
}

function linesToParagraphs(pieces: Piece[], left: number, right: number): Paragraph[] {
  return toLines(pieces).map((line) => {
    const first = line.pieces[0]
    const last = line.pieces[line.pieces.length - 1]
    const [before, after] = [first.x - left, right - last.x - last.width]
    const align = before > 12 && Math.abs(before - after) < Math.max(4, (right - left) * 0.02) ? 'center' : before > (right - left) * 0.4 && after < 6 ? 'right' : 'left'
    return { type: 'p', runs: lineRuns(line.pieces), align }
  })
}

function gridToTable(grid: Grid, pieces: Piece[]): Table {
  const { xs, ys } = grid
  const covers = (list: Segment[], position: number, from: number, to: number, axis: 'h' | 'v') => {
    const [lo, hi] = [from + (to - from) * 0.25, from + (to - from) * 0.75]
    return list.some((line) => (axis === 'h' ? Math.abs((line.y0 + line.y1) / 2 - position) < 2.6 && line.x0 <= lo && line.x1 >= hi : Math.abs((line.x0 + line.x1) / 2 - position) < 2.6 && line.y0 <= lo && line.y1 >= hi))
  }
  const columns = xs.length - 1
  const rowCount = ys.length - 1
  const used = Array.from({ length: rowCount }, () => Array.from({ length: columns }, () => false))
  const rows: Cell[][] = []
  for (let row = 0; row < rowCount; row += 1) {
    const cells: Cell[] = []
    for (let column = 0; column < columns; column += 1) {
      if (used[row][column]) continue
      let colSpan = 1
      while (column + colSpan < columns && !used[row][column + colSpan] && !covers(grid.vertical, xs[column + colSpan], ys[row], ys[row + 1], 'v')) colSpan += 1
      let rowSpan = 1
      grow: while (row + rowSpan < rowCount) {
        for (let c = column; c < column + colSpan; c += 1) {
          if (used[row + rowSpan][c] || covers(grid.horizontal, ys[row + rowSpan], xs[c], xs[c + 1], 'h')) break grow
          if (c > column && covers(grid.vertical, xs[c], ys[row + rowSpan], ys[row + rowSpan + 1], 'v')) break grow
        }
        rowSpan += 1
      }
      for (let r = 0; r < rowSpan; r += 1) for (let c = 0; c < colSpan; c += 1) used[row + r][column + c] = true
      const [x0, x1, y0, y1] = [xs[column], xs[column + colSpan], ys[row], ys[row + rowSpan]]
      const inside = pieces.filter((piece) => {
        const center = piece.x + Math.min(piece.width / 2, piece.size)
        const middle = piece.y - piece.size * 0.35
        return center >= x0 && center < x1 && middle >= y0 && middle < y1
      })
      cells.push({ blocks: linesToParagraphs(inside, x0 + 3, x1 - 3), colSpan, rowSpan })
    }
    rows.push(cells)
  }
  return { type: 'table', rows, widths: xs.slice(1).map((x, index) => x - xs[index]) }
}

/** 세로 괘선 없이 열만 맞춘 표(거래내역, 명세서)를 빈 간격으로 찾아냅니다. */
function freeText(pieces: Piece[], pageWidth: number): { y: number; items: Block[] }[] {
  const lines = toLines(pieces).map((line) => {
    const cells: Piece[][] = []
    for (const piece of line.pieces) {
      const last = cells[cells.length - 1]?.at(-1)
      if (last && piece.x - last.x - last.width < Math.max(3, piece.size * 0.75)) cells[cells.length - 1].push(piece)
      else cells.push([piece])
    }
    return { ...line, cells }
  })
  const parts: { y: number; items: Block[] }[] = []
  const flow = (line: (typeof lines)[number]) => parts.push({ y: line.y, items: linesToParagraphs(line.pieces, 42, pageWidth - 42) })
  for (let index = 0; index < lines.length; ) {
    let end = index
    while (end < lines.length && lines[end].cells.length >= 3 && (end === index || lines[end].y - lines[end - 1].y < lines[end].size * 4)) end += 1
    if (end - index < 3) {
      flow(lines[index])
      index += 1
      continue
    }
    const rows = lines.slice(index, end)
    const spans = rows.flatMap((row) => row.cells.map((cell) => ({ from: cell[0].x, to: cell.at(-1)!.x + cell.at(-1)!.width }))).sort((a, b) => a.from - b.from)
    const columns: { from: number; to: number }[] = []
    for (const span of spans) {
      const last = columns[columns.length - 1]
      if (last && span.from < last.to - 0.5) last.to = Math.max(last.to, span.to)
      else columns.push({ ...span })
    }
    const holds = (row: (typeof rows)[number], column: { from: number; to: number }) => row.cells.some((cell) => cell[0].x >= column.from - 0.6 && cell[0].x < column.to + 0.6)
    // 제목은 왼쪽, 금액은 오른쪽 맞춤이라 갈라진 열은 같은 행에 동시에 나타나지 않으면 합칩니다.
    for (let position = 0; position + 1 < columns.length; ) {
      const [left, right] = [columns[position], columns[position + 1]]
      if (rows.some((row) => holds(row, left) && holds(row, right))) position += 1
      else {
        left.to = right.to
        columns.splice(position + 1, 1)
      }
    }
    if (columns.length < 3) {
      rows.forEach(flow)
    } else {
      parts.push({
        y: rows[0].y,
        items: [{
          type: 'table',
          widths: columns.map((column, position) => (columns[position + 1]?.from ?? column.to + 4) - column.from),
          rows: rows.map((row) => columns.map((column) => {
            const cells = row.cells.filter((cell) => cell[0].x >= column.from - 0.6 && cell[0].x < column.to + 0.6)
            return { blocks: [{ type: 'p', runs: lineRuns(cells.flat()) }], colSpan: 1, rowSpan: 1 }
          })),
        }],
      })
    }
    index = end
  }
  return parts
}

/** PDF에는 문단·표 정보가 없으므로 글자 위치와 괘선으로 다시 추정합니다. */
export async function parsePdf(bytes: Uint8Array, onProgress?: (done: number, total: number) => void): Promise<ParsedDocument> {
  const view = await loadPdfDocument(bytes)
  const doc = await loadForEdit(bytes)
  const blocks: Block[] = []
  const warnings = new Set([tr("PDF에는 문단과 표의 구조가 없어 글자 위치와 괘선으로 추정했습니다. 줄바꿈과 표 모양을 확인해 주세요."), tr("PDF 안의 그림은 옮기지 않았습니다.")])
  let page: ParsedDocument['page']
  let empty = 0
  try {
    for (let number = 1; number <= view.numPages; number += 1) {
      onProgress?.(number, view.numPages)
      const source = await view.getPage(number)
      const viewport = source.getViewport({ scale: 1 })
      page ??= { width: viewport.width, height: viewport.height, margin: 42 }
      await source.getOperatorList()
      const content = await source.getTextContent()
      const bold = new Map<string, boolean>()
      const pieces = content.items.flatMap((item): Piece[] => {
        if (!('str' in item) || !item.str.trim()) return []
        if (!bold.has(item.fontName)) {
          let name = ''
          try {
            name = (source.commonObjs.get(item.fontName) as { name?: string })?.name ?? ''
          } catch {
            // 글꼴 정보를 아직 읽지 못한 경우 보통 굵기로 둡니다.
          }
          bold.set(item.fontName, /bold|black|heavy/i.test(name))
        }
        const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5])
        return [{ text: item.str, x, y, width: item.width, size: Math.hypot(item.transform[2], item.transform[3]) || item.height, bold: bold.get(item.fontName)! }]
      })
      if (pieces.length === 0) empty += 1
      const data = readPageContent(doc.getPage(number - 1))
      const grids = data ? findGrids(collectLines(data, (x, y) => viewport.convertToViewportPoint(x, y))) : []
      const inside = (piece: Piece) => grids.find(({ box }) => piece.x >= box.x0 - 2 && piece.x < box.x1 && piece.y >= box.y0 && piece.y <= box.y1 + 2)
      const free = pieces.filter((piece) => !inside(piece))
      if (number > 1) blocks.push({ type: 'break' })
      const parts: { y: number; items: Block[] }[] = grids.map((grid) => ({ y: grid.box.y0, items: [gridToTable(grid, pieces.filter((piece) => inside(piece) === grid))] }))
      parts.push(...freeText(free, viewport.width))
      parts.sort((a, b) => a.y - b.y).forEach((part) => blocks.push(...part.items))
      source.cleanup()
    }
  } finally {
    await destroyPdfDocument(view)
  }
  if (empty === view.numPages) throw new Error(tr("글자가 없는 스캔 PDF입니다. 먼저 문자 인식(OCR)을 실행한 뒤 변환해 주세요."))
  if (empty > 0) warnings.add(tr("글자가 없는 {0}쪽은 빈 쪽으로 옮겼습니다. 문자 인식(OCR)을 먼저 실행하면 글자를 옮길 수 있습니다.", [empty]))
  return { blocks, warnings: [...warnings], page }
}
