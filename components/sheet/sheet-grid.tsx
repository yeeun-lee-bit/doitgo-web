'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { columnPoints } from '@/lib/sheet/pdf'
import { cellName, columnName, inside, type Range } from '@/lib/sheet/refs'
import type { SheetSession } from '@/lib/sheet/session'
import type { Border } from '@/lib/sheet/workbook'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

const HEAD = { width: 44, height: 24 }
const PX = 4 / 3
const EXTRA = { rows: 40, columns: 8 }

/** 줄·칸의 시작 위치 */
function offsets(count: number, size: (index: number) => number): Float64Array {
  const list = new Float64Array(count + 1)
  for (let index = 0; index < count; index += 1) list[index + 1] = list[index] + size(index)
  return list
}
function locate(list: Float64Array, value: number): number {
  let [low, high] = [0, list.length - 2]
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (list[middle] <= value) low = middle
    else high = middle - 1
  }
  return Math.max(0, low)
}
const css = (border: Border | undefined) => border && `${/medium|thick/.test(border.style) ? 2 : border.style === 'double' ? 3 : 1}px ${border.style === 'double' ? 'double' : /dash/i.test(border.style) ? 'dashed' : border.style === 'dotted' ? 'dotted' : 'solid'} #${border.color ?? '000000'}`

export type GridProps = {
  session: SheetSession
  version: number
  selection: Range
  cursor: { row: number; column: number }
  editing: string | null
  onSelect: (selection: Range, cursor: { row: number; column: number }) => void
  onEditing: (value: string | null) => void
  onCommit: (value: string, move: 'down' | 'right' | 'up' | 'left' | null) => boolean
  onSave: () => void
  onKey: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void
  onPaste: (text: string) => void
  onCopy: () => string
  onWidth: (column: number, width: number) => void
}

export function SheetGrid({ session, version, selection, cursor, editing, onSelect, onEditing, onCommit, onSave, onKey, onPaste, onCopy, onWidth }: GridProps) {
  const { sheet, book } = session
  const scroller = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const drag = useRef<{ row: number; column: number } | null>(null)
  const [view, setView] = useState({ top: 0, left: 0, width: 800, height: 500 })
  const used = useMemo(() => sheet.used(), [sheet, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const [rows, columns] = [Math.max(used.bottom + 1, cursor.row + 1) + EXTRA.rows, Math.max(used.right + 1, cursor.column + 1, 10) + EXTRA.columns]
  const tops = useMemo(() => offsets(rows, (row) => {
    const { height, fixed, hidden } = sheet.rowHeight(row)
    if (hidden) return 0
    if (fixed) return height * PX
    // 줄바꿈이 있는 칸은 내용이 보이도록 높이를 어림합니다.
    let lines = 1
    for (let column = 0; column <= Math.min(used.right, 60); column += 1) {
      const value = sheet.cell(row, column) ? sheet.value(row, column) : null
      if (value?.type === 'text' && String(value.value).includes('\n')) lines = Math.max(lines, String(value.value).split('\n').length)
    }
    return Math.max(height * PX, lines * 20)
  }), [sheet, version, rows]) // eslint-disable-line react-hooks/exhaustive-deps
  const lefts = useMemo(() => offsets(columns, (column) => columnPoints(sheet.columnWidth(column)) * PX), [sheet, version, columns]) // eslint-disable-line react-hooks/exhaustive-deps
  const merges = useMemo(() => sheet.merges(), [sheet, version]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const node = scroller.current
    if (!node) return
    const measure = () => setView({ top: node.scrollTop, left: node.scrollLeft, width: node.clientWidth, height: node.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // 커서가 보이도록 움직입니다.
  useEffect(() => {
    const node = scroller.current
    if (!node) return
    const [top, bottom, left, right] = [tops[cursor.row], tops[cursor.row + 1], lefts[cursor.column], lefts[cursor.column + 1]]
    if (top < node.scrollTop) node.scrollTop = top
    else if (bottom > node.scrollTop + node.clientHeight - HEAD.height) node.scrollTop = bottom - node.clientHeight + HEAD.height + 4
    if (left < node.scrollLeft) node.scrollLeft = left
    else if (right > node.scrollLeft + node.clientWidth - HEAD.width) node.scrollLeft = right - node.clientWidth + HEAD.width + 4
  }, [cursor, tops, lefts])

  const first = { row: locate(tops, view.top), column: locate(lefts, view.left) }
  const last = { row: Math.min(rows - 1, locate(tops, view.top + view.height) + 1), column: Math.min(columns - 1, locate(lefts, view.left + view.width) + 1) }
  const mergeAt = (row: number, column: number) => merges.find((range) => inside(range, row, column))
  const at = (event: React.PointerEvent | React.MouseEvent) => {
    const box = scroller.current!.getBoundingClientRect()
    const row = locate(tops, event.clientY - box.top + view.top - HEAD.height)
    const column = locate(lefts, event.clientX - box.left + view.left - HEAD.width)
    const merge = mergeAt(row, column)
    return merge ? { row: merge.top, column: merge.left } : { row, column }
  }
  /** 병합된 칸이 걸치면 선택도 함께 넓힙니다. */
  const grow = (a: { row: number; column: number }, b: { row: number; column: number }): Range => {
    let range = { top: Math.min(a.row, b.row), left: Math.min(a.column, b.column), bottom: Math.max(a.row, b.row), right: Math.max(a.column, b.column) }
    for (let changed = true; changed; ) {
      changed = false
      for (const merge of merges) {
        if (merge.top > range.bottom || merge.bottom < range.top || merge.left > range.right || merge.right < range.left) continue
        const next = { top: Math.min(range.top, merge.top), left: Math.min(range.left, merge.left), bottom: Math.max(range.bottom, merge.bottom), right: Math.max(range.right, merge.right) }
        if (JSON.stringify(next) !== JSON.stringify(range)) [range, changed] = [next, true]
      }
    }
    return range
  }
  const rect = (range: Range) => ({ top: tops[range.top] + HEAD.height, left: lefts[range.left] + HEAD.width, width: lefts[Math.min(columns, range.right + 1)] - lefts[range.left], height: tops[Math.min(rows, range.bottom + 1)] - tops[range.top] })

  const cells: React.ReactNode[] = []
  const drawn = new Set<string>()
  const paint = (row: number, column: number) => {
    const merge = mergeAt(row, column)
    const [r, c] = merge ? [merge.top, merge.left] : [row, column]
    if (drawn.has(`${r},${c}`)) return
    drawn.add(`${r},${c}`)
    if (!merge && !sheet.cell(r, c)) return
    const range = merge ?? { top: r, left: c, bottom: r, right: c }
    const box = rect(range)
    if (box.width <= 0 || box.height <= 0) return
    const style = book.style(sheet.styleId(r, c))
    const end = merge ? book.style(sheet.styleId(merge.bottom, merge.right)) : style
    const shown = session.display(r, c)
    const numeric = shown.value.type === 'number'
    const align = style.align.horizontal === 'center' || style.align.horizontal === 'centerContinuous' ? 'center' : style.align.horizontal === 'right' || (!style.align.horizontal && numeric) || (style.align.horizontal === 'general' && numeric) ? 'right' : style.align.horizontal === null && (shown.value.type === 'boolean' || shown.value.type === 'error') ? 'center' : 'left'
    // 옆 칸이 비어 있으면 글자가 이어져 보입니다.
    const spill = !merge && !numeric && !style.align.wrap && align === 'left' && sheet.value(r, c + 1).type === 'empty' && sheet.formula(r, c + 1) === null
    cells.push(
      <div
        key={`${r},${c}`}
        data-cell={cellName(r, c)}
        className={cn('pointer-events-none absolute flex px-[3px] leading-[1.25]', spill ? 'overflow-visible' : 'overflow-hidden')}
        style={{
          ...box, backgroundColor: style.fill ? `#${style.fill}` : merge ? '#fff' : undefined, color: `#${shown.color ?? style.font.color ?? '000000'}`,
          fontFamily: `"${style.font.name.replace(/["\\]/g, '')}", Pretendard Variable, Pretendard, sans-serif`, fontSize: style.font.size * PX, fontWeight: style.font.bold ? 700 : 400, fontStyle: style.font.italic ? 'italic' : undefined,
          textDecoration: [style.font.underline && 'underline', style.font.strike && 'line-through'].filter(Boolean).join(' ') || undefined,
          justifyContent: align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start', alignItems: style.align.vertical === 'top' ? 'flex-start' : style.align.vertical === 'center' ? 'center' : 'flex-end', textAlign: align,
          whiteSpace: style.align.wrap ? 'pre-wrap' : 'pre', overflowWrap: 'anywhere', paddingLeft: 3 + style.align.indent * 9,
          borderTop: css(style.borders.top), borderLeft: css(style.borders.left), borderRight: css(end.borders.right), borderBottom: css(end.borders.bottom), marginTop: style.borders.top ? -1 : 0, marginLeft: style.borders.left ? -1 : 0, zIndex: style.borders.top || style.borders.left ? 1 : undefined,
        }}
      >
        {shown.text}
      </div>,
    )
  }
  for (let row = first.row; row <= last.row; row += 1) for (let column = Math.max(0, first.column - 6); column <= last.column; column += 1) paint(row, column)

  const active = rect(mergeAt(cursor.row, cursor.column) ?? { top: cursor.row, left: cursor.column, bottom: cursor.row, right: cursor.column })
  const area = rect(selection)
  const lineRows = Array.from({ length: last.row - first.row + 1 }, (_, index) => first.row + index).filter((row) => tops[row + 1] > tops[row])
  const lineColumns = Array.from({ length: last.column - first.column + 1 }, (_, index) => first.column + index).filter((column) => lefts[column + 1] > lefts[column])

  const resize = (event: React.PointerEvent, column: number) => {
    event.preventDefault()
    event.stopPropagation()
    const [start, width] = [event.clientX, lefts[column + 1] - lefts[column]]
    const done = (up: PointerEvent) => {
      window.removeEventListener('pointerup', done)
      const next = Math.max(12, width + up.clientX - start)
      onWidth(column, next / 7)
    }
    window.addEventListener('pointerup', done)
  }

  return (
    <div data-compact className="relative h-full overflow-hidden bg-white text-black">
      <div
        ref={scroller}
        data-grid
        className="absolute inset-0 overflow-auto"
        onScroll={(event) => { const { scrollTop, scrollLeft } = event.currentTarget; setView((current) => ({ ...current, top: scrollTop, left: scrollLeft })) }}
        onPointerDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          if (event.button !== 0 || event.clientX - box.left > event.currentTarget.clientWidth || event.clientY - box.top > event.currentTarget.clientHeight || event.target === input.current) return
          const point = at(event)
          if (editing !== null && !onCommit(input.current?.value ?? editing, null)) return
          onSelect(event.shiftKey ? grow(cursor, point) : grow(point, point), event.shiftKey ? cursor : point)
          if (event.pointerType === 'mouse') drag.current = point
        }}
        // 누르는 즉시 입력 칸에 초점을 둡니다. 한 박자 늦으면 빠르게 친 글자가 사라집니다. 터치에서는 밀어서 넘길 때 자판이 뜨지 않습니다.
        onMouseDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect()
          if (event.button !== 0 || event.target === input.current || event.clientX - box.left > event.currentTarget.clientWidth || event.clientY - box.top > event.currentTarget.clientHeight) return
          event.preventDefault()
          input.current?.focus({ preventScroll: true })
        }}
        onPointerMove={(event) => {
          if (drag.current && event.buttons === 1) onSelect(grow(drag.current, at(event)), drag.current)
        }}
        onPointerUp={() => { drag.current = null }}
        onDoubleClick={() => { onEditing(session.source(cursor.row, cursor.column)) }}
      >
        <div className="relative" style={{ width: lefts[columns] + HEAD.width, height: tops[rows] + HEAD.height }}>
          {lineRows.map((row) => <div key={`r${row}`} className="pointer-events-none absolute left-0 border-b border-black/10" style={{ top: tops[row + 1] + HEAD.height - 1, width: lefts[columns] + HEAD.width }} />)}
          {lineColumns.map((column) => <div key={`c${column}`} className="pointer-events-none absolute top-0 border-r border-black/10" style={{ left: lefts[column + 1] + HEAD.width - 1, height: tops[rows] + HEAD.height }} />)}
          {cells}
          <div className="pointer-events-none absolute z-[2] border-2 border-foreground bg-foreground/5" style={{ ...area, left: area.left - 1, top: area.top - 1, width: area.width + 1, height: area.height + 1 }} />
          <textarea
            ref={input}
            aria-label={tr("{0} 칸 입력", [cellName(cursor.row, cursor.column)])}
            // 한글 조합이 끊기지 않도록 편집 전후에 같은 입력 칸을 계속 씁니다.
            value={editing ?? ''}
            onChange={(event) => onEditing(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.keyCode === 229) return
              if (editing !== null) {
                if (event.key === 'Enter' && !event.altKey) { event.preventDefault(); onCommit(event.currentTarget.value, event.shiftKey ? 'up' : 'down') }
                else if ((event.ctrlKey || event.metaKey) && /^s$/i.test(event.key)) { event.preventDefault(); if (onCommit(event.currentTarget.value, null)) onSave() }
                else if (event.key === 'Tab') { event.preventDefault(); onCommit(event.currentTarget.value, event.shiftKey ? 'left' : 'right') }
                else if (event.key === 'Escape') { event.preventDefault(); onEditing(null) }
                else if (event.key === 'Enter') { event.preventDefault(); const node = event.currentTarget; const [from, to] = [node.selectionStart, node.selectionEnd]; onEditing(`${node.value.slice(0, from)}\n${node.value.slice(to)}`) }
              } else onKey(event)
            }}
            onPaste={(event) => {
              if (editing !== null) return
              event.preventDefault()
              onPaste(event.clipboardData.getData('text/plain'))
            }}
            onCopy={(event) => {
              if (editing !== null) return
              event.preventDefault()
              event.clipboardData.setData('text/plain', onCopy())
            }}
            className={cn('absolute z-[3] resize-none overflow-hidden border-2 border-foreground bg-white px-[3px] py-[2px] text-[14px] leading-[1.25] text-black outline-none', editing === null && 'pointer-events-none opacity-0')}
            style={{ top: active.top - 1, left: active.left - 1, minWidth: active.width + 1, width: editing === null ? active.width + 1 : Math.max(active.width + 1, Math.min(420, (editing.length + 2) * 11)), height: Math.max(active.height + 1, editing?.includes('\n') ? (editing.split('\n').length + 0.5) * 19 : 0) }}
          />
        </div>
      </div>
      <div className="pointer-events-none absolute left-0 right-0 top-0 z-[4] overflow-hidden bg-[#f5f5f3]" style={{ height: HEAD.height }}>
        {lineColumns.map((column) => (
          <button key={column} type="button" tabIndex={-1} onClick={() => onSelect({ top: 0, bottom: Math.max(used.bottom, 0), left: column, right: column }, { row: 0, column })} className={cn('pointer-events-auto absolute top-0 h-full border-b border-r border-black/15 text-[12px]', column >= selection.left && column <= selection.right ? 'bg-black/15 font-semibold' : 'text-black/60')} style={{ left: lefts[column] + HEAD.width - view.left, width: lefts[column + 1] - lefts[column] }}>
            {columnName(column)}
            <span role="presentation" onPointerDown={(event) => resize(event, column)} className="absolute -right-1 top-0 h-full w-2 cursor-col-resize" />
          </button>
        ))}
      </div>
      <div className="pointer-events-none absolute bottom-0 left-0 top-0 z-[5] overflow-hidden bg-[#f5f5f3]" style={{ width: HEAD.width }}>
        {lineRows.map((row) => (
          <button key={row} type="button" tabIndex={-1} onClick={() => onSelect({ top: row, bottom: row, left: 0, right: Math.max(used.right, 0) }, { row, column: 0 })} className={cn('pointer-events-auto absolute left-0 w-full border-b border-r border-black/15 text-[12px]', row >= selection.top && row <= selection.bottom ? 'bg-black/15 font-semibold' : 'text-black/60')} style={{ top: tops[row] + HEAD.height - view.top, height: tops[row + 1] - tops[row] }}>{row + 1}</button>
        ))}
        <div className="absolute left-0 top-0 w-full border-b border-r border-black/15 bg-[#f5f5f3]" style={{ height: HEAD.height }} />
      </div>
    </div>
  )
}
