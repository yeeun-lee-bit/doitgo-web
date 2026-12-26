'use client'

import { useEffect, useRef, useState } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Bold, FileDown, Italic, ListFilter, LoaderCircle, Plus, Printer, Redo2, Save, TableCellsMerge, Underline, Undo2, WrapText, X } from 'lucide-react'
import { FileDrop } from '@/components/doitgo/file-drop'
import { Modal } from '@/components/doitgo/modal'
import { useToast } from '@/components/doitgo/toast'
import { DraftList } from '@/components/hwp/draft-list'
import { useDraft } from '@/components/hwp/use-draft'
import { SheetDataDialog, type DataTool } from '@/components/sheet/sheet-data-dialog'
import { SheetGrid } from '@/components/sheet/sheet-grid'
import { Button } from '@/components/ui/button'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { MIME } from '@/lib/convert/source'
import type { Draft } from '@/lib/db'
import { blobFromBytes, saveOutputDocument, updateOutputDocument } from '@/lib/documents'
import { baseName, uid } from '@/lib/format'
import { cellName, MAX_COLUMNS, MAX_ROWS, rangeName, type Range } from '@/lib/sheet/refs'
import { SheetSession } from '@/lib/sheet/session'
import type { StylePatch } from '@/lib/sheet/workbook'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

const FORMATS: { label: string; code: string }[] = [
  { label: tr("일반"), code: 'General' }, { label: '1,234', code: '#,##0' }, { label: '1,234.50', code: '#,##0.00' }, { label: '₩1,234', code: '"₩"#,##0' }, { label: '12%', code: '0%' }, { label: '2026-12-25', code: 'yyyy-mm-dd' }, { label: '2026. 12. 25.', code: 'yyyy". "m". "d"."' }, { label: tr("글자"), code: '@' },
]
const tool = 'inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-[3px] border border-transparent px-1.5 text-[12px] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-35'
const picker = 'h-8 rounded-[3px] border border-border bg-background px-1.5 text-[12px]'
type Point = { row: number; column: number }

export function SheetEditor({ initial }: { initial?: { name: string; bytes: Uint8Array } | null }) {
  const { toast } = useToast()
  const { recoverable, schedule, discard, refresh: refreshDrafts } = useDraft('sheet')
  const sessionRef = useRef<SheetSession | null>(null)
  const savedRef = useRef<Record<string, string>>({})
  const loadedRef = useRef<unknown>(null)
  const [opened, setOpened] = useState<{ key: string; name: string } | null>(null)
  const [version, setVersion] = useState(0)
  const [cursor, setCursor] = useState<Point>({ row: 0, column: 0 })
  const [selection, setSelection] = useState<Range>({ top: 0, left: 0, bottom: 0, right: 0 })
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [dirty, setDirty] = useState(false)
  const [data, setData] = useState<DataTool | null>(null)
  const [printing, setPrinting] = useState(false)
  const [naming, setNaming] = useState<{ index: number | null; value: string } | null>(null)

  const typing = editing !== null

  useEffect(() => {
    if (!dirty && !typing) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, typing])

  const fail = (title: string, error: unknown) => toast({ title, description: error instanceof Error ? error.message : undefined, tone: 'error' })

  const open = async (name: string, bytes: Uint8Array, draft?: Draft) => {
    setBusy(tr("파일을 여는 중"))
    try {
      const session = await SheetSession.open(draft ? name.replace(/\.(csv|tsv|txt)$/i, '.xlsx') : name, bytes)
      sessionRef.current = session
      savedRef.current = {}
      setCursor({ row: 0, column: 0 })
      setSelection({ top: 0, left: 0, bottom: 0, right: 0 })
      setEditing(null)
      setDirty(Boolean(draft))
      setOpened({ key: draft?.id ?? uid('sheet'), name })
      setVersion((value) => value + 1)
    } catch (error) {
      fail(tr("파일을 열지 못했습니다"), error)
    } finally {
      setBusy(null)
    }
  }
  useEffect(() => {
    if (!initial || loadedRef.current === initial) return
    loadedRef.current = initial
    void open(initial.name, initial.bytes)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial])

  const changed = () => {
    const session = sessionRef.current
    if (!session || !opened) return
    setDirty(true)
    setVersion((value) => value + 1)
    const { key, name } = opened
    schedule(() => (sessionRef.current === session ? { id: key, name, bytes: session.draft() } : null))
  }
  const act = (action: (session: SheetSession) => void): boolean => {
    const session = sessionRef.current
    if (!session) return false
    try {
      action(session)
      changed()
      return true
    } catch (error) {
      setVersion((value) => value + 1)
      fail(tr("바꾸지 못했습니다"), error)
      return false
    }
  }
  const runData = (action: () => string): boolean => {
    let title = ''
    const done = act(() => { title = action() })
    if (done) toast({ title, tone: 'success' })
    return done
  }

  const select = (range: Range, point: Point) => {
    setSelection(range)
    setCursor(point)
  }
  const moveTo = (row: number, column: number, extend = false) => {
    const session = sessionRef.current
    if (!session) return
    const next = { row: Math.max(0, Math.min(MAX_ROWS - 1, row)), column: Math.max(0, Math.min(MAX_COLUMNS - 1, column)) }
    if (extend) {
      setSelection({ top: Math.min(cursor.row, next.row), bottom: Math.max(cursor.row, next.row), left: Math.min(cursor.column, next.column), right: Math.max(cursor.column, next.column) })
      return
    }
    const merge = session.sheet.merges().find((range) => next.row >= range.top && next.row <= range.bottom && next.column >= range.left && next.column <= range.right)
    const point = merge ? { row: merge.top, column: merge.left } : next
    select(merge ?? { top: point.row, left: point.column, bottom: point.row, right: point.column }, point)
  }
  const step = (direction: 'down' | 'right' | 'up' | 'left') => {
    const session = sessionRef.current!
    const merge = session.sheet.merges().find((range) => range.top === cursor.row && range.left === cursor.column)
    let [row, column] = [cursor.row, cursor.column]
    if (direction === 'down') do row = (row === cursor.row && merge ? merge.bottom : row) + 1; while (session.sheet.rowHeight(row).hidden)
    else if (direction === 'up') do row -= 1; while (row > 0 && session.sheet.rowHeight(row).hidden)
    else if (direction === 'right') column = (merge?.right ?? column) + 1
    else column -= 1
    moveTo(row, column)
  }
  const commit = (value: string, direction: 'down' | 'right' | 'up' | 'left' | null): boolean => {
    const session = sessionRef.current
    if (!session) return true
    if (value !== session.source(cursor.row, cursor.column) && !act((current) => current.type(cursor.row, cursor.column, value))) return false
    setEditing(null)
    if (direction) step(direction)
    return true
  }
  // 입력 중에 저장·서식·시트 전환 같은 다른 단추를 누르면 먼저 셀에 반영합니다. 반영하지 못하면 그 단추도 멈춥니다.
  const settle = (event: React.SyntheticEvent<HTMLDivElement>) => {
    if (editing === null || (event.target as Element).closest('[data-grid], [data-formula]')) return
    if (commit(editing, null)) return
    event.preventDefault()
    event.stopPropagation()
  }
  const history = (kind: 'undo' | 'redo') => {
    if (sessionRef.current?.[kind]()) changed()
  }
  const active = sessionRef.current
  const style = active && opened ? active.book.style(active.sheet.styleId(cursor.row, cursor.column)) : null
  const format = (patch: StylePatch) => act((session) => session.format(selection, patch))

  const onKey = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const command = event.ctrlKey || event.metaKey
    const key = event.key
    const arrows: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    if (command && /^z$/i.test(key)) { event.preventDefault(); history(event.shiftKey ? 'redo' : 'undo') }
    else if (command && /^y$/i.test(key)) { event.preventDefault(); history('redo') }
    else if (command && /^b$/i.test(key)) { event.preventDefault(); format({ bold: !style?.font.bold }) }
    else if (command && /^i$/i.test(key)) { event.preventDefault(); format({ italic: !style?.font.italic }) }
    else if (command && /^s$/i.test(key)) { event.preventDefault(); void save('xlsx') }
    else if (command && /^d$/i.test(key)) { event.preventDefault(); act((session) => session.fill(selection, 'down')) }
    else if (arrows[key]) {
      event.preventDefault()
      const [rows, columns] = arrows[key]
      if (event.shiftKey) {
        const [edgeRow, edgeColumn] = [selection.bottom > cursor.row ? selection.bottom : selection.top, selection.right > cursor.column ? selection.right : selection.left]
        moveTo(edgeRow + rows, edgeColumn + columns, true)
      } else step(key === 'ArrowDown' ? 'down' : key === 'ArrowUp' ? 'up' : key === 'ArrowLeft' ? 'left' : 'right')
    } else if (key === 'Enter' || key === 'Tab') { event.preventDefault(); step(key === 'Enter' ? (event.shiftKey ? 'up' : 'down') : event.shiftKey ? 'left' : 'right') }
    else if (key === 'F2') { event.preventDefault(); setEditing(active?.source(cursor.row, cursor.column) ?? '') }
    else if (key === 'Delete' || key === 'Backspace') { event.preventDefault(); act((session) => session.clear(selection)) }
    else if (key === 'Home') { event.preventDefault(); moveTo(command ? 0 : cursor.row, 0) }
    else if (key === 'PageDown' || key === 'PageUp') { event.preventDefault(); moveTo(cursor.row + (key === 'PageDown' ? 20 : -20), cursor.column) }
  }
  const copy = () => {
    if (!active) return ''
    return Array.from({ length: selection.bottom - selection.top + 1 }, (_, r) => Array.from({ length: selection.right - selection.left + 1 }, (_, c) => {
      const text = active.display(selection.top + r, selection.left + c).text.trim()
      return /[\t\n"]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
    }).join('\t')).join('\n')
  }

  const save = async (kind: 'xlsx' | 'csv' | 'pdf') => {
    const session = sessionRef.current
    if (!session || !opened || busy) return
    setBusy(kind === 'xlsx' ? tr("저장하고 다시 열어 확인하는 중") : tr("내보내는 중"))
    try {
      await new Promise((resolve) => setTimeout(resolve, 30))
      let bytes: Uint8Array
      let pageCount: number | undefined
      let notes: string[] = []
      if (kind === 'xlsx') ({ bytes, notes } = session.save())
      else if (kind === 'csv') {
        bytes = session.csv()
        notes = [tr("‘{0}’ 시트의 값만 담았습니다. 서식과 수식은 들어가지 않습니다.", [session.sheet.name])]
      } else {
        const { sheetToPdf } = await import('@/lib/sheet/pdf')
        ;({ bytes, pageCount, notes } = await sheetToPdf(session, [session.sheet], baseName(opened.name)))
      }
      const blob = blobFromBytes(bytes, MIME[kind])
      const activity = { type: 'edit' as const, title: opened.name, detail: tr("Excel 편집 → {0}", [kind.toUpperCase()]) }
      const id = kind === 'xlsx' ? kind : `${kind}:${session.sheet.path}`
      const saved = (savedRef.current[id] ? await updateOutputDocument(savedRef.current[id], { blob, pageCount, activity }) : null) ??
        (await saveOutputDocument({ name: `${baseName(opened.name).replace(/\s*\((?:편집|edited)\)$/, '')} ${tr("(편집)")}.${kind}`, blob, kind: kind === 'pdf' ? 'converted' : 'file', pageCount, activity }))
      savedRef.current[id] = saved.id
      if (kind === 'xlsx') {
        setDirty(false)
        await discard(opened.key)
      }
      setVersion((value) => value + 1)
      toast({ title: tr("내 문서에 저장했습니다"), description: [saved.name, ...notes].join(' · '), tone: 'success' })
    } catch (error) {
      fail(tr("저장하지 못했습니다"), error)
    } finally {
      setBusy(null)
    }
  }

  if (!opened || !active) {
    return (
      <div className="mt-6">
        <DraftList drafts={recoverable} disabled={busy !== null} onOpen={(draft) => void open(draft.name, draft.bytes, draft)} onDiscard={(draft) => void discard(draft.id)} />
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <FileDrop
              accept=".xlsx,.csv"
              disabled={busy !== null}
              onFiles={(files) => {
                const file = files[0]
                if (!file) return
                if (file.size > MAX_FILE_SIZE) toast({ title: tr("파일이 너무 큽니다"), description: tr("파일당 50MB 이하만 사용할 수 있습니다."), tone: 'error' })
                else void file.arrayBuffer().then((buffer) => open(file.name, new Uint8Array(buffer)))
              }}
              title={busy ?? tr("고칠 Excel 문서(XLSX) 또는 CSV를 선택하세요")}
              hint={tr("고친 셀만 바꾸고 나머지 서식은 원본 그대로 둡니다 · 최대 50MB")}
            />
          </div>
          <div className="text-[14px] leading-relaxed text-muted-foreground lg:col-span-5">
            <p className="eyebrow">{tr("할 수 있는 것")}</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4">
              <li>{tr("셀·수식 입력, 글자·칸 서식, 병합, 줄·칸·시트 넣기와 지우기")}</li>
              <li>{tr("정렬, 필터, 중복 제거, 다른 파일의 자료 합치기")}</li>
              <li>{tr("인쇄 영역과 용지 방향을 지킨 PDF, CSV 내보내기")}</li>
            </ul>
            <p className="eyebrow mt-5">{tr("아직 할 수 없는 것")}</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4">
              <li>{tr("차트·그림·피벗·조건부 서식 편집. 파일 안에는 그대로 남지만 화면에는 보이지 않습니다.")}</li>
              <li>{tr("매크로 문서(XLSM), 예전 형식(XLS), 암호가 걸린 문서")}</li>
            </ul>
          </div>
        </div>
      </div>
    )
  }

  const shown = editing ?? active.source(cursor.row, cursor.column)
  const merged = active.sheet.merges().some((range) => range.top <= selection.bottom && range.bottom >= selection.top && range.left <= selection.right && range.right >= selection.left)
  const structure = (axis: 'row' | 'column', remove: boolean) => act((session) => session.restructure({ axis, remove, at: axis === 'row' ? selection.top : selection.left, count: axis === 'row' ? selection.bottom - selection.top + 1 : selection.right - selection.left + 1 }))
  const numbers = (() => {
    let [sum, count] = [0, 0]
    if ((selection.bottom - selection.top + 1) * (selection.right - selection.left + 1) > 20_000 || rangeName(selection) === cellName(cursor.row, cursor.column)) return null
    for (let row = selection.top; row <= selection.bottom; row += 1) for (let column = selection.left; column <= selection.right; column += 1) {
      const value = active.value(row, column)
      if (value.type === 'number') [sum, count] = [sum + Number(value.value), count + 1]
    }
    return count > 0 ? tr("숫자 {0}개 · 합계 {1}", [count, Number(sum.toPrecision(12)).toLocaleString('en-US')]) : null
  })()

  return (
    <div onClickCapture={settle} className="workbench lg:mt-4">
      <div className="flex items-center gap-1.5 border-b border-border px-3 py-2 max-lg:px-2 max-lg:py-1.5 lg:flex-wrap">
        <span className="mr-auto min-w-0 truncate text-[14px] font-medium">{opened.name}{dirty ? <span className="ml-2 font-mono text-[12px] text-muted-foreground max-sm:hidden">{tr("저장되지 않은 변경")}</span> : null}</span>
        {busy ? <span role="status" className="text-[12px] text-muted-foreground max-sm:sr-only">{busy}</span> : null}
        <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save('csv')}><FileDown aria-hidden="true" className="size-3.5 max-sm:hidden" />CSV</Button>
        <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save('pdf')}><FileDown aria-hidden="true" className="size-3.5 max-sm:hidden" />PDF</Button>
        <Button type="button" size="sm" aria-label={tr("{0}로 저장", ['XLSX'])} disabled={busy !== null} onClick={() => void save('xlsx')}>{busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Save aria-hidden="true" className="size-3.5" />}<span className="max-sm:hidden">{tr("{0}로 저장", ['XLSX'])}</span><span aria-hidden="true" className="sm:hidden">{tr("저장")}</span></Button>
        <Button type="button" variant="outline" size="sm" className="max-lg:order-first max-lg:border-0" aria-label={tr("문서 닫기")} onClick={() => { if ((!dirty && !typing) || window.confirm(tr("저장하지 않은 변경이 사라집니다. 다른 문서를 열까요?"))) { void discard(opened.key).then(refreshDrafts); sessionRef.current = null; setOpened(null); setDirty(false) } }}><X aria-hidden="true" className="size-3.5" /></Button>
      </div>
      <div role="toolbar" aria-label={tr("서식 도구")} className="scroll-slim flex items-center gap-0.5 overflow-x-auto border-b border-border px-2 py-1">
        <button type="button" className={tool} aria-label={tr("실행 취소")} title={tr("실행 취소")} disabled={!active.canUndo} onClick={() => history('undo')}><Undo2 className="size-4" /></button>
        <button type="button" className={tool} aria-label={tr("다시 실행")} title={tr("다시 실행")} disabled={!active.canRedo} onClick={() => history('redo')}><Redo2 className="size-4" /></button>
        <span className="mx-1 h-5 w-px shrink-0 bg-border" />
        {([['bold', Bold, tr("굵게"), style?.font.bold], ['italic', Italic, tr("기울임"), style?.font.italic], ['underline', Underline, tr("밑줄"), style?.font.underline]] as const).map(([name, Icon, label, on]) => <button key={name} type="button" className={cn(tool, on && 'border-border bg-muted')} aria-pressed={Boolean(on)} aria-label={label} title={label} onClick={() => format({ [name]: !on })}><Icon className="size-4" /></button>)}
        <input type="number" min={6} max={72} aria-label={tr("글자 크기")} title={tr("글자 크기")} value={style?.font.size ?? 11} onChange={(event) => { const size = Number(event.target.value); if (size >= 6 && size <= 72) format({ size }) }} className={cn(picker, 'w-14')} />
        <label className={cn(tool, 'relative')} title={tr("글자 색")}><span className="border-b-[3px] px-0.5 font-bold leading-none" style={{ borderColor: `#${style?.font.color ?? '000000'}` }}>A</span><input type="color" aria-label={tr("글자 색")} value={`#${(style?.font.color ?? '000000').toLowerCase()}`} onChange={(event) => format({ color: event.target.value })} className="absolute inset-0 cursor-pointer opacity-0" /></label>
        <label className={cn(tool, 'relative')} title={tr("칸 색")}><span className="size-4 border border-black/30" style={{ backgroundColor: style?.fill ? `#${style.fill}` : 'transparent' }} /><input type="color" aria-label={tr("칸 색")} value={`#${(style?.fill ?? 'ffffff').toLowerCase()}`} onChange={(event) => format({ fill: event.target.value.toLowerCase() === '#ffffff' ? null : event.target.value })} className="absolute inset-0 cursor-pointer opacity-0" /></label>
        <span className="mx-1 h-5 w-px shrink-0 bg-border" />
        {([['left', AlignLeft, tr("왼쪽 맞춤")], ['center', AlignCenter, tr("가운데 맞춤")], ['right', AlignRight, tr("오른쪽 맞춤")]] as const).map(([value, Icon, label]) => <button key={value} type="button" className={cn(tool, style?.align.horizontal === value && 'border-border bg-muted')} aria-pressed={style?.align.horizontal === value} aria-label={label} title={label} onClick={() => format({ horizontal: style?.align.horizontal === value ? null : value })}><Icon className="size-4" /></button>)}
        <button type="button" className={cn(tool, style?.align.wrap && 'border-border bg-muted')} aria-pressed={style?.align.wrap ?? false} aria-label={tr("자동 줄바꿈")} title={tr("자동 줄바꿈")} onClick={() => format({ wrap: !style?.align.wrap })}><WrapText className="size-4" /></button>
        <button type="button" className={cn(tool, merged && 'border-border bg-muted')} aria-pressed={merged} aria-label={merged ? tr("병합 풀기") : tr("칸 병합")} title={merged ? tr("병합 풀기") : tr("칸 병합")} onClick={() => {
          if (merged) act((session) => session.apply((sheet) => { sheet.unmerge(selection) }))
          else {
            const loss = active.sheet.mergeLoss(selection)
            if (loss === 0 || window.confirm(tr("왼쪽 위 칸이 아닌 {0}칸의 내용이 지워집니다. 병합할까요?", [loss]))) act((session) => session.apply((sheet) => sheet.merge(selection)))
          }
        }}><TableCellsMerge className="size-4" /></button>
        <select aria-label={tr("테두리")} value="" onChange={(event) => { const [kind, weight] = event.target.value.split('-') as ['all' | 'outer' | 'none', 'thin' | 'medium' | undefined]; act((session) => session.apply((sheet) => sheet.outline(selection, kind, weight ?? 'thin'))) }} className={picker}>
          <option value="" disabled>{tr("테두리")}</option><option value="all">{tr("모든 테두리")}</option><option value="outer">{tr("바깥 테두리")}</option><option value="outer-medium">{tr("굵은 바깥 테두리")}</option><option value="none">{tr("테두리 없음")}</option>
        </select>
        <select aria-label={tr("숫자 형식")} value={FORMATS.some((item) => item.code === style?.format) ? style!.format : ''} onChange={(event) => format({ format: event.target.value })} className={cn(picker, 'max-w-32')}>
          <option value="" disabled>{style?.format ?? ''}</option>{FORMATS.map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
        </select>
        <select aria-label={tr("줄과 칸")} value="" onChange={(event) => { const [axis, kind] = event.target.value.split('-'); structure(axis as 'row' | 'column', kind === 'remove') }} className={picker}>
          <option value="" disabled>{tr("줄·칸")}</option><option value="row-add">{tr("위에 줄 넣기")}</option><option value="row-remove">{tr("고른 줄 지우기")}</option><option value="column-add">{tr("왼쪽에 칸 넣기")}</option><option value="column-remove">{tr("고른 칸 지우기")}</option>
        </select>
        <span className="mx-1 h-5 w-px shrink-0 bg-border" />
        <button type="button" className={cn(tool, 'whitespace-nowrap')} onClick={() => setData('sort')}><ListFilter className="size-4" />{tr("자료 정리")}</button>
        <button type="button" className={cn(tool, 'whitespace-nowrap')} onClick={() => setPrinting(true)}><Printer className="size-4" />{tr("인쇄 설정")}</button>
      </div>
      <div className="flex items-center gap-2 border-b border-border px-2 py-1">
        <span className="w-20 shrink-0 text-center font-mono text-[12px]">{rangeName(selection)}</span>
        <input data-formula aria-label={tr("셀 내용")} value={shown} onChange={(event) => setEditing(event.target.value)} onKeyDown={(event) => { if (event.nativeEvent.isComposing) return; if (event.key === 'Enter') { event.preventDefault(); commit(event.currentTarget.value, 'down') } if (event.key === 'Escape') setEditing(null) }} className="h-8 min-w-0 flex-1 rounded-[3px] border border-border bg-background px-2 text-[14px] outline-none focus:border-foreground" />
        {editing !== null ? <Button type="button" size="sm" onClick={() => commit(editing, null)}>{tr("적용")}</Button> : null}
      </div>
      <div className="h-[62dvh] min-h-80 max-lg:h-auto max-lg:min-h-0 max-lg:flex-1">
        <SheetGrid session={active} version={version} selection={selection} cursor={cursor} editing={editing} onSelect={select} onEditing={setEditing} onCommit={commit} onKey={onKey} onSave={() => void save('xlsx')} onCopy={copy} onPaste={(text) => { if (text) act((session) => { const range = session.paste(cursor.row, cursor.column, text); setSelection(range) }) }} onWidth={(column, width) => act((session) => session.apply((sheet) => sheet.setColumnWidth(column, width)))} />
      </div>
      <div className="flex items-center gap-1 border-t border-border px-2 py-1.5">
        <div role="tablist" aria-label={tr("시트")} className="scroll-slim flex min-w-0 items-center gap-1 overflow-x-auto">
          {active.book.sheets.map((sheet, index) => sheet.hidden ? null : (
            <button key={sheet.path} type="button" role="tab" aria-selected={index === active.active} onClick={() => { active.active = index; setEditing(null); moveTo(0, 0); setVersion((value) => value + 1) }} onDoubleClick={() => setNaming({ index, value: sheet.name })} className={cn('h-7 max-w-44 shrink-0 truncate rounded-[3px] px-3 text-[12px]', index === active.active ? 'bg-foreground text-background' : 'hover:bg-muted')}>{sheet.name}</button>
          ))}
        </div>
        <button type="button" aria-label={tr("시트 추가")} title={tr("시트 추가")} onClick={() => setNaming({ index: null, value: '' })} className={tool}><Plus className="size-4" /></button>
        {numbers ? <span className="ml-auto hidden shrink-0 text-[12px] text-muted-foreground sm:inline">{numbers}</span> : null}
        <button type="button" className={cn('shrink-0 px-2 text-[12px] underline underline-offset-2', !numbers && 'ml-auto')} onClick={() => setNaming({ index: active.active, value: active.sheet.name })}>{tr("시트 이름·삭제")}</button>
      </div>

      {data ? <SheetDataDialog key={`${active.active}-${rangeName(selection)}`} session={active} tool={data} onTool={setData} area={active.region(selection)} onClose={() => setData(null)} run={runData} /> : null}
      {printing ? <PrintDialog session={active} selection={selection} onClose={() => setPrinting(false)} onApply={(next) => { if (act((session) => session.apply((sheet) => sheet.setPrint(next)))) setPrinting(false) }} /> : null}
      <Modal
        open={naming !== null}
        onClose={() => setNaming(null)}
        title={naming?.index === null ? tr("시트 추가") : tr("시트 이름·삭제")}
        size="sm"
        footer={
          <>
            {naming && naming.index !== null ? <Button type="button" variant="outline" size="sm" className="mr-auto" onClick={() => { const sheet = active.book.sheets[naming.index!]; if (window.confirm(tr("‘{0}’ 시트를 지울까요?", [sheet.name])) && act((session) => session.apply((_, book) => book.removeSheet(sheet)))) { active.active = Math.max(0, active.book.sheets.findIndex((item) => !item.hidden)); setNaming(null); moveTo(0, 0) } }}>{tr("시트 지우기")}</Button> : null}
            <Button type="button" variant="outline" size="sm" onClick={() => setNaming(null)}>{tr("취소")}</Button>
            <Button type="button" size="sm" disabled={!naming?.value.trim()} onClick={() => { if (naming && act((session) => session.apply((_, book) => { if (naming.index === null) book.addSheet(naming.value); else book.renameSheet(book.sheets[naming.index], naming.value) }))) { if (naming.index === null) active.active = active.book.sheets.length - 1; setNaming(null) } }}>{tr("저장")}</Button>
          </>
        }
      >
        <label className="block text-[14px]">{tr("시트 이름")}<input className="field mt-1.5" maxLength={31} value={naming?.value ?? ''} onChange={(event) => setNaming((current) => (current ? { ...current, value: event.target.value } : current))} /></label>
        <p className="mt-2 text-[12px] text-muted-foreground">{tr("이름을 바꾸면 이 시트를 쓰는 수식과 차트도 함께 바뀝니다.")}</p>
      </Modal>
    </div>
  )
}

function PrintDialog({ session, selection, onClose, onApply }: { session: SheetSession; selection: Range; onClose: () => void; onApply: (next: { area: string; landscape: boolean; fitWidth: boolean; titleRows: string; paper: number }) => void }) {
  const start = session.sheet.print()
  const [area, setArea] = useState(start.area)
  const [landscape, setLandscape] = useState(start.landscape)
  const [fitWidth, setFitWidth] = useState(start.fitWidth)
  const [titleRows, setTitleRows] = useState(start.titleRows)
  const [paper, setPaper] = useState(start.paper)
  return (
    <Modal open onClose={onClose} title={tr("인쇄 설정")} description={tr("Excel에서 인쇄할 때와 PDF로 내보낼 때 함께 적용됩니다.")} size="sm" footer={<><Button type="button" variant="outline" size="sm" onClick={onClose}>{tr("취소")}</Button><Button type="button" size="sm" onClick={() => onApply({ area, landscape, fitWidth, titleRows, paper })}>{tr("적용")}</Button></>}>
      <div className="space-y-3 text-[14px]">
        <label className="block">{tr("인쇄 영역 (비우면 전체)")}<input className="field mt-1" value={area} placeholder="A1:F40" onChange={(event) => setArea(event.target.value.toUpperCase())} /></label>
        <Button type="button" variant="outline" size="sm" onClick={() => setArea(rangeName(selection))}>{tr("지금 고른 범위로 ({0})", [rangeName(selection)])}</Button>
        <label className="block">{tr("쪽마다 반복할 줄")}<input className="field mt-1" value={titleRows} placeholder="1:1" onChange={(event) => setTitleRows(event.target.value)} /></label>
        <label className="block">{tr("용지")}<select className="field mt-1 h-9 py-0" value={paper} onChange={(event) => setPaper(Number(event.target.value))}>{([[9, 'A4'], [8, 'A3'], [11, 'A5'], [1, 'US Letter'], [5, 'US Legal']] as const).map(([value, label]) => <option key={value} value={value}>{label}</option>)}{[1, 5, 8, 9, 11].includes(paper) ? null : <option value={paper}>{tr("원본 용지")}</option>}</select></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={landscape} onChange={(event) => setLandscape(event.target.checked)} />{tr("가로 방향")}</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={fitWidth} onChange={(event) => setFitWidth(event.target.checked)} />{tr("너비를 한 쪽에 맞추기")}</label>
      </div>
    </Modal>
  )
}
