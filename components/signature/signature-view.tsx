'use client'

import { useRouter } from 'next/navigation'
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useRef,
  useState,
} from 'react'
import { ArrowRight, Check, Download, ImageUp, LoaderCircle, PenLine, Trash2, Undo2 } from 'lucide-react'
import { BlobImage } from '@/components/doitgo/blob-image'
import { EmptyState } from '@/components/doitgo/empty-state'
import { FileDrop } from '@/components/doitgo/file-drop'
import { Modal } from '@/components/doitgo/modal'
import { PageHeader } from '@/components/doitgo/page-header'
import { Segmented } from '@/components/doitgo/segmented'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { MAX_FILE_SIZE } from '@/lib/constants'
import {
  revalidateActivity,
  revalidateSignatures,
  useDocuments,
  useSignatures,
} from '@/lib/data'
import { addActivity, deleteSignature, putSignature } from '@/lib/db'
import { downloadBlob, pdfBlobFromBytes, saveOutputDocument } from '@/lib/documents'
import { baseName, formatRelative, sanitizeFilename, uid } from '@/lib/format'
import { usePdfIntake } from '@/components/pdf/use-pdf-intake'
import { describePdfError } from '@/lib/pdf/pdfjs'
import {
  exportStrokesToPng,
  processSignatureImage,
  type SignatureStroke,
} from '@/lib/signature'
import type { StoredSignature } from '@/lib/types'
import { tr } from '@/lib/i18n'

const PEN_WIDTHS = { thin: 0.012, medium: 0.018, bold: 0.026 } as const
type PenSize = keyof typeof PEN_WIDTHS

type DrawPadHandle = {
  getStrokes: () => SignatureStroke[]
  undo: () => void
  clear: () => void
}

const DrawPad = forwardRef<
  DrawPadHandle,
  { penSize: PenSize; onCountChange: (count: number) => void }
>(function DrawPad({ penSize, onCountChange }, ref) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef<{ pointerId: number; stroke: SignatureStroke } | null>(null)
  const strokesRef = useRef<SignatureStroke[]>([])

  const redraw = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return
    context.clearRect(0, 0, canvas.width, canvas.height)
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.strokeStyle = '#111111'
    context.fillStyle = '#111111'
    for (const stroke of strokesRef.current) {
      context.lineWidth = Math.max(1, stroke.width * canvas.height)
      const [first, ...rest] = stroke.points
      if (!first) continue
      if (rest.length === 0) {
        context.beginPath()
        context.arc(
          first.x * canvas.width,
          first.y * canvas.height,
          context.lineWidth / 2,
          0,
          Math.PI * 2,
        )
        context.fill()
        continue
      }
      context.beginPath()
      context.moveTo(first.x * canvas.width, first.y * canvas.height)
      for (const point of rest) {
        context.lineTo(point.x * canvas.width, point.y * canvas.height)
      }
      context.stroke()
    }
  }, [])

  useEffect(() => {
    const wrap = wrapRef.current
    const canvas = canvasRef.current
    if (!wrap || !canvas) return
    const resize = () => {
      const width = wrap.clientWidth
      if (width <= 0) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round((width / 3) * dpr))
      redraw()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(wrap)
    return () => observer.disconnect()
  }, [redraw])

  useImperativeHandle(
    ref,
    () => ({
      getStrokes: () => strokesRef.current,
      undo: () => {
        strokesRef.current = strokesRef.current.slice(0, -1)
        onCountChange(strokesRef.current.length)
        redraw()
      },
      clear: () => {
        strokesRef.current = []
        onCountChange(0)
        redraw()
      },
    }),
    [onCountChange, redraw],
  )

  const pointFromEvent = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    }
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Pointer capture can be unavailable for synthetic or interrupted pointers.
    }
    const stroke: SignatureStroke = {
      points: [pointFromEvent(event)],
      width: PEN_WIDTHS[penSize],
    }
    drawingRef.current = { pointerId: event.pointerId, stroke }
    strokesRef.current = [...strokesRef.current, stroke]
    onCountChange(strokesRef.current.length)
    redraw()
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const drawing = drawingRef.current
    if (!drawing || drawing.pointerId !== event.pointerId) return
    event.preventDefault()
    drawing.stroke.points.push(pointFromEvent(event))
    redraw()
  }

  const endStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (drawingRef.current?.pointerId !== event.pointerId) return
    drawingRef.current = null
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
    } catch {
      // Ignore when the pointer was already released.
    }
  }

  return (
    <div
      ref={wrapRef}
      className="relative overflow-hidden rounded-[3px] border border-input bg-background"
    >
      
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={tr("서명 입력 패드. 마우스나 손가락으로 서명을 그립니다.")}
        className="block w-full cursor-crosshair touch-none"
        style={{ aspectRatio: '3 / 1' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-[18%] left-1/2 h-px w-[68%] -translate-x-1/2 bg-border"
      />
    </div>
  )
})

export function SignatureView() {
  const router = useRouter()
  const { toast } = useToast()
  const { element: passwordPrompt, prepare } = usePdfIntake()
  const { data: signatures = [], isLoading: signaturesLoading } = useSignatures()
  const { data: documents = [] } = useDocuments()
  const nameId = useId()

  const [mode, setMode] = useState<'draw' | 'upload'>('draw')
  const [penSize, setPenSize] = useState<PenSize>('medium')
  const [strokeCount, setStrokeCount] = useState(0)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [removeWhite, setRemoveWhite] = useState(true)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploaded, setUploaded] = useState<{
    blob: Blob
    width: number
    height: number
    fileName: string
  } | null>(null)
  const [pickFor, setPickFor] = useState<StoredSignature | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<StoredSignature | null>(null)
  const [openingFile, setOpeningFile] = useState(false)

  const padRef = useRef<DrawPadHandle>(null)
  const pdfDocuments = (documents ?? []).filter(
    (item) => item.mime === 'application/pdf' || item.name.toLowerCase().endsWith('.pdf'),
  )

  const processUpload = async (file: File, makeTransparent: boolean) => {
    const processed = await processSignatureImage(file, makeTransparent)
    setUploadFile(file)
    setUploaded({ ...processed, fileName: file.name })
    if (!name.trim()) setName(baseName(file.name))
  }

  const handleUploadFile = async (file: File) => {
    if (file.size > MAX_FILE_SIZE) {
      toast({ title: tr("이미지가 너무 큽니다"), description: tr("50MB 이하의 이미지를 선택해 주세요."), tone: 'error' })
      return
    }
    setBusy(true)
    try {
      await processUpload(file, removeWhite)
    } catch (error) {
      toast({
        title: tr("이미지를 사용할 수 없습니다"),
        description: error instanceof Error ? error.message : tr("다른 이미지를 선택해 주세요."),
        tone: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const toggleRemoveWhite = async (checked: boolean) => {
    setRemoveWhite(checked)
    if (!uploadFile) return
    setBusy(true)
    try {
      await processUpload(uploadFile, checked)
    } catch (error) {
      toast({
        title: tr("이미지를 다시 처리하지 못했습니다"),
        description: error instanceof Error ? error.message : tr("다른 이미지를 선택해 주세요."),
        tone: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const saveSignature = async () => {
    setBusy(true)
    try {
      let output: { blob: Blob; width: number; height: number }
      if (mode === 'draw') {
        const strokes = padRef.current?.getStrokes() ?? []
        if (strokes.length === 0) throw new Error(tr("패드에 서명을 먼저 그려 주세요."))
        output = await exportStrokesToPng(strokes)
      } else {
        if (!uploaded) throw new Error(tr("서명 이미지를 먼저 업로드해 주세요."))
        output = uploaded
      }
      const signature: StoredSignature = {
        id: uid('sig'),
        name: name.trim() || tr("서명 {0}", [signatures.length + 1]),
        blob: output.blob,
        createdAt: Date.now(),
        width: output.width,
        height: output.height,
      }
      await putSignature(signature)
      await addActivity({ type: 'sign', title: signature.name, detail: tr("서명 저장") })
      await revalidateSignatures()
      await revalidateActivity()
      toast({
        title: tr("서명을 저장했습니다"),
        description: tr("이제 PDF에 배치할 수 있습니다."),
        tone: 'success',
      })
      setName('')
      padRef.current?.clear()
      setUploaded(null)
      setUploadFile(null)
    } catch (error) {
      toast({
        title: tr("서명을 저장하지 못했습니다"),
        description: error instanceof Error ? error.message : tr("다시 시도해 주세요."),
        tone: 'error',
      })
    } finally {
      setBusy(false)
    }
  }

  const openNewPdf = async (file: File) => {
    const signature = pickFor
    if (!signature) return
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      toast({ title: tr("PDF 파일만 열 수 있습니다"), tone: 'error' })
      return
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({ title: tr("파일이 너무 큽니다"), description: tr("50MB 이하의 PDF를 선택해 주세요."), tone: 'error' })
      return
    }
    setOpeningFile(true)
    try {
      const info = await prepare(file)
      if (!info) return
      const blob = await pdfBlobFromBytes(info.bytes)
      const saved = await saveOutputDocument({
        name: file.name,
        blob,
        kind: 'pdf',
        pageCount: info.pageCount,
        download: false,
        activity: { type: 'open', title: file.name, detail: tr("서명할 PDF 열기") },
      })
      router.push(`/editor?doc=${saved.id}&tool=signature&sig=${signature.id}`)
    } catch (error) {
      console.error('[DOITGO] open pdf for signature failed', error)
      toast({
        title: tr("PDF를 열 수 없습니다"),
        description: describePdfError(error),
        tone: 'error',
      })
    } finally {
      setOpeningFile(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    await deleteSignature(deleteTarget.id)
    await revalidateSignatures()
    toast({ title: tr("서명을 삭제했습니다"), tone: 'success' })
    setDeleteTarget(null)
  }

  return (
    <div>
      {passwordPrompt}
      
      <p className="mb-4 rounded-[4px] border border-border bg-muted/40 px-3 py-2 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
        {tr("여기서 만드는 서명은")}{' '}<strong className="text-foreground">{tr("이미지 서명")}</strong>{tr("입니다. 인증서 기반 전자서명이 아니므로 신원 확인이나 위·변조 방지 효력은 없습니다.")}</p>
      <PageHeader
        eyebrow="Signature"
        title={tr("서명")}
        description={tr("직접 그린 서명이나 서명 이미지를 이 기기에 저장하고, PDF 위 원하는 위치에 배치합니다. 서명은 서버로 전송되지 않습니다.")}
      />

      <div className="mt-8 grid gap-10 lg:grid-cols-12 lg:gap-8">
        
        <section aria-label={tr("서명 만들기")} className="lg:col-span-7">
          
          <div className="rounded-[4px] border border-border">
            
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
              
              <div>
                
                <p className="eyebrow">{tr("새 서명")}</p>
                <h2 className="mt-2 text-[15px] font-semibold">{tr("서명 작성")}</h2>
              </div>
              <Segmented<'draw' | 'upload'>
                ariaLabel={tr("서명 작성 방식")}
                value={mode}
                onChange={setMode}
                options={[
                  {
                    value: 'draw',
                    label: tr("직접 그리기"),
                    icon: <PenLine aria-hidden="true" className="size-3.5" />,
                  },
                  {
                    value: 'upload',
                    label: tr("이미지 업로드"),
                    icon: <ImageUp aria-hidden="true" className="size-3.5" />,
                  },
                ]}
              />
            </div>

            <div className="p-4 sm:p-5">
              
              <div className={mode === 'draw' ? '' : 'hidden'}>
                
                <div className="relative">
                  
                  <DrawPad ref={padRef} penSize={penSize} onCountChange={setStrokeCount} />
                  {strokeCount === 0 ? (
                    <p className="pointer-events-none absolute inset-0 flex items-center justify-center pb-4 text-[14px] text-muted-foreground">
                      {tr("여기에 서명을 그려 주세요")}</p>
                  ) : null}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  
                  <div className="flex items-center gap-2">
                    
                    <span className="text-xs text-muted-foreground">{tr("선 굵기")}</span>
                    <Segmented<PenSize>
                      size="sm"
                      ariaLabel={tr("선 굵기")}
                      value={penSize}
                      onChange={setPenSize}
                      options={[
                        { value: 'thin', label: tr("가늘게") },
                        { value: 'medium', label: tr("보통") },
                        { value: 'bold', label: tr("굵게") },
                      ]}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={strokeCount === 0}
                      onClick={() => padRef.current?.undo()}
                    >
                      
                      <Undo2 aria-hidden="true" className="size-3.5" />{tr("되돌리기")}</Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={strokeCount === 0}
                      onClick={() => padRef.current?.clear()}
                    >
                      
                      <Trash2 aria-hidden="true" className="size-3.5" />{tr("지우기")}</Button>
                  </div>
                </div>
              </div>

              <div className={mode === 'upload' ? '' : 'hidden'}>
                
                {uploaded ? (
                  <div className="flex flex-col gap-4 rounded-[3px] border border-border bg-[var(--desk)] p-4 sm:flex-row sm:items-center">
                    
                    <div className="flex h-24 w-full shrink-0 items-center justify-center rounded-[2px] border border-border bg-background sm:w-44">
                      
                      <BlobImage
                        blob={uploaded.blob}
                        alt={tr("업로드한 서명 미리보기")}
                        className="max-h-16 max-w-[88%] object-contain"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      
                      <p className="truncate text-sm font-medium">{uploaded.fileName}</p>
                      <p className="mt-1 font-mono text-[12px] text-muted-foreground">{tr("{0}×{1}px · PNG로 저장됩니다", [uploaded.width, uploaded.height])}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setUploaded(null)
                          setUploadFile(null)
                        }}
                        className="mt-2 rounded-[2px] text-xs font-medium text-foreground underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                      >
                        {tr("다른 이미지 선택")}</button>
                    </div>
                  </div>
                ) : (
                  <FileDrop
                    compact
                    accept="image/png,image/jpeg,image/webp"
                    disabled={busy}
                    onFiles={(files) => {
                      const file = files[0]
                      if (file) void handleUploadFile(file)
                    }}
                    title={busy ? tr("이미지를 처리하는 중…") : tr("서명 이미지를 선택하세요")}
                    hint={tr("PNG · JPG · WEBP · 최대 50MB")}
                  />
                )}
                <label className="mt-3 flex w-fit cursor-pointer items-center gap-2 text-[14px] text-muted-foreground">
                  
                  <input
                    type="checkbox"
                    checked={removeWhite}
                    onChange={(event) => void toggleRemoveWhite(event.target.checked)}
                    className="size-4 accent-foreground"
                  />{tr("흰색 배경을 투명하게 처리")}</label>
              </div>

              <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-end">
                
                <div className="flex-1">
                  
                  <label htmlFor={nameId} className="block text-xs font-medium text-muted-foreground">
                    {tr("서명 이름")}</label>
                  <input
                    id={nameId}
                    value={name}
                    maxLength={40}
                    onChange={(event) => setName(event.target.value)}
                    placeholder={tr("예: 내 서명")}
                    className="field mt-1.5"
                  />
                </div>
                <Button
                  type="button"
                  onClick={() => void saveSignature()}
                  disabled={busy || (mode === 'draw' ? strokeCount === 0 : !uploaded)}
                  className="h-9 shrink-0 px-4"
                >
                  
                  {busy ? (
                    <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
                  ) : (
                    <Check aria-hidden="true" className="size-3.5" />
                  )}{tr("서명 저장")}</Button>
              </div>
              <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                {tr("저장한 서명은 이 브라우저의 로컬 저장소에만 보관되고, PDF에 배치할 때 PNG 이미지로 문서에 포함됩니다.")}</p>
            </div>
          </div>
        </section>

        <section aria-label={tr("저장한 서명")} className="lg:col-span-5">
          
          <div className="border-b border-border pb-3">
            
            <p className="eyebrow">{tr("저장한 서명")}</p>
            <h2 className="mt-2 text-[15px] font-semibold">{tr("{0}개", [signatures.length])}</h2>
          </div>

          {signaturesLoading ? (
            <div className="mt-4 space-y-3">
              
              {[0, 1].map((key) => (
                <div key={key} className="h-20 animate-pulse rounded-[3px] bg-muted" />
              ))}
            </div>
          ) : signatures.length === 0 ? (
            <EmptyState
              className="mt-5"
              icon={PenLine}
              title={tr("저장된 서명이 없습니다")}
              description={tr("왼쪽에서 서명을 그리거나 이미지를 올려 첫 서명을 만들어 보세요.")}
            />
          ) : (
            <ul className="divide-y divide-border">
              
              {signatures.map((signature) => (
                <li key={signature.id} className="flex flex-col gap-3 py-4">
                  
                  <div className="flex items-center gap-3">
                    
                    <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-[3px] border border-border bg-[var(--desk)]">
                      
                      <BlobImage
                        blob={signature.blob}
                        alt={tr("{0} 서명", [signature.name])}
                        className="max-h-12 max-w-[88%] bg-background object-contain p-1"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      
                      <p className="truncate text-sm font-medium">{signature.name}</p>
                      <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">
                        
                        {formatRelative(signature.createdAt)} · {signature.width}×{signature.height}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-label={tr("{0} 서명 PNG 내려받기", [signature.name])}
                      title={tr("PNG 내려받기")}
                      onClick={() => downloadBlob(signature.blob, `${sanitizeFilename(signature.name)}.png`)}
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-[3px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <Download aria-hidden="true" className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={tr("{0} 서명 삭제", [signature.name])}
                      onClick={() => setDeleteTarget(signature)}
                      className="inline-flex size-8 shrink-0 items-center justify-center rounded-[3px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                    >
                      
                      <Trash2 aria-hidden="true" className="size-3.5" />
                    </button>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 w-full"
                    onClick={() => setPickFor(signature)}
                  >
                    {tr("PDF에 서명")}<ArrowRight aria-hidden="true" className="size-3.5" />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 rounded-[3px] bg-muted/60 p-4">
            
            <p className="text-[12px] font-semibold">{tr("PDF에 서명하는 방법")}</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
              
              <li>{tr("저장한 서명에서 ‘PDF에 서명’을 누릅니다.")}</li>
              <li>{tr("문서를 선택하면 PDF 편집기가 열리고 서명 배치 도구가 활성화됩니다.")}</li>
              <li>{tr("서명을 놓을 위치를 누른 뒤, 끌어서 옮기거나 크기를 조절하고 저장합니다.")}</li>
            </ol>
          </div>
        </section>
      </div>

      <Modal
        open={pickFor !== null}
        onClose={() => setPickFor(null)}
        title={tr("서명할 문서 선택")}
        description={
          pickFor
            ? tr("「{0}」 서명을 PDF에 배치합니다. 문서를 선택하면 편집기가 열립니다.", [pickFor.name])
            : undefined
        }
        variant="sheet"
        size="md"
      >
        
        <p className="eyebrow">{tr("내 문서")}</p>
        {pdfDocuments.length === 0 ? (
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
            {tr("저장된 PDF가 없습니다. 아래에서 기기에 있는 PDF를 선택하세요.")}</p>
        ) : (
          <ul className="mt-2 divide-y divide-border border-y border-border">
            
            {pdfDocuments.slice(0, 5).map((document) => (
              <li key={document.id}>
                
                <button
                  type="button"
                  onClick={() => {
                    if (!pickFor) return
                    router.push(`/editor?doc=${document.id}&tool=signature&sig=${pickFor.id}`)
                  }}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  
                  <span className="min-w-0">
                    
                    <span className="block truncate text-sm font-medium">{document.name}</span>
                    <span className="mt-0.5 block font-mono text-[12px] text-muted-foreground">
                      
                      {document.pageCount ? tr("{0}페이지 · ", [document.pageCount]) : ''}
                      {formatRelative(document.updatedAt)}
                    </span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-5">
          
          <p className="eyebrow mb-2">{tr("기기에서 열기")}</p>
          <FileDrop
            compact
            accept="application/pdf,.pdf"
            disabled={openingFile}
            onFiles={(files) => {
              const file = files[0]
              if (file) void openNewPdf(file)
            }}
            title={openingFile ? tr("PDF를 확인하는 중…") : tr("PDF 파일을 선택하세요")}
            hint={tr("PDF · 최대 50MB")}
          />
        </div>
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title={tr("서명 삭제")}
        description={
          deleteTarget
            ? tr("「{0}」 서명을 이 기기에서 삭제합니다. 이미 PDF에 배치한 서명은 유지됩니다.", [deleteTarget.name])
            : undefined
        }
        size="sm"
        footer={
          <>
            
            <Button type="button" variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>
              {tr("취소")}</Button>
            <Button type="button" size="sm" onClick={() => void confirmDelete()}>
              {tr("삭제")}</Button>
          </>
        }
      >
        
        <p className="text-[14px] leading-relaxed text-muted-foreground">
          {tr("삭제한 서명은 되돌릴 수 없습니다.")}</p>
      </Modal>
    </div>
  )
}
