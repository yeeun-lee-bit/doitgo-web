'use client'

import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { zipSync } from 'fflate'
import {
  ArrowDown,
  ArrowUp,
  Check,
  FileText,
  LoaderCircle,
  RotateCw,
  Trash2,
} from 'lucide-react'
import { FileDrop } from '@/components/doitgo/file-drop'
import { PageHeader } from '@/components/doitgo/page-header'
import { ResultCard, type ResultCardData } from '@/components/doitgo/result-card'
import { Segmented } from '@/components/doitgo/segmented'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { usePdfIntake } from '@/components/pdf/use-pdf-intake'
import { PdfThumbnail } from '@/components/pdf/pdf-thumbnail'
import { useElementWidth } from '@/hooks/use-element-width'
import { MAX_FILE_SIZE, MAX_MERGE_TOTAL_SIZE } from '@/lib/constants'
import { revalidateActivity, useStoredDocument } from '@/lib/data'
import { addActivity , getSetting } from '@/lib/db'
import {
  blobFromBytes,
  pdfBlobFromBytes,
  saveOutputDocument, downloadBlob } from '@/lib/documents'
import { baseName, formatBytes, sanitizeFilename } from '@/lib/format'
import {
  extractPdfPages,
  mergePdfBytes,
  parsePageList,
  rotatePdfPages,
  splitPdfIntoRanges,
} from '@/lib/pdf/ops'
import {
  describePdfError,
  destroyPdfDocument,
  isEditRestricted,
  loadPdfDocument,
  restrictedMessage,
} from '@/lib/pdf/pdfjs'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

type OrganizeMode = 'merge' | 'split' | 'extract' | 'rotate'

type PdfSource = {
  name: string
  bytes: Uint8Array
  doc: PDFDocumentProxy
  pageCount: number
  baseRotations: number[]
}

function parseSplitGroups(input: string, totalPages: number): number[][] {
  const cleaned = input.replace(/\s+/g, '')
  if (!cleaned) throw new Error(tr("분할 범위를 입력하세요. 예: 1-3, 4-8"))
  const groups: number[][] = []
  for (const part of cleaned.split(',')) {
    if (!part) continue
    const match = part.match(/^(\d+)(?:[-~](\d+))?$/)
    if (!match) throw new Error(tr("범위 형식이 올바르지 않습니다: {0}", [part]))
    const start = Number(match[1])
    const end = match[2] ? Number(match[2]) : start
    if (start < 1 || end < 1 || start > totalPages || end > totalPages || start > end) {
      throw new Error(tr("페이지 범위를 확인해 주세요: {0}", [part]))
    }
    groups.push(Array.from({ length: end - start + 1 }, (_, index) => start - 1 + index))
  }
  if (groups.length === 0) throw new Error(tr("분할 범위를 입력하세요."))
  const seen = new Set<number>()
  for (const group of groups) {
    for (const page of group) {
      if (seen.has(page)) throw new Error(tr("같은 페이지가 두 개 이상의 범위에 포함되었습니다."))
      seen.add(page)
    }
  }
  return groups
}

function PageTile({
  source,
  index,
  rotation,
  selectable,
  selected,
  onToggle,
  onRotate,
}: {
  source: PdfSource
  index: number
  rotation: number
  selectable?: boolean
  selected?: boolean
  onToggle?: (index: number) => void
  onRotate?: (index: number) => void
}) {
  const [measureRef, width] = useElementWidth<HTMLDivElement>()
  const thumbWidth = Math.max(56, Math.floor(width))

  const body = (
    <>
      
      <div ref={measureRef} className="w-full">
        
        {width > 0 ? (
          <PdfThumbnail
            document={source.doc}
            pageNumber={index + 1}
            rotation={rotation}
            width={thumbWidth}
            className="border border-border"
          />
        ) : (
          <div className="aspect-[210/297] w-full animate-pulse bg-muted" />
        )}
      </div>
      <div className="mt-2 flex w-full items-center justify-between gap-2 px-0.5">
        
        <span className="font-mono text-[12px] text-muted-foreground">
          
          p. {index + 1}
          {onRotate && rotation !== source.baseRotations[index]
            ? ` · +${(((rotation - source.baseRotations[index]) % 360) + 360) % 360}°`
            : ''}
        </span>
        {selectable ? (
          <span
            className={cn(
              'flex size-4 items-center justify-center rounded-[2px] border',
              selected ? 'border-foreground bg-foreground text-background' : 'border-input',
            )}
          >
            
            {selected ? <Check aria-hidden="true" className="size-3" strokeWidth={3} /> : null}
          </span>
        ) : null}
        {onRotate ? (
          <button
            type="button"
            aria-label={tr("페이지 {0} 시계 방향으로 90도 회전", [index + 1])}
            onClick={() => onRotate(index)}
            className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            
            <RotateCw aria-hidden="true" className="size-3.5" />
          </button>
        ) : null}
      </div>
    </>
  )

  if (selectable) {
    return (
      <button
        type="button"
        aria-pressed={selected}
        aria-label={tr("페이지 {0}{1}", [index + 1, selected ? tr(" 선택 해제") : tr(" 선택")])}
        onClick={() => onToggle?.(index)}
        className={cn(
          'flex flex-col items-center rounded-[3px] border p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
          selected
            ? 'border-foreground bg-muted/50'
            : 'border-border bg-background hover:border-foreground/40',
        )}
      >
        
        {body}
      </button>
    )
  }

  return (
    <div className="flex flex-col items-center rounded-[3px] border border-border bg-background p-1.5">
      
      {body}
    </div>
  )
}

function PageGrid({
  source,
  rotations,
  selected,
  onToggle,
  onRotate,
}: {
  source: PdfSource
  rotations?: Record<number, number>
  selected?: Set<number>
  onToggle?: (index: number) => void
  onRotate?: (index: number) => void
}) {
  const selectable = Boolean(onToggle)
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-3">
      
      {Array.from({ length: source.pageCount }, (_, index) => {
        const rotation = (source.baseRotations[index] + (rotations?.[index] ?? 0)) % 360
        return (
          <PageTile
            key={index}
            source={source}
            index={index}
            rotation={rotation}
            selectable={selectable}
            selected={selected?.has(index)}
            onToggle={onToggle}
            onRotate={onRotate}
          />
        )
      })}
    </div>
  )
}

export function OrganizeView() {
  const searchParams = useSearchParams()
  const docId = searchParams.get('doc')
  const { toast } = useToast()
  const { data: storedDoc } = useStoredDocument(docId)

  const [mode, setMode] = useState<OrganizeMode>(() => {
    const wanted = searchParams.get('mode')
    if (wanted === 'merge' || wanted === 'split' || wanted === 'extract' || wanted === 'rotate') return wanted
    return docId ? 'extract' : 'merge'
  })
  const [busy, setBusy] = useState(false)
  const { element: passwordPrompt, prepare } = usePdfIntake()
  const [progress, setProgress] = useState<string | null>(null)
  const [result, setResult] = useState<ResultCardData | null>(null)

  // Merge state
  const [mergeFiles, setMergeFiles] = useState<{ id: string; file: File }[]>([])

  // Single-PDF state
  const [source, setSource] = useState<PdfSource | null>(null)
  const [sourceLoading, setSourceLoading] = useState(false)
  const [sourceError, setSourceError] = useState<string | null>(null)
  const [loadedDocId, setLoadedDocId] = useState<string | null>(null)

  // Split state
  const [splitMethod, setSplitMethod] = useState<'each' | 'range'>('each')
  const [splitRanges, setSplitRanges] = useState('')

  // Extract state
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [extractRange, setExtractRange] = useState('')

  // Rotate state
  const [rotations, setRotations] = useState<Record<number, number>>({})

  const docRef = useRef<PDFDocumentProxy | null>(null)
  useEffect(
    () => () => {
      if (docRef.current) void destroyPdfDocument(docRef.current)
      docRef.current = null
    },
    [],
  )

  const loadSource = async (name: string, bytes: Uint8Array) => {
    setSourceLoading(true)
    setSourceError(null)
    try {
      const pdfDoc = await loadPdfDocument(bytes)
      if (await isEditRestricted(pdfDoc)) {
        void destroyPdfDocument(pdfDoc)
        setSourceError(restrictedMessage())
        return
      }
      const baseRotations: number[] = []
      for (let number = 1; number <= pdfDoc.numPages; number += 1) {
        const page = await pdfDoc.getPage(number)
        baseRotations.push(page.rotate ?? 0)
      }
      if (docRef.current) void destroyPdfDocument(docRef.current)
      docRef.current = pdfDoc
      setSource({ name, bytes, doc: pdfDoc, pageCount: pdfDoc.numPages, baseRotations })
      setSelected(new Set())
      setRotations({})
      setExtractRange('')
      setSplitRanges('')
      setResult(null)
    } catch (error) {
      console.error('[DOITGO] organize source load failed', error)
      setSourceError(describePdfError(error))
    } finally {
      setSourceLoading(false)
    }
  }

  useEffect(() => {
    if (!storedDoc || loadedDocId === storedDoc.id) return
    if (!(storedDoc.mime === 'application/pdf' || storedDoc.name.toLowerCase().endsWith('.pdf'))) return
    setLoadedDocId(storedDoc.id)
    ;(async () => {
      try {
        const buffer = await storedDoc.blob.arrayBuffer()
        await loadSource(storedDoc.name, new Uint8Array(buffer))
      } catch {
        setSourceError(tr("저장된 문서를 읽지 못했습니다."))
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storedDoc, loadedDocId])

  const clearSource = () => {
    if (docRef.current) void destroyPdfDocument(docRef.current)
    docRef.current = null
    setSource(null)
    setSourceError(null)
    setSelected(new Set())
    setRotations({})
    setSplitRanges('')
    setExtractRange('')
    setResult(null)
    setLoadedDocId(null)
  }

  const handlePickSource = async (file: File) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      toast({ title: tr("PDF 파일만 선택할 수 있습니다"), tone: 'error' })
      return
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({ title: tr("파일이 너무 큽니다"), description: tr("50MB 이하의 PDF를 선택해 주세요."), tone: 'error' })
      return
    }
    setResult(null)
    try {
      const info = await prepare(file)
      if (info) await loadSource(file.name, info.bytes)
    } catch (error) {
      setSourceError(describePdfError(error))
    }
  }

  const switchMode = (next: OrganizeMode) => {
    setMode(next)
    setResult(null)
    setProgress(null)
  }

  // ---------- Merge ----------
  const handleAddMergeFiles = (files: File[]) => {
    for (const file of files) {
      if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
        toast({ title: tr("PDF가 아닌 파일이 있습니다: {0}", [file.name]), tone: 'error' })
        return
      }
      if (file.size > MAX_FILE_SIZE) {
        toast({ title: tr("{0} 파일이 너무 큽니다", [file.name]), description: tr("파일당 50MB 이하만 사용할 수 있습니다."), tone: 'error' })
        return
      }
    }
    setMergeFiles((previous) => {
      const next = [...previous, ...files.map((file) => ({ id: `${Date.now()}-${Math.random()}`, file }))]
      const total = next.reduce((sum, item) => sum + item.file.size, 0)
      if (total > MAX_MERGE_TOTAL_SIZE) {
        toast({ title: tr("합치는 파일의 전체 크기가 너무 큽니다"), description: tr("전체 100MB 이하로 맞춰 주세요."), tone: 'error' })
        return previous
      }
      return next
    })
    setResult(null)
  }

  const moveMergeFile = (index: number, direction: -1 | 1) => {
    setMergeFiles((previous) => {
      const target = index + direction
      if (target < 0 || target >= previous.length) return previous
      const next = [...previous]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const runMerge = async () => {
    setBusy(true)
    setProgress(null)
    setResult(null)
    try {
      if (mergeFiles.length < 2) throw new Error(tr("PDF를 두 개 이상 추가하세요."))
      const items: { name: string; bytes: Uint8Array }[] = []
      for (let index = 0; index < mergeFiles.length; index += 1) {
        setProgress(tr("파일 확인 중 {0} / {1}", [index + 1, mergeFiles.length]))
        const { file } = mergeFiles[index]
        const info = await prepare(file).catch((error) => {
          // 여러 파일 중 어느 파일이 문제인지 알려 줍니다.
          throw new Error(`${file.name} — ${describePdfError(error)}`)
        })
        if (!info) throw new Error(tr("비밀번호 입력을 취소해 병합을 멈췄습니다."))
        items.push({ name: file.name, bytes: info.bytes })
      }
      setProgress(tr("병합하는 중"))
      const { bytes, pageCount } = await mergePdfBytes(items, tr("{0} 병합 문서", [baseName(mergeFiles[0].file.name)]))
      const blob = await pdfBlobFromBytes(bytes)
      const name = sanitizeFilename(tr("{0}-병합.pdf", [baseName(mergeFiles[0].file.name)]))
      const saved = await saveOutputDocument({
        name,
        blob,
        kind: 'pdf',
        pageCount,
        activity: {
          type: 'organize',
          title: name,
          detail: tr("PDF {0}개 → {1}페이지 병합", [mergeFiles.length, pageCount]),
        },
      })
      setResult({
        blob,
        name: saved.name,
        summary: tr("PDF {0}개를 {1}페이지 문서로 병합하고 내 문서에 저장했습니다.", [mergeFiles.length, pageCount]),
        savedDocId: saved.id,
      })
      toast({ title: tr("PDF를 병합했습니다"), tone: 'success' })
    } catch (error) {
      console.error('[DOITGO] merge failed', error)
      toast({
        title: tr("병합하지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  // ---------- Split ----------
  const runSplit = async () => {
    if (!source) return
    setBusy(true)
    setProgress(null)
    setResult(null)
    try {
      let groups: number[][]
      if (splitMethod === 'each') {
        groups = Array.from({ length: source.pageCount }, (_, index) => [index])
      } else {
        groups = parseSplitGroups(splitRanges, source.pageCount)
      }
      setProgress(tr("문서를 나누는 중"))
      const outputs = await splitPdfIntoRanges(source.bytes, groups)
      const base = sanitizeFilename(baseName(source.name))
      const entries: Record<string, Uint8Array> = {}
      for (const output of outputs) {
        entries[`${base}-${output.label}.pdf`] = output.bytes
      }
      const zipped = zipSync(entries, { level: 0 })
      const name = tr("{0}-분할.zip", [base])
      const zipBlob = blobFromBytes(zipped, 'application/zip')
      if (await getSetting('autoDownload', true)) downloadBlob(zipBlob, name)
      await addActivity({
        type: 'organize',
        title: source.name,
        detail: tr("PDF {0}페이지 → {1}개 파일로 분할", [source.pageCount, outputs.length]),
      })
      await revalidateActivity()
      setResult({
        blob: zipBlob,
        name,
        summary: tr("{0}페이지를 {1}개의 PDF로 나눠 ZIP으로 묶었습니다.", [source.pageCount, outputs.length]),
      })
      toast({ title: tr("문서를 분할했습니다"), tone: 'success' })
    } catch (error) {
      console.error('[DOITGO] split failed', error)
      toast({
        title: tr("분할하지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  // ---------- Extract ----------
  const togglePage = (index: number) => {
    setSelected((previous) => {
      const next = new Set(previous)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
    setResult(null)
  }

  const applyExtractRange = () => {
    if (!source) return
    try {
      const indices = parsePageList(extractRange, source.pageCount)
      if (indices.length === 0) throw new Error(tr("페이지를 입력하세요. 예: 1-3, 5"))
      setSelected(new Set(indices))
      setResult(null)
    } catch (error) {
      toast({
        title: tr("페이지 범위를 확인해 주세요"),
        description: error instanceof Error ? error.message : undefined,
        tone: 'error',
      })
    }
  }

  const runExtract = async () => {
    if (!source) return
    setBusy(true)
    setProgress(null)
    setResult(null)
    try {
      const indices = Array.from(selected).sort((a, b) => a - b)
      if (indices.length === 0) throw new Error(tr("추출할 페이지를 선택하세요."))
      const { bytes, pageCount } = await extractPdfPages(
        source.bytes,
        indices,
      )
      const blob = await pdfBlobFromBytes(bytes)
      const name = sanitizeFilename(tr("{0}-추출.pdf", [baseName(source.name)]))
      const saved = await saveOutputDocument({
        name,
        blob,
        kind: 'pdf',
        pageCount,
        activity: {
          type: 'organize',
          title: name,
          detail: tr("원본 {0}페이지 중 {1}페이지 추출", [source.pageCount, pageCount]),
        },
      })
      setResult({
        blob,
        name: saved.name,
        summary: tr("선택한 {0}페이지를 새 PDF로 만들고 내 문서에 저장했습니다.", [pageCount]),
        savedDocId: saved.id,
      })
      toast({ title: tr("페이지를 추출했습니다"), tone: 'success' })
    } catch (error) {
      console.error('[DOITGO] extract failed', error)
      toast({
        title: tr("추출하지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  // ---------- Rotate ----------
  const rotateOne = (index: number) => {
    setRotations((previous) => ({
      ...previous,
      [index]: (((previous[index] ?? 0) + 90) % 360),
    }))
    setResult(null)
  }

  const rotateAll = () => {
    if (!source) return
    setRotations((previous) => {
      const next: Record<number, number> = {}
      for (let index = 0; index < source.pageCount; index += 1) {
        next[index] = (((previous[index] ?? 0) + 90) % 360)
      }
      return next
    })
    setResult(null)
  }

  const runRotate = async () => {
    if (!source) return
    setBusy(true)
    setProgress(null)
    setResult(null)
    try {
      const changed = Object.values(rotations).filter((value) => value % 360 !== 0).length
      if (changed === 0) throw new Error(tr("회전할 페이지를 먼저 정하세요."))
      const { bytes, pageCount } = await rotatePdfPages(
        source.bytes,
        rotations,
      )
      const blob = await pdfBlobFromBytes(bytes)
      const name = sanitizeFilename(tr("{0}-회전.pdf", [baseName(source.name)]))
      const saved = await saveOutputDocument({
        name,
        blob,
        kind: 'pdf',
        pageCount,
        activity: {
          type: 'organize',
          title: name,
          detail: tr("{0}페이지 회전 적용", [changed]),
        },
      })
      setResult({
        blob,
        name: saved.name,
        summary: tr("{0}페이지에 회전을 적용해 새 PDF로 저장했습니다.", [changed]),
        savedDocId: saved.id,
      })
      toast({ title: tr("회전을 적용했습니다"), tone: 'success' })
    } catch (error) {
      console.error('[DOITGO] rotate failed', error)
      toast({
        title: tr("회전하지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const sourceLoadedFromDoc = Boolean(loadedDocId && source)
  const modeDescription: Record<OrganizeMode, string> = {
    merge: tr("여러 PDF를 원하는 순서대로 합칩니다."),
    split: tr("한 PDF를 페이지별 또는 지정한 범위별로 나눕니다."),
    extract: tr("필요한 페이지만 골라 새 PDF로 만듭니다."),
    rotate: tr("페이지를 시계 방향으로 회전합니다."),
  }

  const renderSourcePicker = () => {
    if (sourceLoading) {
      return (
        <div className="flex h-28 items-center justify-center gap-2 rounded-[3px] border border-dashed border-border text-xs text-muted-foreground">
          
          <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />{tr("PDF를 불러오는 중")}</div>
      )
    }
    if (source) {
      return (
        <div className="flex items-center gap-3 rounded-[3px] border border-border bg-muted/30 px-3 py-3">
          
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[2px] border border-border bg-background">
            
            <FileText aria-hidden="true" className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            
            <span className="block truncate text-[14px] font-medium">{source.name}</span>
            <span className="block font-mono text-[12px] text-muted-foreground">{tr("{0}페이지 · {1}{2}", [source.pageCount, formatBytes(source.bytes.byteLength), sourceLoadedFromDoc ? tr(" · 내 문서에서 불러옴") : ''])}</span>
          </span>
          <button
            type="button"
            onClick={clearSource}
            className="shrink-0 rounded-[2px] text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            {tr("다른 PDF")}</button>
        </div>
      )
    }
    return (
      <div>
        
        <FileDrop
          compact
          accept="application/pdf,.pdf"
          disabled={busy}
          onFiles={(files) => {
            const file = files[0]
            if (file) void handlePickSource(file)
          }}
          title={tr("PDF 파일을 선택하세요")}
          hint={tr("PDF · 최대 50MB")}
        />
        {sourceError ? (
          <p role="alert" className="mt-2 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
            
            {sourceError}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div>
      {passwordPrompt}
      
      <PageHeader
        title={tr("페이지 정리")}
        description={tr("PDF를 병합하거나 나누고, 필요한 페이지만 추출하고, 방향이 잘못된 페이지를 회전합니다. 모든 처리는 브라우저 안에서 실행됩니다.")}
      />

      <div className="mt-8">
        
        <Segmented<OrganizeMode>
          ariaLabel={tr("페이지 정리 방식")}
          value={mode}
          onChange={switchMode}
          options={[
            { value: 'merge', label: tr("병합") },
            { value: 'split', label: tr("분할") },
            { value: 'extract', label: tr("추출") },
            { value: 'rotate', label: tr("회전") },
          ]}
        />
        <p className="mt-3 text-[14px] text-muted-foreground">{modeDescription[mode]}</p>
      </div>

      <div className="mt-5 rounded-[4px] border border-border">
        
        {mode === 'merge' ? (
          <div className="p-4 sm:p-5">
            
            <div className="flex items-baseline justify-between gap-3">
              
              <h2 className="text-[15px] font-semibold">{tr("PDF 병합")}</h2>
              <span className="text-[12px] text-muted-foreground">
                
                {mergeFiles.length} files
              </span>
            </div>
            <div className="mt-3">
              
              <FileDrop
                compact
                multiple
                accept="application/pdf,.pdf"
                disabled={busy}
                onFiles={handleAddMergeFiles}
                title={tr("합칠 PDF를 추가하세요")}
                hint={tr("추가한 순서대로 이어 붙입니다 · 전체 100MB 이하")}
              />
            </div>
            {mergeFiles.length > 0 ? (
              <>
                
                <ul className="mt-4 divide-y divide-border rounded-[3px] border border-border">
                  
                  {mergeFiles.map((item, index) => (
                    <li key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                      
                      <span className="font-mono text-[12px] text-muted-foreground">
                        
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <FileText aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        
                        <span className="block truncate text-[14px] font-medium">{item.file.name}</span>
                        <span className="block font-mono text-[12px] text-muted-foreground">
                          
                          {formatBytes(item.file.size)}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1">
                        
                        <button
                          type="button"
                          aria-label={tr("{0} 위로 이동", [item.file.name])}
                          disabled={index === 0}
                          onClick={() => moveMergeFile(index, -1)}
                          className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                        >
                          
                          <ArrowUp aria-hidden="true" className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={tr("{0} 아래로 이동", [item.file.name])}
                          disabled={index === mergeFiles.length - 1}
                          onClick={() => moveMergeFile(index, 1)}
                          className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                        >
                          
                          <ArrowDown aria-hidden="true" className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={tr("{0} 목록에서 빼기", [item.file.name])}
                          onClick={() => setMergeFiles((previous) => previous.filter((entry) => entry.id !== item.id))}
                          className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        >
                          
                          <Trash2 aria-hidden="true" className="size-3.5" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[12px] text-muted-foreground">
                  {tr("맨 위 파일이 새 PDF의 첫 페이지가 됩니다.")}</p>
              </>
            ) : null}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              
              <Button type="button" onClick={() => void runMerge()} disabled={busy || mergeFiles.length < 2}>
                
                {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}{tr("PDF 병합")}</Button>
              {progress ? <span className="text-xs text-muted-foreground">{progress}</span> : null}
              {mergeFiles.length > 0 && !busy ? (
                <button
                  type="button"
                  onClick={() => {
                    setMergeFiles([])
                    setResult(null)
                  }}
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                >
                  {tr("목록 비우기")}</button>
              ) : null}
            </div>
          </div>
        ) : null}

        {mode === 'split' || mode === 'extract' || mode === 'rotate' ? (
          <div className="p-4 sm:p-5">
            
            <div className="flex items-baseline justify-between gap-3">
              
              <h2 className="text-[15px] font-semibold">
                
                {mode === 'split' ? tr("PDF 분할") : mode === 'extract' ? tr("페이지 추출") : tr("페이지 회전")}
              </h2>
              <span className="text-[12px] text-muted-foreground">
                
                {source ? `${source.pageCount} pages` : 'PDF'}
              </span>
            </div>
            <div className="mt-3">{renderSourcePicker()}</div>

            {source && mode === 'split' ? (
              <div className="mt-5 border-t border-border pt-4">
                
                <p className="text-xs font-medium text-muted-foreground">{tr("분할 방식")}</p>
                <Segmented<'each' | 'range'>
                  size="sm"
                  className="mt-1.5"
                  ariaLabel={tr("분할 방식")}
                  value={splitMethod}
                  onChange={(value) => {
                    setSplitMethod(value)
                    setResult(null)
                  }}
                  options={[
                    { value: 'each', label: tr("한 페이지씩") },
                    { value: 'range', label: tr("범위 지정") },
                  ]}
                />
                {splitMethod === 'range' ? (
                  <div className="mt-4 max-w-sm">
                    
                    <label htmlFor="split-ranges" className="block text-xs font-medium text-muted-foreground">
                      {tr("범위 (쉼표로 구분)")}</label>
                    <input
                      id="split-ranges"
                      value={splitRanges}
                      onChange={(event) => setSplitRanges(event.target.value)}
                      placeholder={tr("예: 1-3, 4-8")}
                      className="field mt-1.5 font-mono text-[14px]"
                    />
                    <p className="mt-1.5 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                      {tr("입력한 각 범위가 별도의 PDF가 됩니다. 예를 들어 1-3, 4-8은 2개의 PDF가 만들어집니다.")}</p>
                  </div>
                ) : (
                  <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{tr("{0}개의 PDF 파일로 나눈 뒤 ZIP으로 묶어 내려받습니다.", [source.pageCount])}</p>
                )}
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  
                  <Button type="button" onClick={() => void runSplit()} disabled={busy}>
                    
                    {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
                    {splitMethod === 'each' ? tr("{0}개 PDF로 분할", [source.pageCount]) : tr("범위대로 분할")}
                  </Button>
                  {progress ? <span className="text-xs text-muted-foreground">{progress}</span> : null}
                </div>
              </div>
            ) : null}

            {source && mode === 'extract' ? (
              <div className="mt-5 border-t border-border pt-4">
                
                <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                  
                  <div className="flex-1">
                    
                    <label htmlFor="extract-range" className="block text-xs font-medium text-muted-foreground">
                      {tr("범위로 선택 (쉼표로 구분)")}</label>
                    <input
                      id="extract-range"
                      value={extractRange}
                      onChange={(event) => setExtractRange(event.target.value)}
                      placeholder={tr("예: 1-3, 5")}
                      className="field mt-1.5 max-w-xs font-mono text-[14px]"
                    />
                  </div>
                  <Button type="button" variant="outline" size="sm" className="h-9 w-fit" onClick={applyExtractRange}>
                    {tr("범위 적용")}</Button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(new Set())
                      setExtractRange('')
                      setResult(null)
                    }}
                    className="h-9 w-fit rounded-[3px] px-2 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                  >
                    {tr("선택 해제")}</button>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {tr("아래 썸네일을 눌러 페이지를 고르세요.")}{' '}<span className="font-medium text-foreground">{tr("{0}페이지 선택됨", [selected.size])}</span>
                </p>
                <div className="scroll-slim mt-3 max-h-[520px] overflow-y-auto pr-1">
                  
                  <PageGrid source={source} selected={selected} onToggle={togglePage} />
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  
                  <Button type="button" onClick={() => void runExtract()} disabled={busy || selected.size === 0}>
                    
                    {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}{tr("선택 페이지로 새 PDF")}</Button>
                  {progress ? <span className="text-xs text-muted-foreground">{progress}</span> : null}
                </div>
              </div>
            ) : null}

            {source && mode === 'rotate' ? (
              <div className="mt-5 border-t border-border pt-4">
                
                <div className="flex flex-wrap items-center justify-between gap-3">
                  
                  <p className="text-xs text-muted-foreground">
                    {tr("페이지별 회전 버튼을 누르면 시계 방향으로 90°씩 회전합니다.")}<span className="ml-1 font-medium text-foreground">{tr("{0}페이지 변경됨", [Object.values(rotations).filter((value) => value % 360 !== 0).length])}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    
                    <Button type="button" variant="outline" size="sm" onClick={rotateAll} disabled={busy}>
                      
                      <RotateCw aria-hidden="true" className="size-3.5" />{tr("모두 90° 회전")}</Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setRotations({})
                        setResult(null)
                      }}
                      disabled={busy || Object.keys(rotations).length === 0}
                    >
                      {tr("초기화")}</Button>
                  </div>
                </div>
                <div className="scroll-slim mt-3 max-h-[520px] overflow-y-auto pr-1">
                  
                  <PageGrid source={source} rotations={rotations} onRotate={rotateOne} />
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  
                  <Button type="button" onClick={() => void runRotate()} disabled={busy}>
                    
                    {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}{tr("회전 적용 후 저장")}</Button>
                  {progress ? <span className="text-xs text-muted-foreground">{progress}</span> : null}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {result ? (
        <ResultCard
          result={result}
          note={tr("결과 파일은 자동 다운로드 설정에 따라 이미 내려받아졌을 수 있습니다.")}
        />
      ) : null}
    </div>
  )
}
