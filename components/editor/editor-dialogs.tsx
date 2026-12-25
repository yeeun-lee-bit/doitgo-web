'use client'

import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-react'
import { Modal } from '@/components/doitgo/modal'
import { Segmented } from '@/components/doitgo/segmented'
import { StatusMark } from '@/components/doitgo/status-mark'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import type { EditedOutput } from '@/lib/editor/export'
import { buildReplacements, findInDocument, type FindMatch } from '@/lib/editor/replace'
import { useEditorStore } from '@/lib/editor/store'
import type { EditorPage, PageDecor, PageMeta } from '@/lib/editor/types'
import { formatBytes } from '@/lib/format'
import { destroyPdfDocument, loadPdfDocument, renderPdfPage } from '@/lib/pdf/pdfjs'
import { releaseCanvas } from '@/lib/pdf/render'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

const label = 'block text-xs font-medium text-muted-foreground'

// ---------- 저장 전 미리보기 ----------

type ViewMode = 'after' | 'before' | 'diff'

export function PreviewDialog({
  output, sourceDoc, pages, busy, onClose, onConfirm, confirmLabel,
}: {
  output: EditedOutput | null
  sourceDoc: PDFDocumentProxy
  /** 내보낸 순간의 페이지 구성 */
  pages: EditorPage[]
  busy: boolean
  onClose: () => void
  onConfirm: () => void
  confirmLabel: string
}) {
  const [after, setAfter] = useState<PDFDocumentProxy | null>(null)
  const [index, setIndex] = useState(0)
  const [mode, setMode] = useState<ViewMode>('after')
  const [drawing, setDrawing] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (!output) return
    let cancelled = false
    let loaded: PDFDocumentProxy | null = null
    setIndex(0)
    setMode('after')
    loadPdfDocument(output.bytes).then(
      (doc) => {
        loaded = doc
        if (cancelled) void destroyPdfDocument(doc)
        else setAfter(doc)
      },
      () => {
        if (!cancelled) setAfter(null)
      },
    )
    return () => {
      cancelled = true
      setAfter(null)
      if (loaded) void destroyPdfDocument(loaded)
    }
  }, [output])

  useEffect(() => {
    const target = canvasRef.current
    const page = pages[index]
    if (!after || !target || !page || index >= after.numPages) return
    const controller = new AbortController()
    setDrawing(true)
    ;(async () => {
      const width = 720
      const result = await after.getPage(index + 1)
      const first = document.createElement('canvas')
      const second = document.createElement('canvas')
      const options = { width, maxPixelRatio: 1, signal: controller.signal }
      await renderPdfPage(result, second, options)
      if (page.blank) {
        first.width = second.width
        first.height = second.height
        const context = first.getContext('2d')!
        context.fillStyle = '#fff'
        context.fillRect(0, 0, first.width, first.height)
      } else {
        const source = await sourceDoc.getPage(page.sourceIndex + 1)
        await renderPdfPage(source, first, { ...options, rotation: (source.rotate + page.rotation) % 360 })
      }
      if (controller.signal.aborted) return
      target.width = second.width
      target.height = second.height
      const context = target.getContext('2d')!
      context.drawImage(mode === 'before' ? first : second, 0, 0, target.width, target.height)
      if (mode === 'diff') {
        const a = first.getContext('2d')!.getImageData(0, 0, target.width, target.height)
        const b = context.getImageData(0, 0, target.width, target.height)
        for (let offset = 0; offset < b.data.length; offset += 4) {
          const gap = Math.abs(a.data[offset] - b.data[offset]) + Math.abs(a.data[offset + 1] - b.data[offset + 1]) + Math.abs(a.data[offset + 2] - b.data[offset + 2])
          // 같은 부분은 흐리게, 달라진 부분은 검은색 또는 붉은색으로 보여 줍니다.
          if (gap > 90) {
            const removed = a.data[offset] + a.data[offset + 1] + a.data[offset + 2] < b.data[offset] + b.data[offset + 1] + b.data[offset + 2]
            b.data[offset] = removed ? 214 : 17
            b.data[offset + 1] = removed ? 40 : 17
            b.data[offset + 2] = removed ? 40 : 17
          } else for (let channel = 0; channel < 3; channel += 1) b.data[offset + channel] = 255 - (255 - b.data[offset + channel]) * 0.22
        }
        context.putImageData(b, 0, 0)
      }
      releaseCanvas(first)
      releaseCanvas(second)
      setDrawing(false)
    })().catch(() => {
      if (!controller.signal.aborted) setDrawing(false)
    })
    return () => controller.abort()
  }, [after, index, mode, pages, sourceDoc])

  const report = output?.report
  return (
    <Modal
      open={output !== null}
      onClose={onClose}
      title={tr("저장 전 최종 확인")}
      description={
        report?.status === 'fail'
          ? tr("검사에서 문제가 발견됐습니다. 원본 문서는 바뀌지 않았습니다.")
          : report?.status === 'warn'
            ? tr("확인이 필요한 항목이 있습니다. 결과를 직접 살펴본 뒤 저장해 주세요.")
            : tr("저장될 파일을 다시 열어 원본과 비교한 결과입니다.")
      }
      variant="sheet"
      size="lg"
      className="sm:max-w-4xl"
      footer={
        <>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>{tr("편집으로 돌아가기")}</Button>
          <Button type="button" size="sm" disabled={busy} onClick={onConfirm}>
            {busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : null}
            {report?.status === 'fail' ? tr("문제를 알고 {0}", [confirmLabel]) : confirmLabel}
          </Button>
        </>
      }
    >
      {output && report ? (
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_17rem]">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Segmented<ViewMode>
                size="sm"
                ariaLabel={tr("비교 방식")}
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'after', label: tr("저장될 결과") },
                  { value: 'before', label: tr("원본") },
                  { value: 'diff', label: tr("달라진 부분") },
                ]}
              />
              <div className="flex items-center gap-1">
                <button type="button" aria-label={tr("이전 페이지")} disabled={index === 0} onClick={() => setIndex(index - 1)} className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border disabled:opacity-30">
                  <ChevronLeft aria-hidden="true" className="size-3.5" />
                </button>
                <span className="min-w-14 text-center font-mono text-[12px]">{index + 1} / {output.pageCount}</span>
                <button type="button" aria-label={tr("다음 페이지")} disabled={index >= output.pageCount - 1} onClick={() => setIndex(index + 1)} className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border disabled:opacity-30">
                  <ChevronRight aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            </div>
            <div className="mt-3 flex max-h-[56dvh] justify-center overflow-auto border border-border bg-[var(--desk)] p-3">
              <canvas ref={canvasRef} aria-label={tr("{0}페이지 미리보기", [index + 1])} role="img" className={cn('h-auto max-w-full self-start bg-background transition-opacity', drawing && 'opacity-50')} style={{ width: 'auto', maxHeight: 'none' }} />
            </div>
          </div>
          <div>
            <p className="eyebrow">{tr("자동 검사")}</p>
            <ul className="mt-2 border-t border-foreground">
              {report.items.map((item) => (
                <li key={item.id} className="flex items-start gap-2.5 border-b border-border py-2.5" data-check={item.id} data-status={item.status}>
                  <StatusMark status={item.status === 'skip' ? 'info' : item.status} showLabel={false} className="mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold">{item.label}</p>
                    <p className="mt-0.5 break-words text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-3 font-mono text-[12px] text-muted-foreground">{formatBytes(output.bytes.length)}</p>
            <p className="mt-2 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
              {tr("자동 검사는 놓치는 부분이 있을 수 있습니다. 중요한 문서는 저장한 파일을 직접 열어 확인해 주세요.")}
            </p>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}

// ---------- 머리말·쪽 번호·워터마크 ----------

const EMPTY_DECOR: PageDecor = { header: '', footer: '', pageNumber: 'none', pageNumberAt: 'bottom-center', fontSize: 9, watermark: '', watermarkOpacity: 0.15 }

export function DecorFields({ value, onChange }: { value: PageDecor; onChange: (value: PageDecor) => void }) {
  const patch = (next: Partial<PageDecor>) => onChange({ ...value, ...next })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block">
        <span className={label}>{tr("머리말")}</span>
        <input className="field mt-1.5" value={value.header} maxLength={80} onChange={(event) => patch({ header: event.target.value })} />
      </label>
      <label className="block">
        <span className={label}>{tr("꼬리말")}</span>
        <input className="field mt-1.5" value={value.footer} maxLength={80} onChange={(event) => patch({ footer: event.target.value })} />
      </label>
      <div>
        <span className={label}>{tr("쪽 번호")}</span>
        <Segmented<PageDecor['pageNumber']>
          size="sm" className="mt-1.5" ariaLabel={tr("쪽 번호")} value={value.pageNumber} onChange={(pageNumber) => patch({ pageNumber })}
          options={[{ value: 'none', label: tr("없음") }, { value: 'n', label: '1' }, { value: 'n/total', label: '1 / 10' }, { value: '- n -', label: '- 1 -' }]}
        />
      </div>
      <div>
        <span className={label}>{tr("번호 위치")}</span>
        <Segmented<PageDecor['pageNumberAt']>
          size="sm" className="mt-1.5" ariaLabel={tr("번호 위치")} value={value.pageNumberAt} onChange={(pageNumberAt) => patch({ pageNumberAt })}
          options={[{ value: 'bottom-center', label: tr("아래 가운데") }, { value: 'bottom-right', label: tr("아래 오른쪽") }, { value: 'top-right', label: tr("위 오른쪽") }]}
        />
      </div>
      <label className="block">
        <span className={label}>{tr("워터마크")}</span>
        <input className="field mt-1.5" value={value.watermark} maxLength={40} placeholder={tr("예: 제출용 사본")} onChange={(event) => patch({ watermark: event.target.value })} />
      </label>
      <label className="block">
        <span className={label}>{tr("워터마크 진하기 {0}%", [Math.round(value.watermarkOpacity * 100)])}</span>
        <input type="range" min={5} max={50} step={5} value={Math.round(value.watermarkOpacity * 100)} onChange={(event) => patch({ watermarkOpacity: Number(event.target.value) / 100 })} className="mt-3 w-full accent-[var(--foreground)]" />
      </label>
    </div>
  )
}

export const emptyDecor = (): PageDecor => ({ ...EMPTY_DECOR })

export function DecorDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const decor = useEditorStore((state) => state.decor)
  const setDecor = useEditorStore((state) => state.setDecor)
  const [value, setValue] = useState<PageDecor>(EMPTY_DECOR)
  useEffect(() => {
    if (open) setValue(decor ?? EMPTY_DECOR)
  }, [open, decor])
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr("머리말 · 쪽 번호 · 워터마크")}
      description={tr("모든 페이지에 같은 모양으로 넣습니다. 편집 화면에는 표시되지 않으며 최종 미리보기에서 확인할 수 있습니다.")}
      variant="sheet"
      size="lg"
      footer={
        <>
          {decor ? (
            <Button type="button" variant="outline" size="sm" onClick={() => { setDecor(null); onClose() }}>{tr("모두 빼기")}</Button>
          ) : null}
          <Button type="button" size="sm" onClick={() => { setDecor(value); onClose() }}>{tr("적용")}</Button>
        </>
      }
    >
      <DecorFields value={value} onChange={setValue} />
    </Modal>
  )
}

// ---------- 찾아 바꾸기 ----------

export function FindDialog({
  open, onClose, pdfDoc, pageMeta, sourceBytes, onJump,
}: {
  open: boolean; onClose: () => void; pdfDoc: PDFDocumentProxy; pageMeta: Record<number, PageMeta>; sourceBytes: Uint8Array; onJump: (pageId: string) => void
}) {
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [replacement, setReplacement] = useState('')
  const [matchCase, setMatchCase] = useState(false)
  const [matches, setMatches] = useState<FindMatch[] | null>(null)
  const [busy, setBusy] = useState(false)

  const search = async () => {
    setBusy(true)
    try {
      const { pages, overlays } = useEditorStore.getState()
      setMatches(await findInDocument(pdfDoc, pages, pageMeta, overlays, query, matchCase))
    } finally {
      setBusy(false)
    }
  }

  const replace = async (targets: FindMatch[]) => {
    setBusy(true)
    try {
      const { overlays, skipped } = await buildReplacements(pdfDoc, sourceBytes, pageMeta, targets, query, replacement, matchCase)
      useEditorStore.getState().addOverlays(overlays)
      toast({
        title: tr("{0}줄을 바꿨습니다", [overlays.length]),
        description: skipped > 0 ? tr("특수한 방식으로 저장된 {0}줄은 바꾸지 못했습니다.", [skipped]) : tr("저장하기 전에 최종 미리보기로 확인해 주세요."),
        tone: skipped > 0 ? 'error' : 'success',
      })
      await search()
    } catch (error) {
      toast({ title: tr("바꾸지 못했습니다"), description: error instanceof Error ? error.message : undefined, tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={tr("찾아 바꾸기")} description={tr("원본 본문에서 찾습니다. 두 줄에 걸친 글자는 찾지 못하며, 바꾼 글자는 비슷한 무료 글꼴로 표시됩니다.")} variant="sheet" size="lg">
      <form
        className="grid gap-3 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault()
          void search()
        }}
      >
        <label className="block">
          <span className={label}>{tr("찾을 글자")}</span>
          <input className="field mt-1.5" value={query} onChange={(event) => { setQuery(event.target.value); setMatches(null) }} />
        </label>
        <label className="block">
          <span className={label}>{tr("바꿀 글자")}</span>
          <input className="field mt-1.5" value={replacement} onChange={(event) => setReplacement(event.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={matchCase} onChange={(event) => { setMatchCase(event.target.checked); setMatches(null) }} className="accent-[var(--foreground)]" />
          {tr("대소문자 구분")}
        </label>
        <div className="flex gap-2 sm:justify-end">
          <Button type="submit" variant="outline" size="sm" disabled={busy || !query.trim()}>{tr("찾기")}</Button>
          <Button type="button" size="sm" disabled={busy || !matches?.length} onClick={() => matches && void replace(matches)}>
            {busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : null}{tr("모두 바꾸기")}</Button>
        </div>
      </form>
      {matches ? (
        <div className="mt-4">
          <p className="text-xs text-muted-foreground" role="status">{matches.length > 0 ? tr("{0}줄에서 찾았습니다.", [matches.length]) : tr("찾는 글자가 없습니다.")}</p>
          <ul className="scroll-slim mt-2 max-h-64 divide-y divide-border overflow-y-auto border-y border-border">
            {matches.slice(0, 200).map((match, index) => (
              <li key={index} className="flex items-center gap-3 py-2 text-[14px]">
                <button type="button" onClick={() => onJump(match.page.id)} className="min-w-0 flex-1 truncate text-left hover:underline">
                  <span className="mr-2 font-mono text-[12px] text-muted-foreground">{match.pageNumber}p</span>{match.segment.text}
                </button>
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void replace([match])}>{tr("바꾸기")}</Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Modal>
  )
}
