'use client'

import { useMemo, useState } from 'react'
import { Download, LoaderCircle, Trash2 } from 'lucide-react'
import { FileDrop } from '@/components/doitgo/file-drop'
import { useToast } from '@/components/doitgo/toast'
import { usePasswordPrompt } from '@/components/pdf/use-pdf-intake'
import { Button } from '@/components/ui/button'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { CONVERSIONS, convertDocument, detectSource, type ConversionResult, type Fidelity, type TargetFormat } from '@/lib/convert/hub'
import { blobFromBytes, downloadBlob, saveOutputDocument } from '@/lib/documents'
import { formatBytes } from '@/lib/format'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

type Item = {
  id: string
  name: string
  bytes: Uint8Array
  source: NonNullable<ReturnType<typeof detectSource>>
  target: TargetFormat
  state: 'ready' | 'working' | 'done' | 'error'
  progress?: string
  result?: ConversionResult
  error?: string
}

const FIDELITY: Record<Fidelity, { label: string; text: string }> = {
  high: { label: tr("배치 유지"), text: tr("쪽 배치, 표, 그림을 원본에 가깝게 옮깁니다. 글꼴은 달라질 수 있습니다.") },
  medium: { label: tr("내용·표 유지"), text: tr("글, 표 구조, 기본 글자 모양을 옮깁니다. 줄바꿈과 쪽수는 달라집니다.") },
  low: { label: tr("글 위주"), text: tr("글과 표의 값만 옮깁니다. 디자인과 배치는 사라집니다.") },
}

export const CONVERT_ACCEPT = '.pdf,.hwp,.hwpx,.docx,.xlsx,.pptx,.txt,.csv'

/** prefer: 메뉴에서 고른 변환 형식. 그 형식으로 바꿀 수 있는 파일이면 처음부터 골라 둡니다. */
export function DocumentConverter({ initial, prefer }: { initial?: { name: string; bytes: Uint8Array } | null; prefer?: string | null }) {
  const { toast } = useToast()
  const { element: passwordPrompt, withPassword } = usePasswordPrompt()
  const [items, setItems] = useState<Item[]>(() => (initial ? toItems([initial], prefer) : []))
  const [busy, setBusy] = useState(false)

  const patch = (id: string, next: Partial<Item>) => setItems((previous) => previous.map((item) => (item.id === id ? { ...item, ...next } : item)))

  const addFiles = async (files: File[]) => {
    const accepted: { name: string; bytes: Uint8Array }[] = []
    for (const file of files.slice(0, 30)) {
      if (file.size > MAX_FILE_SIZE) toast({ title: tr("{0} 파일이 너무 큽니다", [file.name]), description: tr("파일당 50MB 이하만 사용할 수 있습니다."), tone: 'error' })
      else accepted.push({ name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) })
    }
    const next = toItems(accepted, prefer)
    if (next.length < accepted.length) toast({ title: tr("지원하지 않는 형식이거나 확장자와 내용이 다른 파일은 뺐습니다"), tone: 'error' })
    setItems((previous) => [...previous, ...next])
  }

  const run = async () => {
    setBusy(true)
    let done = 0
    for (const item of items) {
      if (item.state === 'done') continue
      patch(item.id, { state: 'working', progress: tr("준비 중"), error: undefined })
      try {
        const result = await withPassword(item.name, async (password) => {
          // PDF는 손상·암호를 먼저 정리한 뒤 변환합니다.
          const bytes = item.source === 'pdf' ? (await (await import('@/lib/pdf/intake')).openPdf(item.bytes, password)).bytes : item.bytes
          return convertDocument({ name: item.name, bytes, target: item.target, password: item.source === 'pdf' ? undefined : password, onProgress: (progress) => patch(item.id, { progress }) })
        })
        if (!result) {
          patch(item.id, { state: 'ready', progress: undefined })
          continue
        }
        for (const file of result.files) {
          await saveOutputDocument({
            name: file.name, blob: blobFromBytes(file.bytes, file.mime), kind: item.target === 'pdf' ? 'converted' : 'file', pageCount: file.pageCount, download: false,
            activity: { type: 'convert', title: item.name, detail: `${item.source.toUpperCase()} → ${item.target.toUpperCase()}` },
          })
        }
        patch(item.id, { state: 'done', progress: undefined, result })
        done += 1
      } catch (error) {
        console.error('[DOITGO] conversion failed', error)
        patch(item.id, { state: 'error', progress: undefined, error: error instanceof Error ? error.message : tr("다시 시도해 주세요.") })
      }
    }
    setBusy(false)
    if (done > 0) toast({ title: tr("{0}개 문서를 변환해 내 문서에 저장했습니다", [done]), tone: 'success' })
  }

  const finished = items.filter((item) => item.state === 'done')
  const waiting = items.filter((item) => item.state !== 'done').length

  const downloadAll = async () => {
    const { zipSync } = await import('fflate')
    const entries: Record<string, Uint8Array> = {}
    for (const file of finished.flatMap((item) => item.result!.files)) {
      let name = file.name
      for (let count = 2; name in entries; count += 1) name = file.name.replace(/(\.[^.]+)$/, ` (${count})$1`)
      entries[name] = file.bytes
    }
    downloadBlob(blobFromBytes(zipSync(entries, { level: 0 }), 'application/zip'), 'doitgo-converted.zip')
  }

  return (
    <div className="p-4 sm:p-5">
      {passwordPrompt}
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-[15px] font-semibold">{tr("문서 형식 바꾸기")}</h2>
        <span className="text-[12px] text-muted-foreground">PDF · HWP · HWPX · DOCX · XLSX · PPTX · TXT · CSV</span>
      </div>
      <FileDrop compact multiple className="mt-3" accept={CONVERT_ACCEPT} disabled={busy} onFiles={(files) => void addFiles(files)} title={tr("변환할 문서를 선택하거나 끌어다 놓으세요")} hint={tr("여러 개를 한 번에 바꿀 수 있습니다 · 파일당 최대 50MB")} />

      {items.length > 0 ? (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {items.map((item) => {
            const fidelity = FIDELITY[CONVERSIONS[item.source][item.target]!]
            return (
              <li key={item.id} className="py-3" data-convert={item.name} data-state={item.state}>
                <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-3">
                  <span className="min-w-0 flex-1 basis-full sm:basis-auto">
                    <span className="block truncate text-[14px] font-medium" title={item.name}>{item.name}</span>
                    <span className="font-mono text-[12px] text-muted-foreground">{item.source.toUpperCase()} · {formatBytes(item.bytes.length)}</span>
                  </span>
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span aria-hidden="true">→</span>
                    <select
                      aria-label={tr("{0}의 변환 형식", [item.name])}
                      className="field w-auto"
                      value={item.target}
                      disabled={busy}
                      onChange={(event) => patch(item.id, { target: event.target.value as TargetFormat, state: 'ready', result: undefined, error: undefined })}
                    >
                      {(Object.keys(CONVERSIONS[item.source]) as TargetFormat[]).map((target) => (
                        <option key={target} value={target}>{target.toUpperCase()}</option>
                      ))}
                    </select>
                  </label>
                  <span className={cn('shrink-0 rounded-[2px] border px-1.5 py-0.5 text-[12px]', CONVERSIONS[item.source][item.target] === 'high' ? 'border-foreground' : 'border-dashed border-foreground/50 text-muted-foreground')}>{fidelity.label}</span>
                  <button type="button" aria-label={tr("{0} 목록에서 빼기", [item.name])} disabled={busy} onClick={() => setItems((previous) => previous.filter((entry) => entry.id !== item.id))} className="inline-flex size-7 shrink-0 items-center justify-center rounded-[2px] border border-border text-muted-foreground hover:bg-muted disabled:opacity-30">
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </button>
                </div>
                {item.state === 'ready' ? <p className="mt-1.5 text-[12px] text-muted-foreground">{fidelity.text}</p> : null}
                {item.state === 'working' ? (
                  <p role="status" className="mt-1.5 flex items-center gap-1.5 text-[12px]"><LoaderCircle aria-hidden="true" className="size-3 animate-spin" />{item.progress}</p>
                ) : null}
                {item.state === 'error' ? <p role="alert" className="mt-1.5 text-[12px] font-medium">{tr("변환하지 못했습니다")}: {item.error}</p> : null}
                {item.result ? (
                  <div className="mt-2 rounded-[3px] bg-muted/60 p-3">
                    <p className="text-[12px] font-medium">
                      {tr("다시 열어 확인: 원본 글자의 {0}%가 결과에 있습니다.", [(Math.floor(item.result.kept.ratio * 1000) / 10).toFixed(1)])}
                    </p>
                    {item.result.warnings.length > 0 ? (
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                        {item.result.warnings.map((warning) => <li key={warning}>{warning}</li>)}
                      </ul>
                    ) : null}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {item.result.files.map((file) => (
                        <Button key={file.name} type="button" variant="outline" size="sm" onClick={() => downloadBlob(blobFromBytes(file.bytes, file.mime), file.name)}>
                          <Download aria-hidden="true" className="size-3.5" />{file.name}{file.pageCount ? ` · ${tr("{0}쪽", [file.pageCount])}` : ''}
                        </Button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : null}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button type="button" disabled={busy || waiting === 0} onClick={() => void run()}>
          {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
          {waiting > 1 ? tr("{0}개 변환", [waiting]) : tr("변환")}
        </Button>
        {finished.length > 1 ? <Button type="button" variant="outline" disabled={busy} onClick={() => void downloadAll()}>{tr("모두 ZIP으로 받기")}</Button> : null}
      </div>
    </div>
  )
}

function toItems(files: { name: string; bytes: Uint8Array }[], prefer?: string | null): Item[] {
  return files.flatMap(({ name, bytes }): Item[] => {
    const source = detectSource(name, bytes)
    if (!source) return []
    const targets = Object.keys(CONVERSIONS[source]) as TargetFormat[]
    const target = targets.find((item) => item === prefer) ?? targets[0]
    return [{ id: `${Date.now()}-${Math.random()}`, name, bytes, source, target, state: 'ready' }]
  })
}

/** 변환 형식별로 무엇이 유지되는지 보여 주는 표 */
export function ConversionMatrix() {
  const targets: TargetFormat[] = ['pdf', 'hwpx', 'hwp', 'docx', 'xlsx', 'csv', 'txt']
  const mark = useMemo(() => ({ high: '●', medium: '◐', low: '○' }) as const, [])
  return (
    <div>
      <p className="eyebrow">{tr("변환 범위")}</p>
      <div tabIndex={0} role="region" aria-label={tr("변환 범위")} className="scroll-slim relative mt-3 overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring">
        <table className="w-full min-w-[320px] border-collapse text-center font-mono text-[12px]">
          <thead>
            <tr className="border-b border-foreground">
              <th scope="col" className="py-1.5 text-left font-medium">{tr("원본")}</th>
              {targets.map((target) => <th key={target} scope="col" className="py-1.5 font-medium">{target.toUpperCase()}</th>)}
            </tr>
          </thead>
          <tbody>
            {Object.entries(CONVERSIONS).map(([source, map]) => (
              <tr key={source} className="border-b border-border">
                <th scope="row" className="py-1.5 text-left font-medium">{source.toUpperCase()}</th>
                {targets.map((target) => {
                  const level = map[target]
                  return <td key={target} className="py-1.5" title={level ? FIDELITY[level].text : tr("지원하지 않음")}>{level ? <><span aria-hidden="true">{mark[level]}</span><span className="sr-only">{FIDELITY[level].label}</span></> : <span className="text-muted-foreground/50">–</span>}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="mt-3 space-y-1.5 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
        {(['high', 'medium', 'low'] as const).map((level) => <li key={level}>{mark[level]} <span className="font-medium text-foreground">{FIDELITY[level].label}</span> — {FIDELITY[level].text}</li>)}
      </ul>
      <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
        {tr("예전 형식(DOC, XLS, PPT)과 배포용·DRM 문서는 지원하지 않습니다. 어떤 형식도 원본과 완전히 같다고 보장하지 않으므로 제출 전에 결과를 직접 확인해 주세요.")}
      </p>
    </div>
  )
}
