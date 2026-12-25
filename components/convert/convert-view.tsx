'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { zipSync } from 'fflate'
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileImage,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  Trash2,
} from 'lucide-react'
import { BlobImage } from '@/components/doitgo/blob-image'
import { FileDrop } from '@/components/doitgo/file-drop'
import { PageHeader } from '@/components/doitgo/page-header'
import { Segmented } from '@/components/doitgo/segmented'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import {
  hasExceededLimit,
  MAX_FILE_SIZE,
  MAX_IMAGE_COUNT,
} from '@/lib/constants'
import { revalidateActivity, useStoredDocument } from '@/lib/data'
import { addActivity, getSetting } from '@/lib/db'
import {
  downloadBlob,
  pdfBlobFromBytes,
  saveOutputDocument,
} from '@/lib/documents'
import { baseName, formatBytes, sanitizeFilename } from '@/lib/format'
import { normalizeImageForPdf } from '@/lib/images'
import { extractHwpxText } from '@/lib/inspect/hwpx'
import {
  describePdfError,
  extractPdfText,
  getPdfPageInfo,
  renderPdfPagesToPng,
} from '@/lib/pdf/pdfjs'
import { imagesToPdfBytes, parsePageList, type ImageInput } from '@/lib/pdf/ops'
import { tr } from '@/lib/i18n'
import { getPaper, PAPER } from '@/lib/paper'

type ConvertMode = 'images-to-pdf' | 'pdf-to-images' | 'pdf-to-text' | 'hwpx-to-text'

type ResultState = {
  blob: Blob
  name: string
  summary: string
  savedDocId?: string
}

const MODES: { value: ConvertMode; label: string; icon: React.ReactNode }[] = [
  {
    value: 'images-to-pdf',
    label: tr("이미지 → PDF"),
    icon: <ImageIcon aria-hidden="true" className="size-3.5" />,
  },
  {
    value: 'pdf-to-images',
    label: tr("PDF → 이미지"),
    icon: <FileImage aria-hidden="true" className="size-3.5" />,
  },
  {
    value: 'pdf-to-text',
    label: tr("PDF → 텍스트"),
    icon: <FileText aria-hidden="true" className="size-3.5" />,
  },
  {
    value: 'hwpx-to-text',
    label: tr("HWPX → 텍스트"),
    icon: <FileText aria-hidden="true" className="size-3.5" />,
  },
]

const UNSUPPORTED = [
  { from: 'HWP 5.0', to: 'PDF', note: tr("바이너리 HWP 변환 엔진이 필요합니다. 현재는 구조 검사만 지원합니다.") },
  { from: 'DOCX · XLSX · PPTX', to: 'PDF', note: tr("서식과 레이아웃을 보존하는 변환은 지원하지 않습니다.") },
  { from: 'PDF', to: 'DOCX · HWPX', note: tr("편집 가능한 문서로 되돌리는 변환은 지원하지 않습니다.") },
  { from: tr("스캔 PDF"), to: tr("텍스트 (OCR)"), note: tr("이미지 속 글자를 인식하는 OCR은 지원하지 않습니다.") },
]

function toBlob(bytes: Uint8Array, type: string): Blob {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return new Blob([buffer], { type })
}

export function ConvertView() {
  const searchParams = useSearchParams()
  const docId = searchParams.get('doc')
  const { toast } = useToast()
  const { data: doc } = useStoredDocument(docId)

  const [mode, setMode] = useState<ConvertMode>(docId ? 'pdf-to-images' : 'images-to-pdf')
  const [images, setImages] = useState<{ id: string; file: File }[]>([])
  const [pageSize, setPageSize] = useState<'a4' | 'a4-landscape' | 'fit'>('a4')
  const [margin, setMargin] = useState<'none' | 'normal' | 'wide'>('none')
  const [sourceDoc, setSourceDoc] = useState<{ name: string; bytes: Uint8Array } | null>(null)
  const [pdfFile, setPdfFile] = useState<File | null>(null)
  const [pageRange, setPageRange] = useState('')
  const [dpi, setDpi] = useState<'100' | '150' | '200'>('150')
  const [hwpxFile, setHwpxFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [result, setResult] = useState<ResultState | null>(null)
  const [textPreview, setTextPreview] = useState<{ text: string; summary: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!doc) return
    if (doc.blob.type && !doc.blob.type.includes('pdf') && !doc.name.toLowerCase().endsWith('.pdf')) {
      return
    }
    setPdfFile(null)
    doc.blob
      .arrayBuffer()
      .then((buffer) => {
        if (!cancelled) setSourceDoc({ name: doc.name, bytes: new Uint8Array(buffer) })
      })
      .catch(() => {
        if (!cancelled) setSourceDoc(null)
      })
    return () => {
      cancelled = true
    }
  }, [doc])

  const pdfSourceLabel = sourceDoc?.name ?? pdfFile?.name ?? null

  const resetTransient = () => {
    setResult(null)
    setTextPreview(null)
    setProgress(null)
  }

  const resolvePdf = async (): Promise<{ name: string; bytes: Uint8Array }> => {
    if (sourceDoc) return sourceDoc
    if (pdfFile) {
      const buffer = await pdfFile.arrayBuffer()
      return { name: pdfFile.name, bytes: new Uint8Array(buffer) }
    }
    throw new Error(tr("PDF 파일을 먼저 선택하세요."))
  }

  const finishDownloadable = async (blob: Blob, name: string, summary: string) => {
    setResult({ blob, name, summary })
    const autoDownload = await getSetting('autoDownload', true)
    if (autoDownload) downloadBlob(blob, name)
    toast({ title: tr("변환을 완료했습니다"), description: summary, tone: 'success' })
  }

  const handleAddImages = (files: File[]) => {
    const accepted = files.filter((file) => file.type.startsWith('image/'))
    if (accepted.length === 0) {
      toast({ title: tr("이미지 파일만 선택할 수 있습니다"), tone: 'error' })
      return
    }
    const oversized = accepted.find((file) => file.size > MAX_FILE_SIZE)
    if (oversized) {
      toast({ title: tr("{0} 파일이 너무 큽니다", [oversized.name]), description: tr("이미지는 50MB 이하만 사용할 수 있습니다."), tone: 'error' })
      return
    }
    setImages((previous) => {
      const next = [...previous, ...accepted.map((file) => ({ id: `${Date.now()}-${Math.random()}`, file }))]
      if (next.length > MAX_IMAGE_COUNT) {
        toast({ title: tr("이미지는 최대 {0}장까지 한 번에 변환할 수 있습니다", [MAX_IMAGE_COUNT]), tone: 'error' })
        return next.slice(0, MAX_IMAGE_COUNT)
      }
      return next
    })
    resetTransient()
  }

  const moveImage = (index: number, direction: -1 | 1) => {
    setImages((previous) => {
      const target = index + direction
      if (target < 0 || target >= previous.length) return previous
      const next = [...previous]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const runImagesToPdf = async () => {
    setBusy(true)
    resetTransient()
    try {
      if (images.length === 0) throw new Error(tr("변환할 이미지를 선택하세요."))
      const prepared: ImageInput[] = []
      for (let index = 0; index < images.length; index += 1) {
        setProgress(tr("이미지 준비 중 {0} / {1}", [index + 1, images.length]))
        const normalized = await normalizeImageForPdf(
          images[index].file,
          // 용지에 맞춰 넣는 이미지는 A4 기준 약 220DPI면 인쇄에도 충분합니다.
          pageSize === 'fit' ? undefined : 2600,
        )
        prepared.push({
          bytes: normalized.bytes,
          type: normalized.type,
          width: normalized.width,
          height: normalized.height,
        })
      }
      setProgress(tr("PDF 생성 중"))
      const marginValue = margin === 'none' ? 0 : margin === 'normal' ? 24 : 48
      const { bytes, pageCount } = await imagesToPdfBytes(prepared, {
        pageSize,
        margin: marginValue,
        title: tr("{0} 문서", [baseName(images[0].file.name)]),
      })
      const blob = await pdfBlobFromBytes(bytes)
      const documentName =
        images.length > 1
          ? sanitizeFilename(tr("{0} 외 {1}장.pdf", [baseName(images[0].file.name), images.length - 1]))
          : sanitizeFilename(`${baseName(images[0].file.name)}.pdf`)
      const saved = await saveOutputDocument({
        name: documentName,
        blob,
        kind: 'converted',
        pageCount,
        activity: {
          type: 'convert',
          title: documentName,
          detail: tr("이미지 {0}장 → PDF {1}페이지", [images.length, pageCount]),
        },
      })
      setResult({
        blob,
        name: saved.name,
        summary: tr("이미지 {0}장을 PDF {1}페이지로 변환하고 내 문서에 저장했습니다.", [images.length, pageCount]),
        savedDocId: saved.id,
      })
      toast({ title: tr("PDF를 만들었습니다"), description: tr("내 문서에 저장했습니다."), tone: 'success' })
    } catch (error) {
      console.error('[DOITGO] images to pdf failed', error)
      toast({
        title: tr("변환하지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const runPdfToImages = async () => {
    setBusy(true)
    resetTransient()
    try {
      const source = await resolvePdf()
      const info = await getPdfPageInfo(source.bytes)
      let pageNumbers: number[] | undefined
      if (pageRange.trim()) {
        const indices = parsePageList(pageRange, info.pageCount)
        if (indices.length === 0) throw new Error(tr("페이지 범위를 확인해 주세요."))
        pageNumbers = indices.map((index) => index + 1)
      }
      const rendered = await renderPdfPagesToPng(source.bytes, {
        pages: pageNumbers,
        dpi: Number(dpi),
        onProgress: (done, total) => setProgress(tr("페이지를 이미지로 바꾸는 중 {0} / {1}", [done, total])),
      })
      if (rendered.length === 0) throw new Error(tr("변환할 페이지가 없습니다."))
      const base = baseName(source.name)
      const entries: Record<string, Uint8Array> = {}
      for (const item of rendered) {
        const number = String(item.pageNumber).padStart(Math.max(2, String(info.pageCount).length), '0')
        entries[`${base}-${number}.png`] = new Uint8Array(await item.blob.arrayBuffer())
      }
      const zipped = zipSync(entries, { level: 0 })
      const name = tr("{0}-이미지.zip", [sanitizeFilename(base)])
      await addActivity({
        type: 'convert',
        title: source.name,
        detail: tr("PDF {0}페이지 → PNG ZIP ({1} DPI)", [rendered.length, dpi]),
      })
      await revalidateActivity()
      await finishDownloadable(
        toBlob(zipped, 'application/zip'),
        name,
        tr("{0}페이지를 PNG로 변환해 ZIP으로 묶었습니다. ({1} DPI)", [rendered.length, dpi]),
      )
    } catch (error) {
      console.error('[DOITGO] pdf to images failed', error)
      toast({
        title: tr("변환하지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const runPdfToText = async () => {
    setBusy(true)
    resetTransient()
    try {
      const source = await resolvePdf()
      setProgress(tr("텍스트를 추출하는 중"))
      const extracted = await extractPdfText(source.bytes)
      const text = extracted.text.replace(/\n{3,}/g, '\n\n').trim()
      if (!text) {
        throw new Error(
          tr("텍스트를 찾지 못했습니다. 스캔 이미지로 된 PDF는 OCR이 필요하며, DOITGO는 OCR을 지원하지 않습니다."),
        )
      }
      const content = `${text}\n`
      const summary = tr("{0}페이지 · {1}자", [extracted.pageCount, content.replace(/\s/g, '').length.toLocaleString('ko-KR')])
      setTextPreview({ text: content.slice(0, 3000), summary })
      await addActivity({
        type: 'convert',
        title: source.name,
        detail: tr("PDF {0}페이지 → 텍스트", [extracted.pageCount]),
      })
      await revalidateActivity()
      const name = `${sanitizeFilename(baseName(source.name))}.txt`
      await finishDownloadable(
        new Blob([content], { type: 'text/plain;charset=utf-8' }),
        name,
        tr("PDF {0}페이지에서 텍스트를 추출했습니다. ({1})", [extracted.pageCount, summary]),
      )
    } catch (error) {
      console.error('[DOITGO] pdf to text failed', error)
      toast({
        title: tr("변환하지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const runHwpxToText = async () => {
    setBusy(true)
    resetTransient()
    try {
      if (!hwpxFile) throw new Error(tr("HWPX 파일을 먼저 선택하세요."))
      setProgress(tr("HWPX 본문을 읽는 중"))
      const bytes = new Uint8Array(await hwpxFile.arrayBuffer())
      const { text, paragraphCount } = extractHwpxText(bytes)
      if (!text.trim()) {
        throw new Error(tr("본문 텍스트를 찾지 못했습니다. 빈 문서이거나 지원하지 않는 구조일 수 있습니다."))
      }
      const content = `${text}\n`
      const summary = tr("문단 {0}개 · {1}자", [paragraphCount, content.replace(/\s/g, '').length.toLocaleString('ko-KR')])
      setTextPreview({ text: content.slice(0, 3000), summary })
      await addActivity({
        type: 'convert',
        title: hwpxFile.name,
        detail: tr("HWPX 문단 {0}개 → 텍스트", [paragraphCount]),
      })
      await revalidateActivity()
      const name = `${sanitizeFilename(baseName(hwpxFile.name))}.txt`
      await finishDownloadable(
        new Blob([content], { type: 'text/plain;charset=utf-8' }),
        name,
        tr("HWPX에서 텍스트를 추출했습니다. ({0}) — 서식과 표 배치는 보존되지 않습니다.", [summary]),
      )
    } catch (error) {
      console.error('[DOITGO] hwpx to text failed', error)
      toast({
        title: tr("변환하지 못했습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  return (
    <div>
      
      <PageHeader
        eyebrow="Convert"
        title={tr("파일 변환")}
        description={tr("이미지와 PDF, HWPX 텍스트를 서로 변환합니다. 모든 변환은 브라우저 안에서 실행되며 파일은 업로드되지 않습니다.")}
      />

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        
        <section aria-label={tr("변환 도구")} className="min-w-0 lg:col-span-8">
          
          <Segmented<ConvertMode>
            ariaLabel={tr("변환 방식")}
            value={mode}
            onChange={(next) => {
              setMode(next)
              resetTransient()
            }}
            options={MODES}
          />

          <div className="mt-5 rounded-[4px] border border-border">
            
            {mode === 'images-to-pdf' ? (
              <div className="p-4 sm:p-5">
                
                <div className="flex items-baseline justify-between gap-3">
                  
                  <h2 className="text-[15px] font-semibold">{tr("이미지를 PDF로")}</h2>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    
                    PNG · JPG · WEBP
                  </span>
                </div>
                <div className="mt-3">
                  
                  <FileDrop
                    compact
                    multiple
                    accept="image/png,image/jpeg,image/webp"
                    disabled={busy}
                    onFiles={handleAddImages}
                    title={tr("이미지를 선택하거나 끌어다 놓으세요")}
                    hint={tr("여러 장을 고르면 선택한 순서대로 페이지가 됩니다 · 최대 {0}장", [MAX_IMAGE_COUNT])}
                  />
                </div>

                {images.length > 0 ? (
                  <ul className="scroll-slim mt-4 max-h-64 divide-y divide-border overflow-y-auto rounded-[3px] border border-border">
                    
                    {images.map((item, index) => (
                      <li key={item.id} className="flex items-center gap-3 bg-background px-3 py-2.5">
                        
                        <span className="font-mono text-[10px] text-muted-foreground">
                          
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[2px] border border-border bg-muted/40">
                          
                          <BlobImage
                            blob={item.file}
                            alt=""
                            className="max-h-full max-w-full object-contain"
                          />
                        </span>
                        <span className="min-w-0 flex-1">
                          
                          <span className="block truncate text-[13px] font-medium">{item.file.name}</span>
                          <span className="block font-mono text-[10px] text-muted-foreground">
                            
                            {formatBytes(item.file.size)}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          
                          <button
                            type="button"
                            aria-label={tr("{0} 위로 이동", [item.file.name])}
                            disabled={index === 0}
                            onClick={() => moveImage(index, -1)}
                            className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                          >
                            
                            <ArrowUp aria-hidden="true" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={tr("{0} 아래로 이동", [item.file.name])}
                            disabled={index === images.length - 1}
                            onClick={() => moveImage(index, 1)}
                            className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
                          >
                            
                            <ArrowDown aria-hidden="true" className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={tr("{0} 목록에서 빼기", [item.file.name])}
                            onClick={() => setImages((previous) => previous.filter((entry) => entry.id !== item.id))}
                            className="inline-flex size-7 items-center justify-center rounded-[2px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                          >
                            
                            <Trash2 aria-hidden="true" className="size-3.5" />
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-5 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                  
                  <div>
                    
                    <p className="text-xs font-medium text-muted-foreground">{tr("용지 크기")}</p>
                    <Segmented<'a4' | 'a4-landscape' | 'fit'>
                      size="sm"
                      className="mt-1.5"
                      ariaLabel={tr("용지 크기")}
                      value={pageSize}
                      onChange={setPageSize}
                      options={[
                        { value: 'a4', label: tr('{0} 세로', [PAPER[getPaper()].name]) },
                        { value: 'a4-landscape', label: tr('{0} 가로', [PAPER[getPaper()].name]) },
                        { value: 'fit', label: tr("이미지 크기") },
                      ]}
                    />
                  </div>
                  <div>
                    
                    <p className="text-xs font-medium text-muted-foreground">{tr("여백")}</p>
                    <Segmented<'none' | 'normal' | 'wide'>
                      size="sm"
                      className="mt-1.5"
                      ariaLabel={tr("여백")}
                      value={margin}
                      onChange={setMargin}
                      options={[
                        { value: 'none', label: tr("없음") },
                        { value: 'normal', label: tr("보통") },
                        { value: 'wide', label: tr("넓게") },
                      ]}
                    />
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  
                  <Button
                    type="button"
                    onClick={() => void runImagesToPdf()}
                    disabled={busy || images.length === 0}
                  >
                    
                    {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}{tr("PDF 만들기")}</Button>
                  {progress ? <span className="text-xs text-muted-foreground">{progress}</span> : null}
                </div>
              </div>
            ) : null}

            {mode === 'pdf-to-images' || mode === 'pdf-to-text' ? (
              <div className="p-4 sm:p-5">
                
                <div className="flex items-baseline justify-between gap-3">
                  
                  <h2 className="text-[15px] font-semibold">
                    
                    {mode === 'pdf-to-images' ? tr("PDF를 이미지로") : tr("PDF에서 텍스트 추출")}
                  </h2>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    
                    {mode === 'pdf-to-images' ? 'PNG ZIP' : 'UTF-8 TXT'}
                  </span>
                </div>

                <div className="mt-3">
                  
                  {pdfSourceLabel ? (
                    <div className="flex items-center gap-3 rounded-[3px] border border-border bg-muted/30 px-3 py-3">
                      
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-[2px] border border-border bg-background">
                        
                        <FileText aria-hidden="true" className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        
                        <span className="block truncate text-[13px] font-medium">{pdfSourceLabel}</span>
                        <span className="block font-mono text-[10px] text-muted-foreground">
                          
                          {sourceDoc ? tr("내 문서에서 불러옴") : tr("기기에서 선택한 파일")}
                        </span>
                      </span>
                      {!busy ? (
                        <button
                          type="button"
                          onClick={() => {
                            setSourceDoc(null)
                            setPdfFile(null)
                            resetTransient()
                          }}
                          className="shrink-0 rounded-[2px] text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
                        >
                          {tr("다른 파일")}</button>
                      ) : null}
                    </div>
                  ) : docId && !doc ? (
                    <div className="flex h-28 items-center justify-center rounded-[3px] border border-dashed border-border text-xs text-muted-foreground">
                      {tr("문서를 불러오는 중…")}</div>
                  ) : (
                    <FileDrop
                      compact
                      accept="application/pdf,.pdf"
                      disabled={busy}
                      onFiles={(files) => {
                        const file = files[0]
                        if (!file) return
                        if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
                          toast({ title: tr("PDF 파일만 선택할 수 있습니다"), tone: 'error' })
                          return
                        }
                        if (hasExceededLimit(file)) {
                          toast({ title: tr("파일이 너무 큽니다"), description: tr("50MB 이하의 PDF를 선택해 주세요."), tone: 'error' })
                          return
                        }
                        setSourceDoc(null)
                        setPdfFile(file)
                        resetTransient()
                      }}
                      title={tr("PDF 파일을 선택하세요")}
                      hint={tr("PDF · 최대 50MB")}
                    />
                  )}
                </div>

                {mode === 'pdf-to-images' ? (
                  <div className="mt-5 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
                    
                    <div>
                      
                      <label htmlFor="page-range" className="block text-xs font-medium text-muted-foreground">
                        {tr("페이지 범위 (비우면 전체)")}</label>
                      <input
                        id="page-range"
                        value={pageRange}
                        onChange={(event) => setPageRange(event.target.value)}
                        placeholder={tr("예: 1-3, 5")}
                        inputMode="numeric"
                        className="field mt-1.5 font-mono text-[13px]"
                      />
                    </div>
                    <div>
                      
                      <p className="text-xs font-medium text-muted-foreground">{tr("해상도")}</p>
                      <Segmented<'100' | '150' | '200'>
                        size="sm"
                        className="mt-1.5"
                        ariaLabel={tr("이미지 해상도")}
                        value={dpi}
                        onChange={setDpi}
                        options={[
                          { value: '100', label: '100 DPI' },
                          { value: '150', label: '150 DPI' },
                          { value: '200', label: '200 DPI' },
                        ]}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="mt-5 border-t border-border pt-4 text-[12px] leading-relaxed text-muted-foreground">
                    {tr("PDF에 있는 글자를 순서대로 추출합니다. 스캔 이미지 PDF는 글자가 없어 추출되지 않으며, OCR은 지원하지 않습니다.")}</p>
                )}

                <div className="mt-5 flex flex-wrap items-center gap-3">
                  
                  <Button
                    type="button"
                    onClick={() => void (mode === 'pdf-to-images' ? runPdfToImages() : runPdfToText())}
                    disabled={busy || !pdfSourceLabel}
                  >
                    
                    {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Download aria-hidden="true" className="size-4" />}
                    {mode === 'pdf-to-images' ? tr("PNG로 변환") : tr("텍스트 추출")}
                  </Button>
                  {progress ? <span className="text-xs text-muted-foreground">{progress}</span> : null}
                </div>
              </div>
            ) : null}

            {mode === 'hwpx-to-text' ? (
              <div className="p-4 sm:p-5">
                
                <div className="flex items-baseline justify-between gap-3">
                  
                  <h2 className="text-[15px] font-semibold">{tr("HWPX에서 텍스트 추출")}</h2>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    
                    UTF-8 TXT
                  </span>
                </div>
                <div className="mt-3">
                  
                  <FileDrop
                    compact
                    accept=".hwpx"
                    disabled={busy}
                    onFiles={(files) => {
                      const file = files[0]
                      if (!file) return
                      if (!/\.hwpx$/i.test(file.name)) {
                        toast({ title: tr("HWPX 파일만 선택할 수 있습니다"), tone: 'error' })
                        return
                      }
                      if (hasExceededLimit(file)) {
                        toast({ title: tr("파일이 너무 큽니다"), description: tr("50MB 이하의 파일을 선택해 주세요."), tone: 'error' })
                        return
                      }
                      setHwpxFile(file)
                      resetTransient()
                    }}
                    title={hwpxFile ? hwpxFile.name : tr("HWPX 파일을 선택하세요")}
                    hint={tr("문단 텍스트만 추출하며 서식과 표 배치는 보존되지 않습니다")}
                  />
                </div>
                <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
                  {tr("한글 2014 이상에서 저장한 HWPX(ZIP 기반) 문서를 지원합니다. HWP 5.0 바이너리 문서는 텍스트 추출을 지원하지 않으며, HWP 호환성 검사에서 구조만 확인할 수 있습니다.")}</p>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  
                  <Button
                    type="button"
                    onClick={() => void runHwpxToText()}
                    disabled={busy || !hwpxFile}
                  >
                    
                    {busy ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Download aria-hidden="true" className="size-4" />}{tr("텍스트 추출")}</Button>
                  {progress ? <span className="text-xs text-muted-foreground">{progress}</span> : null}
                </div>
              </div>
            ) : null}
          </div>

          {textPreview ? (
            <div className="mt-5">
              
              <div className="flex items-center justify-between gap-3">
                
                <p className="eyebrow">{tr("추출 미리보기")}</p>
                <span className="font-mono text-[10px] text-muted-foreground">{textPreview.summary}</span>
              </div>
              <pre className="scroll-slim mt-2 max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-[3px] border border-border bg-muted/30 p-3 font-sans text-[12px] leading-relaxed text-foreground">
                
                {textPreview.text}
                {textPreview.text.length >= 3000 ? '\n…' : ''}
              </pre>
            </div>
          ) : null}

          {result ? (
            <div className="mt-5 rounded-[4px] border border-foreground bg-muted/40 p-4 sm:p-5">
              
              <p className="eyebrow">{tr("변환 완료")}</p>
              <p className="mt-2 break-all text-[15px] font-semibold">{result.name}</p>
              <p className="mt-1 text-pretty text-[13px] leading-relaxed text-muted-foreground">
                
                {result.summary}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                
                <Button type="button" size="sm" onClick={() => downloadBlob(result.blob, result.name)}>
                  
                  <Download aria-hidden="true" className="size-3.5" />{tr("내려받기")}</Button>
                {result.savedDocId ? (
                  <Link
                    href="/app/documents"
                    className="inline-flex h-7 items-center rounded-[3px] border border-border bg-background px-2.5 text-[0.8rem] font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  >
                    {tr("내 문서에서 보기")}</Link>
                ) : null}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
                
                {result.savedDocId
                  ? tr("결과는 내 문서에 저장되었습니다.")
                  : tr("결과는 내 문서에 저장되지 않고 바로 내려받기만 가능합니다.")}
                <Link href="/app/settings" className="ml-1 underline underline-offset-2 hover:text-foreground">
                  {tr("자동 다운로드 설정")}</Link>{tr("에 따라 파일이 이미 내려받아졌을 수 있습니다.")}</p>
            </div>
          ) : null}
        </section>

        <aside aria-label={tr("지원 현황")} className="lg:col-span-4">
          
          <div className="border-b border-border pb-3">
            
            <p className="eyebrow">{tr("지원 현황")}</p>
            <h2 className="mt-2 text-[15px] font-semibold">{tr("지원하지 않는 변환")}</h2>
          </div>
          <ul className="divide-y divide-border">
            
            {UNSUPPORTED.map((item) => (
              <li key={`${item.from}-${item.to}`} className="py-4">
                
                <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium">
                  
                  <span>{item.from}</span>
                  <span aria-hidden="true" className="text-muted-foreground">→</span>
                  <span>{item.to}</span>
                  <span className="ml-1 rounded-[2px] border border-dashed border-muted-foreground px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                    {tr("미지원")}</span>
                </div>
                <p className="mt-1.5 text-pretty text-[12px] leading-relaxed text-muted-foreground">
                  
                  {item.note}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-4 rounded-[3px] bg-muted/60 p-3 text-[12px] leading-relaxed text-muted-foreground">
            {tr("지원하지 않는 변환은 실행 버튼을 제공하지 않습니다. HWPX 문서는")}{' '}
            <Link href="/app/hwp" className="text-foreground underline underline-offset-2">
              {tr("HWP 호환성 검사")}</Link>{tr("에서 더 자세히 확인할 수 있습니다.")}</p>
        </aside>
      </div>
    </div>
  )
}
