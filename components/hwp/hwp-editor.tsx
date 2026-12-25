'use client'

import { useEffect, useRef, useState } from 'react'
import type { HwpDocument } from '@rhwp/core'
import { ArrowLeft, FileDown, LoaderCircle, Minus, Plus, Redo2, Save, SlidersHorizontal, Undo2, X } from 'lucide-react'
import { FileDrop } from '@/components/doitgo/file-drop'
import { useToast } from '@/components/doitgo/toast'
import { DraftList } from '@/components/hwp/draft-list'
import { FontPanel, StampPanel, type Placing } from '@/components/hwp/hwp-panels'
import { useDraft } from '@/components/hwp/use-draft'
import { usePasswordPrompt } from '@/components/pdf/use-pdf-intake'
import { Button } from '@/components/ui/button'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { MIME } from '@/lib/convert/source'
import type { Draft } from '@/lib/db'
import { blobFromBytes, saveOutputDocument, updateOutputDocument } from '@/lib/documents'
import { baseName, uid } from '@/lib/format'
import { findChecks, HwpSession, ON, toggleCheck, type Field, type FontUse, type OnMark, type Target } from '@/lib/hwp/session'
import { releaseCanvas } from '@/lib/pdf/render'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

/** CSS의 lg와 같은 기준. Safari는 스크롤 막대 너비 때문에 innerWidth와 어긋날 수 있습니다. */
const isWide = () => window.matchMedia('(min-width: 64rem)').matches

function HwpPage({ doc, index, scale, version, placing, onPick }: { doc: HwpDocument; index: number; scale: number; version: number; placing: boolean; onPick: (page: number, x: number, y: number) => void }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [near, setNear] = useState(false)
  const info = JSON.parse(doc.getPageInfo(index)) as { width: number; height: number }

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => setNear(entries.some((entry) => entry.isIntersecting)), { rootMargin: '900px 0px' })
    if (rootRef.current) observer.observe(rootRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    if (!near) {
      releaseCanvas(canvas)
      return
    }
    const ratio = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(16_000_000 / (info.width * info.height * scale * scale)))
    doc.renderPageToCanvas(index, canvas, scale * ratio)
    canvas.style.width = `${info.width * scale}px`
    canvas.style.height = `${info.height * scale}px`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, index, scale, version, near])

  return (
    <div ref={rootRef} className={cn('sheet-shadow relative shrink-0 bg-white', placing ? 'cursor-crosshair' : 'cursor-text')} style={{ width: info.width * scale, height: info.height * scale }}>
      <canvas
        ref={canvasRef}
        data-hwp-page={index}
        role="img"
        aria-label={tr("{0}쪽. 고칠 글자나 칸을 누르세요.", [index + 1])}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          onPick(index, (event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale)
        }}
      />
    </div>
  )
}

type Opened = { key: string; name: string; format: 'hwp' | 'hwpx'; pageCount: number; startPages: number }

const bar = 'inline-flex size-11 shrink-0 items-center justify-center rounded-[3px] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-30'

export function HwpEditor({ initial }: { initial?: { name: string; bytes: Uint8Array } | null }) {
  const { toast } = useToast()
  const { element: passwordPrompt, withPassword } = usePasswordPrompt()
  const { recoverable, schedule, discard, refresh: refreshDrafts } = useDraft('hwp')
  const sessionRef = useRef<HwpSession | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [scale, setScale] = useState(1)
  const [target, setTarget] = useState<Target | null>(null)
  const [value, setValue] = useState('')
  const [fields, setFields] = useState<Field[]>([])
  const [fonts, setFonts] = useState<FontUse[]>([])
  const [mark, setMark] = useState<OnMark>('☑')
  const [placing, setPlacing] = useState<Placing | null>(null)
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [dirty, setDirty] = useState(false)
  const viewRef = useRef<HTMLDivElement>(null)
  const loadedRef = useRef<unknown>(null)
  // 형식별로 처음 저장한 문서. 다시 저장하면 같은 문서에 새 버전으로 쌓입니다.
  const [grid, setGrid] = useState({ rows: 3, columns: 3 })
  const [toolsOpen, setToolsOpen] = useState(false)
  const savedRef = useRef<Partial<Record<'hwp' | 'hwpx' | 'pdf', string>>>({})

  useEffect(
    () => () => {
      sessionRef.current?.close()
      sessionRef.current = null
    },
    [],
  )

  const unwritten = target !== null && value !== target.text

  useEffect(() => {
    if (!dirty && !unwritten) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, unwritten])

  const fail = (title: string, error: unknown) => toast({ title, description: error instanceof Error ? error.message : undefined, tone: 'error' })

  const refresh = () => {
    const session = sessionRef.current
    if (!session) return
    setVersion((current) => current + 1)
    setFields(session.fields())
    setOpened((current) => (current ? { ...current, pageCount: session.pageCount } : current))
  }

  const open = async (name: string, bytes: Uint8Array, draft?: Draft) => {
    setBusy(tr("한글 문서 엔진을 준비하는 중 (처음 한 번 약 11MB)"))
    try {
      const session = await withPassword(name, (password) => HwpSession.open(name, bytes, password, draft?.source))
      if (!session) return
      await Promise.all([document.fonts.load('16px "Nanum Myeongjo"', '가'), document.fonts.load('bold 16px "Nanum Myeongjo"', '가')]).catch(() => [])
      sessionRef.current?.close()
      sessionRef.current = session
      savedRef.current = {}
      setTarget(null)
      setPlacing(null)
      setDirty(Boolean(draft))
      setOpened({ key: draft?.id ?? uid('hwp'), name, format: session.format, pageCount: session.pageCount, startPages: session.pageCount })
      refresh()
      setFonts(session.fonts())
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

  // 문서를 열면 쪽 너비를 보이는 칸에 맞춥니다.
  const openedKey = opened?.key
  useEffect(() => {
    const session = sessionRef.current
    if (!session || !openedKey || !viewRef.current) return
    setScale(Math.max(0.3, Math.min(1.2, Math.floor(((viewRef.current.clientWidth - (isWide() ? 40 : 16)) / session.pageSize(0).width) * 100) / 100)))
  }, [openedKey])

  const changed = () => {
    const session = sessionRef.current
    if (!session || !opened) return
    setDirty(true)
    refresh()
    const { key, name } = opened
    schedule(() => (sessionRef.current === session ? { id: key, name, bytes: session.draft(), source: session.source } : null))
  }

  const act = (action: (session: HwpSession) => void): boolean => {
    const session = sessionRef.current
    if (!session) return false
    const pages = session.pageCount
    try {
      action(session)
      changed()
      if (session.pageCount !== pages) toast({ title: tr("쪽수가 {0}쪽에서 {1}쪽으로 바뀌었습니다", [pages, session.pageCount]), description: tr("글이 길어져 배치가 밀렸습니다. 분량 제한이 있다면 확인해 주세요.") })
      return true
    } catch (error) {
      refresh()
      fail(tr("바꾸지 못했습니다"), error)
      return false
    }
  }

  /** 고치던 글자를 문서에 반영합니다. 반영하지 못하면 false를 돌려주고 입력 칸을 그대로 둡니다. */
  const commit = (): boolean => {
    if (target && value !== target.text && !act((session) => session.write(target, value))) return false
    setTarget(null)
    return true
  }

  /** 표 모양을 바꾸기 전에 입력하던 글자를 먼저 반영합니다. 줄이 움직이면 칸 번호가 달라지므로 입력 칸은 닫습니다. */
  const editTable = (action: (session: HwpSession, at: Target) => void) => {
    const at = target
    if (at && commit() && !act((session) => action(session, at))) setTarget({ ...at, text: value })
  }

  const pick = (page: number, x: number, y: number) => {
    const session = sessionRef.current
    if (!session) return
    if (placing) {
      if (act((current) => current.stamp(page, x, y, placing.picture, placing.widthMm))) setPlacing(null)
      return
    }
    if (target && value !== target.text && !commit()) return
    try {
      if (session.toggleFormAt(page, x, y)) {
        setTarget(null)
        changed()
        return
      }
      const next = session.pick(page, x, y)
      setTarget(next)
      setValue(next.text)
    } catch {
      toast({ title: tr("이 부분은 고칠 수 없습니다"), description: tr("머리말, 각주, 도형 안의 글자는 아직 고칠 수 없습니다."), tone: 'error' })
    }
  }

  const step = (action: (session: HwpSession) => boolean) => {
    const session = sessionRef.current
    if (!session || !action(session)) return
    setTarget(null)
    changed()
  }

  const leave = () => {
    if ((!dirty && !unwritten) || window.confirm(tr("저장하지 않은 변경이 사라집니다. 다른 문서를 열까요?"))) { if (opened) void discard(opened.key).then(refreshDrafts); setOpened(null); setTarget(null); setPlacing(null); setDirty(false) }
    setToolsOpen(false)
  }

  const save = async (format: 'hwp' | 'hwpx' | 'pdf') => {
    const session = sessionRef.current
    if (!session || !opened || busy) return
    // 입력 중이던 글자가 빠진 채 저장되지 않게 합니다.
    if (target && value !== target.text && !commit()) return
    setBusy(tr("저장하고 다시 열어 확인하는 중"))
    try {
      // 화면을 먼저 갱신할 틈을 줍니다. 엔진은 같은 스레드에서 동작합니다.
      await new Promise((resolve) => setTimeout(resolve, 30))
      const result = format === 'pdf'
        ? await (await import('@/lib/convert/hub')).hwpToPdf(session.doc, baseName(opened.name)).then(({ bytes, pageCount, warnings }) => ({ bytes, pageCount, notes: warnings, method: null, changedParagraphs: undefined }))
        : await session.save(format)
      const blob = blobFromBytes(result.bytes, MIME[format])
      const activity = { type: 'edit' as const, title: opened.name, detail: tr("한글 문서 편집 → {0}", [format.toUpperCase()]) }
      const previous = savedRef.current[format]
      const saved =
        (previous ? await updateOutputDocument(previous, { blob, pageCount: result.pageCount, activity }) : null) ??
        (await saveOutputDocument({
          name: `${baseName(opened.name).replace(/\s*\((?:편집|edited)\)$/, '')} ${tr("(편집)")}.${format}`,
          blob, kind: format === 'pdf' ? 'converted' : 'file', pageCount: result.pageCount, activity,
        }))
      savedRef.current[format] = saved.id
      if (format !== 'pdf') {
        setDirty(false)
        await discard(opened.key)
      }
      const how = result.method === 'preserved' ? tr("원본에서 고친 문단 {0}곳만 바꿔 저장했습니다.", [result.changedParagraphs ?? 0]) : ''
      toast({ title: tr("내 문서에 저장했습니다"), description: [saved.name, how, ...result.notes, format === 'pdf' ? '' : tr("제출 전에 한컴오피스나 한컴독스에서 열어 확인해 주세요.")].filter(Boolean).join(' '), tone: 'success' })
    } catch (error) {
      fail(tr("저장하지 못했습니다"), error)
    } finally {
      setBusy(null)
    }
  }

  const session = sessionRef.current
  const checks = target ? findChecks(value) : []
  return (
    <div className="mt-6">
      {passwordPrompt}
      {!opened ? (
        <>
        <DraftList drafts={recoverable} disabled={busy !== null} onOpen={(draft) => void open(draft.name, draft.bytes, draft)} onDiscard={(draft) => void discard(draft.id)} />
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <FileDrop
              accept=".hwp,.hwpx"
              disabled={busy !== null}
              onFiles={(files) => {
                const file = files[0]
                if (!file) return
                if (file.size > MAX_FILE_SIZE) toast({ title: tr("파일이 너무 큽니다"), description: tr("파일당 50MB 이하만 사용할 수 있습니다."), tone: 'error' })
                else void file.arrayBuffer().then((buffer) => open(file.name, new Uint8Array(buffer)))
              }}
              title={busy ?? tr("고칠 한글 문서(HWP·HWPX)를 선택하세요")}
              hint={tr("지원서 표의 칸을 눌러 바로 입력할 수 있습니다 · 최대 50MB")}
            />
          </div>
          <div className="text-[14px] leading-relaxed text-muted-foreground lg:col-span-5">
            <p className="eyebrow">{tr("할 수 있는 것")}</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4">
              <li>{tr("문단과 표 칸의 글자 수정, 표 넣기와 줄·칸 추가, 확인란 체크, 서명·도장 넣기, 찾아 바꾸기, 누름틀 채우기")}</li>
              <li>{tr("원본에서 고친 곳만 바꿔 저장, 배치를 유지한 PDF 내보내기")}</li>
            </ul>
            <p className="eyebrow mt-5">{tr("아직 할 수 없는 것")}</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4">
              <li>{tr("글꼴·테두리 바꾸기, 머리말·각주·도형 안 글자 수정")}</li>
              <li>{tr("배포용·DRM 문서 열기")}</li>
            </ul>
            <p className="mt-4 rounded-[3px] bg-muted/60 p-3 text-[12px]">{tr("한컴이 만든 프로그램이 아니라 공개 규격으로 만든 오픈소스 엔진(rhwp)을 씁니다. 문서에 쓰인 글꼴이 기기에 없으면 비슷한 글꼴로 보입니다.")}</p>
          </div>
        </div>
        </>
      ) : (
        <div className="workbench">
          <div className="flex shrink-0 items-center gap-1 border-b border-border px-2 py-1.5 lg:hidden">
            <button type="button" aria-label={tr("다른 문서 열기")} onClick={leave} className={bar}><ArrowLeft aria-hidden="true" className="size-5" /></button>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{opened.name}</span><span className="block truncate text-[12px] text-muted-foreground">{busy ?? `${tr("{0}쪽", [opened.pageCount])}${dirty ? ` · ${tr("저장되지 않은 변경")}` : ''}`}</span></span>
            <button type="button" aria-label={tr("실행 취소")} disabled={!session?.canUndo} onClick={() => step((current) => current.undo())} className={bar}><Undo2 aria-hidden="true" className="size-5" /></button>
            <button type="button" aria-label={tr("다시 실행")} disabled={!session?.canRedo} onClick={() => step((current) => current.redo())} className={bar}><Redo2 aria-hidden="true" className="size-5" /></button>
            <Button type="button" size="sm" aria-label={tr("{0}로 저장", [opened.format.toUpperCase()])} disabled={busy !== null} onClick={() => void save(opened.format)}>{busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Save aria-hidden="true" className="size-3.5" />}{tr("저장")}</Button>
          </div>
          <div className="hidden flex-wrap items-center gap-1.5 border-b border-border bg-background px-3 py-2 lg:flex">
            <span className="mr-auto min-w-0 truncate text-[14px] font-medium">{opened.name}<span className="ml-2 font-mono text-[12px] text-muted-foreground">{opened.format.toUpperCase()} · {tr("{0}쪽", [opened.pageCount])}{opened.pageCount !== opened.startPages ? ` (${tr("처음 {0}쪽", [opened.startPages])})` : ''}{dirty ? ` · ${tr("저장되지 않은 변경")}` : ''}</span></span>
            <Button type="button" variant="outline" size="sm" aria-label={tr("실행 취소")} disabled={!session?.canUndo} onClick={() => step((current) => current.undo())}><Undo2 aria-hidden="true" className="size-3.5" /></Button>
            <Button type="button" variant="outline" size="sm" aria-label={tr("다시 실행")} disabled={!session?.canRedo} onClick={() => step((current) => current.redo())}><Redo2 aria-hidden="true" className="size-3.5" /></Button>
            <Button type="button" variant="outline" size="sm" aria-label={tr("축소")} disabled={scale <= 0.4} onClick={() => setScale((current) => Math.max(0.4, Math.round((current - 0.1) * 10) / 10))}><Minus aria-hidden="true" className="size-3.5" /></Button>
            <span className="w-10 text-center font-mono text-[12px]">{Math.round(scale * 100)}%</span>
            <Button type="button" variant="outline" size="sm" aria-label={tr("확대")} disabled={scale >= 2} onClick={() => setScale((current) => Math.min(2, Math.round((current + 0.1) * 10) / 10))}><Plus aria-hidden="true" className="size-3.5" /></Button>
            <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save('pdf')}><FileDown aria-hidden="true" className="size-3.5" />PDF</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save(opened.format === 'hwpx' ? 'hwp' : 'hwpx')}>{opened.format === 'hwpx' ? 'HWP' : 'HWPX'}</Button>
            <Button type="button" size="sm" disabled={busy !== null} onClick={() => void save(opened.format)}>
              {busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Save aria-hidden="true" className="size-3.5" />}{tr("{0}로 저장", [opened.format.toUpperCase()])}</Button>
          </div>
          <div className="grid max-lg:min-h-0 max-lg:flex-1 max-lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_17rem]">
            <div ref={viewRef} tabIndex={0} role="region" aria-label={tr("문서 화면")} className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring scroll-slim h-[70dvh] overflow-auto overscroll-contain bg-[var(--desk)] p-4 max-lg:h-auto max-lg:min-h-0 max-lg:p-2">
              <div className="mx-auto flex w-max flex-col gap-5">
                {session ? Array.from({ length: opened.pageCount }, (_, index) => (
                  <div key={index} className="relative">
                    <HwpPage doc={session.doc} index={index} scale={scale} version={version} placing={placing !== null} onPick={pick} />
                    {target?.page === index ? (
                      <div className="absolute z-10 w-72 max-w-[85vw] rounded-[3px] border border-foreground bg-background p-2 shadow-lg max-lg:fixed max-lg:inset-x-2 max-lg:top-[calc(env(safe-area-inset-top)+4rem)] max-lg:z-20 max-lg:w-auto max-lg:max-w-none lg:left-[var(--left)] lg:top-[var(--top)]" style={{ '--left': `${Math.max(0, target.x * scale - 8)}px`, '--top': `${target.y * scale + 22}px` } as React.CSSProperties}>
                        <textarea
                          autoFocus
                          rows={Math.min(12, Math.max(3, value.split('\n').length + 1))}
                          aria-label={target.path ? tr("표 칸 내용") : tr("문단 내용")}
                          value={value}
                          onChange={(event) => setValue(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.nativeEvent.isComposing) return
                            if (event.key === 'Enter' && !event.shiftKey) {
                              event.preventDefault()
                              commit()
                            }
                            if (event.key === 'Escape') setTarget(null)
                          }}
                          className="field min-h-16 w-full resize-y py-1.5 text-[14px]"
                        />
                        <details className="mt-1.5 text-[13px]">
                          <summary className="flex min-h-8 cursor-pointer items-center underline underline-offset-2">{target.path ? tr("표 줄·칸 바꾸기") : tr("이 문단 뒤에 표 넣기")}</summary>
                          {target.path ? (
                            <div className="grid grid-cols-2 gap-1">
                              {([['row-add', tr("아래에 줄 추가")], ['row-delete', tr("이 줄 지우기")], ['column-add', tr("오른쪽에 칸 추가")], ['column-delete', tr("이 칸 열 지우기")]] as const).map(([action, label]) => <Button key={action} type="button" variant="outline" size="sm" onClick={() => editTable((current, at) => current.changeTable(at, action))}>{label}</Button>)}
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <input type="number" min={1} max={50} aria-label={tr("줄 수")} value={grid.rows} onChange={(event) => setGrid({ ...grid, rows: Math.max(1, Math.min(50, Number(event.target.value) || 1)) })} className="field w-16" />×
                              <input type="number" min={1} max={20} aria-label={tr("칸 수")} value={grid.columns} onChange={(event) => setGrid({ ...grid, columns: Math.max(1, Math.min(20, Number(event.target.value) || 1)) })} className="field w-16" />
                              <Button type="button" variant="outline" size="sm" onClick={() => editTable((current, at) => current.insertTable(at, grid.rows, grid.columns))}>{tr("표 넣기")}</Button>
                            </div>
                          )}
                        </details>
                        {checks.length > 0 ? (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1" role="group" aria-label={tr("확인란")}>
                            {checks.map((check) => (
                              <button key={check.index} type="button" aria-pressed={check.checked} onClick={() => { const next = toggleCheck(value, check, mark); setValue(next); if (act((current) => current.write(target, next))) setTarget({ ...target, text: next }) }} className={cn('max-w-full truncate rounded-[3px] border px-2 py-1 text-[12px]', check.checked ? 'border-foreground bg-foreground text-background' : 'border-border hover:bg-muted')}>
                                {check.checked ? '☑' : '□'} {check.label || tr("확인란")}
                              </button>
                            ))}
                            <select aria-label={tr("체크 모양")} value={mark} onChange={(event) => setMark(event.target.value as OnMark)} className="h-7 rounded-[3px] border border-border bg-background px-1 text-[12px]">
                              {ON.map((item) => <option key={item} value={item}>{item}</option>)}
                            </select>
                          </div>
                        ) : null}
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="text-[12px] text-muted-foreground">{target.path ? tr("표 칸") : tr("문단")}<span className="max-lg:hidden"> · {tr("Enter 적용 · Shift+Enter 줄바꿈 · Esc 취소")}</span></span>
                          <Button type="button" variant="outline" size="sm" className="ml-auto lg:hidden" onClick={() => setTarget(null)}>{tr("취소")}</Button>
                          <Button type="button" size="sm" onClick={() => commit()}>{tr("적용")}</Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )) : null}
              </div>
            </div>
            <aside aria-label={tr("문서 도구")} className={cn('scroll-slim space-y-6 overflow-y-auto border-t border-border bg-background p-4 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-30 max-lg:max-h-[75dvh] max-lg:overscroll-contain max-lg:border-foreground max-lg:pb-[calc(env(safe-area-inset-bottom)+1rem)] max-lg:shadow-2xl lg:h-[70dvh] lg:border-l lg:border-t-0', !toolsOpen && 'max-lg:hidden')}>
              <div className="flex items-center justify-between lg:hidden"><h2 className="text-base font-semibold">{tr("문서 도구")}</h2><button type="button" aria-label={tr("닫기")} onClick={() => setToolsOpen(false)} className={bar}><X aria-hidden="true" className="size-5" /></button></div>
              <StampPanel placing={placing} onPlace={(next) => { setPlacing(next); if (next && !isWide()) setToolsOpen(false) }} />
              <form onSubmit={(event) => { event.preventDefault(); let count = 0; if (query && commit() && act((current) => { count = current.replaceAll(query, replacement) })) toast({ title: tr("{0}곳을 바꿨습니다", [count]), tone: 'success' }) }}>
                <p className="eyebrow">{tr("찾아 바꾸기")}</p>
                <input aria-label={tr("찾을 글자")} placeholder={tr("찾을 글자")} className="field mt-2" value={query} onChange={(event) => setQuery(event.target.value)} />
                <input aria-label={tr("바꿀 글자")} placeholder={tr("바꿀 글자")} className="field mt-1.5" value={replacement} onChange={(event) => setReplacement(event.target.value)} />
                <Button type="submit" variant="outline" size="sm" className="mt-2" disabled={!query}>{tr("모두 바꾸기")}</Button>
              </form>
              {fields.length > 0 ? (
                <div>
                  <p className="eyebrow">{tr("누름틀")}</p>
                  <div className="scroll-slim mt-2 max-h-72 space-y-2 overflow-y-auto">
                    {fields.map((field) => (
                      <label key={`${field.fieldId}-${version}`} className="block">
                        <span className="text-[12px] text-muted-foreground">{field.name || field.guide || tr("이름 없는 칸")}</span>
                        <input
                          className="field mt-0.5"
                          defaultValue={field.value === field.guide ? '' : field.value}
                          placeholder={field.guide}
                          onBlur={(event) => {
                            const next = event.target.value
                            if (next !== field.value && !(next === '' && field.value === field.guide)) act((current) => current.setField(field.fieldId, next))
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}
              <FontPanel fonts={fonts} onChanged={() => { const current = sessionRef.current; if (current) { setFonts(current.fonts()); setVersion((value) => value + 1) } }} />
              <p className="text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("문서의 글자나 표 칸을 누르면 고칠 수 있습니다. 원본 파일은 바뀌지 않고, 저장하면 새 문서가 만들어집니다.")}</p>
              <Button type="button" variant="outline" size="sm" className="max-lg:hidden" onClick={leave}>{tr("다른 문서 열기")}</Button>
              {busy ? <p role="status" className="text-xs">{busy}</p> : null}
            </aside>
          </div>
          <div className="flex shrink-0 items-center gap-1 border-t border-border px-2 py-1.5 lg:hidden">
            {placing ? <p role="status" className="mr-auto flex min-w-0 items-center gap-2 text-sm"><span className="min-w-0">{tr("문서에서 놓을 자리를 누르세요.")}</span><button type="button" onClick={() => setPlacing(null)} className="shrink-0 underline underline-offset-2">{tr("취소")}</button></p> : (
              <>
                <button type="button" aria-label={tr("축소")} disabled={scale <= 0.3} onClick={() => setScale((current) => Math.max(0.3, Math.round((current - 0.15) * 100) / 100))} className={bar}><Minus aria-hidden="true" className="size-5" /></button>
                <span className="w-11 text-center font-mono text-[12px]">{Math.round(scale * 100)}%</span>
                <button type="button" aria-label={tr("확대")} disabled={scale >= 2} onClick={() => setScale((current) => Math.min(2, Math.round((current + 0.15) * 100) / 100))} className={cn(bar, 'mr-auto')}><Plus aria-hidden="true" className="size-5" /></button>
                <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save('pdf')}>PDF</Button>
                <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save(opened.format === 'hwpx' ? 'hwp' : 'hwpx')}>{opened.format === 'hwpx' ? 'HWP' : 'HWPX'}</Button>
                <Button type="button" variant="outline" size="sm" aria-haspopup="true" aria-expanded={toolsOpen} onClick={() => setToolsOpen(true)}><SlidersHorizontal aria-hidden="true" className="size-4" />{tr("도구")}</Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
