'use client'

import { useEffect, useRef, useState } from 'react'
import type { HwpDocument } from '@rhwp/core'
import { FileDown, LoaderCircle, Minus, Plus, Redo2, Save, Undo2 } from 'lucide-react'
import { FileDrop } from '@/components/doitgo/file-drop'
import { useToast } from '@/components/doitgo/toast'
import { usePasswordPrompt } from '@/components/pdf/use-pdf-intake'
import { Button } from '@/components/ui/button'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { blocksToText, countBlocks } from '@/lib/convert/blocks'
import { hwpToPdf, MIME } from '@/lib/convert/hub'
import { parseHwpx } from '@/lib/convert/hwpx'
import { blobFromBytes, saveOutputDocument } from '@/lib/documents'
import { baseName } from '@/lib/format'
import { openHwp } from '@/lib/hwp/engine'
import { releaseCanvas } from '@/lib/pdf/render'
import { tr } from '@/lib/i18n'

type CellPath = { controlIndex: number; cellIndex: number; cellParaIndex: number }[]
type Hit = { sectionIndex: number; paragraphIndex: number; charOffset: number; parentParaIndex?: number; cellPath?: CellPath; cursorRect?: { pageIndex: number; x: number; y: number; height: number } }
type Target = { section: number; paragraph: number; path: CellPath | null; text: string; page: number; x: number; y: number }
type Field = { fieldId: number; name: string; guide: string; value: string }
type Opened = { name: string; format: 'hwp' | 'hwpx'; pageCount: number }

const ok = (json: string) => (JSON.parse(json) as { ok?: boolean }).ok !== false

function readParagraph(doc: HwpDocument, target: Omit<Target, 'text' | 'page' | 'x' | 'y'>): string {
  if (!target.path) return doc.getTextRange(target.section, target.paragraph, 0, doc.getParagraphLength(target.section, target.paragraph))
  const path = JSON.stringify(target.path)
  return doc.getTextInCellByPath(target.section, target.paragraph, path, 0, doc.getCellParagraphLengthByPath(target.section, target.paragraph, path))
}

/** 달라진 부분만 바꿔 나머지 글자의 모양을 유지합니다. */
function writeParagraph(doc: HwpDocument, target: Target, next: string): void {
  const before = [...target.text]
  const after = [...next]
  let head = 0
  while (head < before.length && head < after.length && before[head] === after[head]) head += 1
  let tail = 0
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail += 1
  const removed = before.length - head - tail
  const inserted = after.slice(head, after.length - tail).join('')
  const path = target.path ? JSON.stringify(target.path) : null
  const results: string[] = []
  if (removed > 0) results.push(path ? doc.deleteTextInCellByPath(target.section, target.paragraph, path, head, removed) : doc.deleteText(target.section, target.paragraph, head, removed))
  if (inserted) results.push(path ? doc.insertTextInCellByPath(target.section, target.paragraph, path, head, inserted) : doc.insertText(target.section, target.paragraph, head, inserted))
  if (!results.every(ok)) throw new Error(tr("이 위치의 글자는 바꿀 수 없습니다."))
}

const shapeOf = (doc: HwpDocument) => {
  const parsed = parseHwpx(doc.exportHwpx())
  return { counts: countBlocks(parsed.blocks), text: blocksToText(parsed.blocks) }
}

function HwpPage({ doc, index, scale, version, onPick }: { doc: HwpDocument; index: number; scale: number; version: number; onPick: (page: number, x: number, y: number) => void }) {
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
    <div ref={rootRef} className="sheet-shadow relative shrink-0 cursor-text bg-white" style={{ width: info.width * scale, height: info.height * scale }}>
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

export function HwpEditor({ initial }: { initial?: { name: string; bytes: Uint8Array } | null }) {
  const { toast } = useToast()
  const { element: passwordPrompt, withPassword } = usePasswordPrompt()
  const docRef = useRef<HwpDocument | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [scale, setScale] = useState(1)
  const [target, setTarget] = useState<Target | null>(null)
  const [value, setValue] = useState('')
  const [fields, setFields] = useState<Field[]>([])
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const undoRef = useRef<number[]>([])
  const redoRef = useRef<number[]>([])
  const viewRef = useRef<HTMLDivElement>(null)
  const loadedRef = useRef<unknown>(null)
  const [dirty, setDirty] = useState(false)

  useEffect(
    () => () => {
      docRef.current?.free()
      docRef.current = null
    },
    [],
  )

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const refresh = () => {
    const doc = docRef.current
    if (!doc) return
    setVersion((current) => current + 1)
    setOpened((current) => (current ? { ...current, pageCount: doc.pageCount() } : current))
    try {
      const list = JSON.parse(doc.getFieldList()) as (Partial<Field> & { fieldType?: string })[]
      setFields((Array.isArray(list) ? list : []).filter((item) => typeof item.fieldId === 'number' && (!item.fieldType || /click/i.test(item.fieldType))).map((item) => ({ fieldId: item.fieldId!, name: item.name ?? '', guide: item.guide ?? '', value: item.value ?? '' })))
    } catch {
      setFields([])
    }
  }

  const open = async (name: string, bytes: Uint8Array) => {
    setBusy(tr("한글 문서 엔진을 준비하는 중 (처음 한 번 약 11MB)"))
    try {
      const doc = await withPassword(name, (password) => openHwp(bytes, password))
      if (!doc) return
      await Promise.all([document.fonts.load('16px "Nanum Myeongjo"', '가'), document.fonts.load('bold 16px "Nanum Myeongjo"', '가')]).catch(() => [])
      docRef.current?.free()
      docRef.current = doc
      undoRef.current = []
      redoRef.current = []
      setTarget(null)
      setDirty(false)
      setOpened({ name, format: doc.getSourceFormat().toLowerCase().includes('hwpx') ? 'hwpx' : 'hwp', pageCount: doc.pageCount() })
      refresh()
    } catch (error) {
      toast({ title: tr("파일을 열지 못했습니다"), description: error instanceof Error ? error.message : undefined, tone: 'error' })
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
  const openedName = opened?.name
  useEffect(() => {
    const doc = docRef.current
    if (!doc || !openedName || !viewRef.current) return
    const first = JSON.parse(doc.getPageInfo(0)) as { width: number }
    setScale(Math.max(0.4, Math.min(1.2, Math.floor(((viewRef.current.clientWidth - 40) / first.width) * 100) / 100)))
  }, [openedName])

  /** 편집을 적용하고, 표나 그림이 사라졌으면 즉시 되돌립니다. */
  const apply = (action: (doc: HwpDocument) => void): boolean => {
    const doc = docRef.current
    if (!doc) return false
    const snapshot = doc.saveSnapshot()
    try {
      const before = shapeOf(doc).counts
      action(doc)
      const after = shapeOf(doc).counts
      if (after.tables !== before.tables || after.merged !== before.merged || after.images !== before.images) throw new Error(tr("표나 그림이 함께 바뀌는 편집이라 되돌렸습니다."))
      undoRef.current.push(snapshot)
      for (const id of undoRef.current.splice(0, Math.max(0, undoRef.current.length - 30))) doc.discardSnapshot(id)
      redoRef.current.splice(0).forEach((id) => doc.discardSnapshot(id))
      setDirty(true)
      refresh()
      return true
    } catch (error) {
      doc.restoreSnapshot(snapshot)
      doc.discardSnapshot(snapshot)
      refresh()
      toast({ title: tr("바꾸지 못했습니다"), description: error instanceof Error ? error.message : String(error), tone: 'error' })
      return false
    }
  }

  const step = (from: React.RefObject<number[]>, to: React.RefObject<number[]>) => {
    const doc = docRef.current
    const id = from.current.pop()
    if (!doc || id === undefined) return
    to.current.push(doc.saveSnapshot())
    doc.restoreSnapshot(id)
    doc.discardSnapshot(id)
    setTarget(null)
    setDirty(true)
    refresh()
  }

  const commit = () => {
    if (!target || value === target.text) {
      setTarget(null)
      return
    }
    if (apply((doc) => writeParagraph(doc, target, value.replace(/\n/g, ' ')))) setTarget(null)
  }

  const pick = (page: number, x: number, y: number) => {
    const doc = docRef.current
    if (!doc) return
    if (target && value !== target.text) commit()
    try {
      const hit = JSON.parse(doc.hitTest(page, x, y)) as Hit
      const path = hit.cellPath?.length ? hit.cellPath : null
      const base = { section: hit.sectionIndex, paragraph: path ? hit.parentParaIndex! : hit.paragraphIndex, path }
      const text = readParagraph(doc, base)
      setTarget({ ...base, text, page, x: hit.cursorRect?.x ?? x, y: hit.cursorRect?.y ?? y })
      setValue(text)
    } catch {
      toast({ title: tr("이 부분은 고칠 수 없습니다"), description: tr("머리말, 각주, 도형 안의 글자는 아직 고칠 수 없습니다."), tone: 'error' })
    }
  }

  const replaceAll = () => {
    if (!query) return
    let count = 0
    apply((doc) => {
      const result = JSON.parse(doc.replaceAll(query, replacement, true)) as { ok?: boolean; count?: number }
      count = result.count ?? 0
      if (count === 0) throw new Error(tr("찾는 글자가 없습니다."))
    })
    if (count > 0) toast({ title: tr("{0}곳을 바꿨습니다", [count]), tone: 'success' })
  }

  const save = async (format: 'hwp' | 'hwpx' | 'pdf') => {
    const doc = docRef.current
    if (!doc || !opened || busy) return
    if (target && value !== target.text) commit()
    setBusy(tr("저장하고 다시 열어 확인하는 중"))
    try {
      // 화면을 먼저 갱신할 틈을 줍니다. 엔진은 같은 스레드에서 동작합니다.
      await new Promise((resolve) => setTimeout(resolve, 30))
      const expected = shapeOf(doc)
      let bytes: Uint8Array
      let pageCount = doc.pageCount()
      let note = tr("제출 전에 한컴오피스나 한컴독스에서 열어 확인해 주세요.")
      if (format === 'pdf') {
        const result = await hwpToPdf(doc, baseName(opened.name))
        bytes = result.bytes
        pageCount = result.pageCount
        note = result.warnings.join(' ')
      } else {
        bytes = format === 'hwpx' ? doc.exportHwpx() : doc.exportHwp()
        const again = await openHwp(bytes)
        const actual = shapeOf(again)
        const pages = again.pageCount()
        again.free()
        const same = actual.text === expected.text && JSON.stringify(actual.counts) === JSON.stringify(expected.counts)
        if (!same) throw new Error(tr("저장한 파일을 다시 열어 비교했더니 내용이 달라 저장을 멈췄습니다. 다른 형식으로 저장해 보세요."))
        if (pages !== pageCount) note = tr("다시 열었을 때 쪽수가 {0}쪽에서 {1}쪽으로 달라졌습니다. 배치를 확인해 주세요.", [pageCount, pages])
      }
      const saved = await saveOutputDocument({
        name: `${baseName(opened.name).replace(/\s*\((?:편집|edited)\)$/, '')} ${tr("(편집)")}.${format}`,
        blob: blobFromBytes(bytes, MIME[format]), kind: format === 'pdf' ? 'converted' : 'file', pageCount,
        activity: { type: 'edit', title: opened.name, detail: tr("한글 문서 편집 → {0}", [format.toUpperCase()]) },
      })
      if (format !== 'pdf') setDirty(false)
      toast({ title: tr("내 문서에 저장했습니다"), description: `${saved.name} — ${note}`, tone: 'success' })
    } catch (error) {
      toast({ title: tr("저장하지 못했습니다"), description: error instanceof Error ? error.message : undefined, tone: 'error' })
    } finally {
      setBusy(null)
    }
  }

  const doc = docRef.current
  return (
    <div className="mt-6">
      {passwordPrompt}
      {!opened ? (
        <div ref={viewRef} className="grid gap-8 lg:grid-cols-12">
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
          <div className="text-[13px] leading-relaxed text-muted-foreground lg:col-span-5">
            <p className="eyebrow">{tr("할 수 있는 것")}</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4">
              <li>{tr("본문 문단과 표 칸의 글자 입력·수정, 찾아 바꾸기, 누름틀 채우기")}</li>
              <li>{tr("HWP·HWPX로 다시 저장, 배치를 유지한 PDF 내보내기")}</li>
            </ul>
            <p className="eyebrow mt-5">{tr("아직 할 수 없는 것")}</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-4">
              <li>{tr("글꼴·표 모양 바꾸기, 그림 넣기, 머리말·각주·도형 안 글자 수정")}</li>
              <li>{tr("배포용·DRM 문서 열기")}</li>
            </ul>
            <p className="mt-4 rounded-[3px] bg-muted/60 p-3 text-[12px]">{tr("한컴이 만든 프로그램이 아니라 공개 규격으로 만든 오픈소스 엔진(rhwp)을 씁니다. 문서에 쓰인 글꼴이 기기에 없으면 비슷한 글꼴로 보입니다.")}</p>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[4px] border border-border">
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border bg-background px-3 py-2">
            <span className="mr-auto min-w-0 truncate text-[13px] font-medium">{opened.name}<span className="ml-2 font-mono text-[10px] text-muted-foreground">{opened.format.toUpperCase()} · {tr("{0}쪽", [opened.pageCount])}{dirty ? ` · ${tr("저장되지 않은 변경")}` : ''}</span></span>
            <Button type="button" variant="outline" size="sm" aria-label={tr("실행 취소")} disabled={undoRef.current.length === 0} onClick={() => step(undoRef, redoRef)}><Undo2 aria-hidden="true" className="size-3.5" /></Button>
            <Button type="button" variant="outline" size="sm" aria-label={tr("다시 실행")} disabled={redoRef.current.length === 0} onClick={() => step(redoRef, undoRef)}><Redo2 aria-hidden="true" className="size-3.5" /></Button>
            <Button type="button" variant="outline" size="sm" aria-label={tr("축소")} disabled={scale <= 0.4} onClick={() => setScale((current) => Math.max(0.4, Math.round((current - 0.1) * 10) / 10))}><Minus aria-hidden="true" className="size-3.5" /></Button>
            <span className="w-10 text-center font-mono text-[11px]">{Math.round(scale * 100)}%</span>
            <Button type="button" variant="outline" size="sm" aria-label={tr("확대")} disabled={scale >= 2} onClick={() => setScale((current) => Math.min(2, Math.round((current + 0.1) * 10) / 10))}><Plus aria-hidden="true" className="size-3.5" /></Button>
            <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save('pdf')}><FileDown aria-hidden="true" className="size-3.5" />PDF</Button>
            <Button type="button" variant="outline" size="sm" disabled={busy !== null} onClick={() => void save(opened.format === 'hwpx' ? 'hwp' : 'hwpx')}>{opened.format === 'hwpx' ? 'HWP' : 'HWPX'}</Button>
            <Button type="button" size="sm" disabled={busy !== null} onClick={() => void save(opened.format)}>
              {busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : <Save aria-hidden="true" className="size-3.5" />}{tr("{0}로 저장", [opened.format.toUpperCase()])}</Button>
          </div>
          <div className="grid lg:grid-cols-[minmax(0,1fr)_17rem]">
            <div ref={viewRef} className="scroll-slim h-[70dvh] overflow-auto bg-[var(--desk)] p-4">
              <div className="mx-auto flex w-max flex-col gap-5">
                {doc ? Array.from({ length: opened.pageCount }, (_, index) => (
                  <div key={index} className="relative">
                    <HwpPage doc={doc} index={index} scale={scale} version={version} onPick={pick} />
                    {target?.page === index ? (
                      <div className="absolute z-10 w-72 max-w-[85vw] rounded-[3px] border border-foreground bg-background p-2 shadow-lg" style={{ left: Math.max(0, Math.min(target.x * scale - 8, 9999)), top: target.y * scale + 22 }}>
                        <textarea
                          autoFocus
                          rows={3}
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
                          className="field min-h-16 w-full resize-y py-1.5 text-[13px]"
                        />
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="text-[10.5px] text-muted-foreground">{target.path ? tr("표 칸") : tr("문단")} · {tr("Enter 적용 · Esc 취소")}</span>
                          <Button type="button" size="sm" onClick={commit}>{tr("적용")}</Button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                )) : null}
              </div>
            </div>
            <aside className="space-y-6 border-t border-border p-4 lg:border-l lg:border-t-0">
              <form onSubmit={(event) => { event.preventDefault(); replaceAll() }}>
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
                        <span className="text-[11px] text-muted-foreground">{field.name || field.guide || tr("이름 없는 칸")}</span>
                        <input
                          className="field mt-0.5"
                          defaultValue={field.value === field.guide ? '' : field.value}
                          placeholder={field.guide}
                          onBlur={(event) => {
                            const next = event.target.value
                            if (next !== field.value && !(next === '' && field.value === field.guide)) apply((current) => {
                              if (!ok(current.setFieldValue(field.fieldId, next))) throw new Error(tr("이 위치의 글자는 바꿀 수 없습니다."))
                            })
                          }}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}
              <p className="text-[11.5px] leading-relaxed text-muted-foreground">{tr("문서의 글자나 표 칸을 누르면 고칠 수 있습니다. 원본 파일은 바뀌지 않고, 저장하면 새 문서가 만들어집니다.")}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => { if (!dirty || window.confirm(tr("저장하지 않은 변경이 사라집니다. 다른 문서를 열까요?"))) { setOpened(null); setTarget(null); setDirty(false) } }}>{tr("다른 문서 열기")}</Button>
              {busy ? <p role="status" className="text-xs">{busy}</p> : null}
            </aside>
          </div>
        </div>
      )}
    </div>
  )
}
