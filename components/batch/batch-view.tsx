'use client'

import { useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { LoaderCircle, Trash2 } from 'lucide-react'
import { DecorFields, emptyDecor } from '@/components/editor/editor-dialogs'
import { FileDrop } from '@/components/doitgo/file-drop'
import { PageHeader } from '@/components/doitgo/page-header'
import { Segmented } from '@/components/doitgo/segmented'
import { useToast } from '@/components/doitgo/toast'
import { usePasswordPrompt } from '@/components/pdf/use-pdf-intake'
import { Button } from '@/components/ui/button'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { blobFromBytes, downloadBlob, saveOutputDocument } from '@/lib/documents'
import type { PageDecor } from '@/lib/editor/types'
import { baseName, formatBytes } from '@/lib/format'
import { stampDecor } from '@/lib/pdf/batch'
import { compressPdf, type CompressLevel } from '@/lib/pdf/compress'
import { hasDecor } from '@/lib/pdf/edit'
import { makeSearchable } from '@/lib/pdf/ocr'
import { describePdfError, getPdfPageInfo } from '@/lib/pdf/pdfjs'
import { checkStructure } from '@/lib/pdf/qpdf'
import { tr } from '@/lib/i18n'

type Job = 'compress' | 'decor' | 'ocr'
type Item = { id: string; file: File; state: 'ready' | 'working' | 'done' | 'error'; note?: string; output?: { name: string; bytes: Uint8Array } }

export function BatchView() {
  const { toast } = useToast()
  const { element: passwordPrompt, withPassword } = usePasswordPrompt()
  const wanted = useSearchParams().get('job')
  const [job, setJob] = useState<Job>(wanted === 'decor' || wanted === 'ocr' ? wanted : 'compress')
  const [level, setLevel] = useState<CompressLevel>('normal')
  const [decor, setDecor] = useState<PageDecor>(emptyDecor)
  const [items, setItems] = useState<Item[]>([])
  const [busy, setBusy] = useState(false)

  const patch = (id: string, next: Partial<Item>) => setItems((previous) => previous.map((item) => (item.id === id ? { ...item, ...next } : item)))
  const reset = () => setItems((previous) => previous.map((item) => ({ ...item, state: 'ready', note: undefined, output: undefined })))

  const addFiles = (files: File[]) => {
    const good = files.filter((file) => /\.pdf$/i.test(file.name) && file.size <= MAX_FILE_SIZE).slice(0, 50)
    if (good.length < files.length) toast({ title: tr("50MB 이하의 PDF만 추가했습니다"), tone: 'error' })
    setItems((previous) => [...previous, ...good.map((file): Item => ({ id: `${Date.now()}-${Math.random()}`, file, state: 'ready' }))])
  }

  const run = async () => {
    setBusy(true)
    let done = 0
    for (const item of items) {
      if (item.state === 'done') continue
      patch(item.id, { state: 'working', note: tr("준비 중") })
      try {
        const raw = new Uint8Array(await item.file.arrayBuffer())
        const source = await withPassword(item.file.name, async (password) => (await import('@/lib/pdf/intake')).openPdf(raw, password))
        if (!source) {
          patch(item.id, { state: 'ready', note: undefined })
          continue
        }
        let bytes = source.bytes
        let note = ''
        if (job === 'compress') {
          const result = await compressPdf(bytes, level)
          bytes = result.bytes
          note = result.reduced ? `${formatBytes(result.before)} → ${formatBytes(result.after)}` : tr("줄일 수 있는 사진이 없어 그대로 두었습니다.")
          if (!result.reduced) {
            patch(item.id, { state: 'done', note })
            continue
          }
        } else if (job === 'ocr') {
          const result = await makeSearchable(bytes, { language: 'kor+eng', onProgress: (page, total) => patch(item.id, { note: tr("글자를 읽는 중 {0} / {1}쪽", [page, total]) }) })
          if (result.recognizedPages === 0) {
            patch(item.id, { state: 'done', note: tr("모든 쪽에 이미 글자가 있어 인식할 쪽이 없습니다.") })
            continue
          }
          bytes = result.bytes
          note = tr("{0}쪽 인식 · 엔진 확신도 {1}%", [result.recognizedPages, result.confidence])
        } else {
          bytes = await stampDecor(bytes, decor)
          note = tr("{0}쪽에 적용", [source.pageCount])
        }
        // 저장 전에 다시 열어 쪽수와 구조를 확인합니다.
        const [info, structure] = await Promise.all([getPdfPageInfo(bytes), checkStructure(bytes)])
        if (info.pageCount !== source.pageCount || structure.code === 2) throw new Error(tr("결과 파일 검사에서 문제가 발견되어 저장하지 않았습니다."))
        const suffix = job === 'compress' ? tr("(압축)") : job === 'ocr' ? '(OCR)' : tr("(쪽 표시)")
        const name = `${baseName(item.file.name)} ${suffix}.pdf`
        await saveOutputDocument({ name, blob: blobFromBytes(bytes, 'application/pdf'), kind: 'pdf', pageCount: info.pageCount, download: false, activity: { type: 'batch', title: item.file.name, detail: note } })
        patch(item.id, { state: 'done', note: [note, ...source.notices].join(' · '), output: { name, bytes } })
        done += 1
      } catch (error) {
        console.error('[DOITGO] batch failed', error)
        patch(item.id, { state: 'error', note: describePdfError(error) })
      }
    }
    setBusy(false)
    if (done > 0) toast({ title: tr("{0}개 PDF를 처리해 내 문서에 저장했습니다", [done]), tone: 'success' })
  }

  const outputs = items.flatMap((item) => (item.output ? [item.output] : []))
  const waiting = items.filter((item) => item.state !== 'done').length
  const download = async () => {
    if (outputs.length === 1) return downloadBlob(blobFromBytes(outputs[0].bytes, 'application/pdf'), outputs[0].name)
    const { zipSync } = await import('fflate')
    const entries: Record<string, Uint8Array> = {}
    for (const output of outputs) {
      let name = output.name
      for (let count = 2; name in entries; count += 1) name = output.name.replace(/\.pdf$/, ` ${count}.pdf`)
      entries[name] = output.bytes
    }
    downloadBlob(blobFromBytes(zipSync(entries, { level: 0 }), 'application/zip'), 'doitgo-batch.zip')
  }

  return (
    <div>
      {passwordPrompt}
      <PageHeader title={tr("일괄 처리")} description={tr("여러 PDF에 같은 작업을 한 번에 적용합니다. 원본 파일은 바꾸지 않고 결과만 내 문서에 저장합니다.")} />
      <div className="mt-8 max-w-4xl">
        <Segmented<Job>
          ariaLabel={tr("할 작업")}
          value={job}
          onChange={(next) => {
            setJob(next)
            reset()
          }}
          options={[{ value: 'compress', label: tr("압축"), disabled: busy }, { value: 'decor', label: tr("쪽 번호·워터마크"), disabled: busy }, { value: 'ocr', label: tr("문자 인식(OCR)"), disabled: busy }]}
        />
        <div className="mt-5 rounded-[4px] border border-border p-4 sm:p-5">
          {job === 'compress' ? (
            <Segmented<CompressLevel>
              size="sm" ariaLabel={tr("압축 정도")} value={level}
              onChange={(next) => {
                setLevel(next)
                reset()
              }}
              options={[{ value: 'light', label: tr("화질 우선") }, { value: 'normal', label: tr("보통") }, { value: 'strong', label: tr("용량 우선") }]}
            />
          ) : job === 'decor' ? (
            <DecorFields value={decor} onChange={(next) => { setDecor(next); reset() }} />
          ) : (
            <p className="text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("글자가 없는 쪽만 한국어와 영어로 인식합니다. 쪽마다 몇 초씩 걸립니다.")}</p>
          )}
          <FileDrop compact multiple className="mt-5" accept="application/pdf,.pdf" disabled={busy} onFiles={addFiles} title={tr("PDF를 여러 개 선택하거나 끌어다 놓으세요")} hint={tr("한 번에 50개까지 · 파일당 최대 50MB")} />
          {items.length > 0 ? (
            <ul className="mt-4 divide-y divide-border border-y border-border">
              {items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-2.5" data-state={item.state}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{item.file.name}</span>
                    <span className="block text-[12px] text-muted-foreground" role={item.state === 'error' ? 'alert' : undefined}>{item.note ?? formatBytes(item.file.size)}</span>
                  </span>
                  <span className="shrink-0 text-[12px] font-medium">{item.state === 'working' ? <LoaderCircle aria-label={tr("처리 중")} className="size-3.5 animate-spin" /> : item.state === 'done' ? tr("완료") : item.state === 'error' ? tr("실패") : ''}</span>
                  <button type="button" disabled={busy} aria-label={tr("{0} 목록에서 빼기", [item.file.name])} onClick={() => setItems((previous) => previous.filter((entry) => entry.id !== item.id))} className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border text-muted-foreground hover:bg-muted disabled:opacity-30">
                    <Trash2 aria-hidden="true" className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            <Button type="button" disabled={busy || waiting === 0 || (job === 'decor' && !hasDecor(decor))} onClick={() => void run()}>
              {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}{tr("시작")}</Button>
            {outputs.length > 0 ? <Button type="button" variant="outline" disabled={busy} onClick={() => void download()}>{outputs.length > 1 ? tr("모두 ZIP으로 받기") : tr("내려받기")}</Button> : null}
          </div>
        </div>
      </div>
    </div>
  )
}
