'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  Layers,
  LoaderCircle,
  Minus,
  MousePointer2,
  MoveHorizontal,
  PanelLeft,
  PanelRight,
  PenLine,
  Plus,
  Redo2,
  Save,
  Scan,
  SlidersHorizontal,
  Type,
  Undo2,
  X,
  ImagePlus,
  Ellipsis,
  RotateCcw,
} from 'lucide-react'
import { EditorCanvas } from '@/components/editor/editor-canvas'
import { DecorDialog, FindDialog, PreviewDialog } from '@/components/editor/editor-dialogs'
import { EditorTabs } from '@/components/editor/editor-tabs'
import { Mascot } from '@/components/doitgo/mascot'
import { EditorTools } from '@/components/editor/editor-tools'
import { EditorProperties } from '@/components/editor/editor-properties'
import { EditorThumbnails } from '@/components/editor/editor-thumbnails'
import { Modal } from '@/components/doitgo/modal'
import { useToast } from '@/components/doitgo/toast'
import { Button } from '@/components/ui/button'
import { useSignatures } from '@/lib/data'
import { downloadBlob, pdfBlobFromBytes, saveOutputDocument, updateOutputDocument } from '@/lib/documents'
import { exportAndVerify, type EditedOutput } from '@/lib/editor/export'
import { useEditorStore } from '@/lib/editor/store'
import type { EditorSnapshot, EditorTool, PageMeta } from '@/lib/editor/types'
import { baseName, formatRelative, uid } from '@/lib/format'
import { preloadKoreanFonts } from '@/lib/pdf/fonts'
import { clearDraft, loadDraft, saveDraft } from '@/lib/editor/autosave'
import { normalizeImageForPdf } from '@/lib/images'
import {
  describePdfError,
  destroyPdfDocument,
  isEditRestricted,
  loadPdfDocument,
  restrictedMessage,
} from '@/lib/pdf/pdfjs'
import type { StoredDocument, StoredSignature } from '@/lib/types'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error(tr("파일을 읽지 못했습니다.")))
    reader.readAsDataURL(blob)
  })
}

function SignatureCard({
  signature,
  onSelect,
}: {
  signature: StoredSignature
  onSelect: (signature: StoredSignature) => void
}) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(signature.blob)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [signature.blob])

  return (
    <button
      type="button"
      onClick={() => onSelect(signature)}
      className="group flex flex-col rounded-[3px] border border-border bg-background p-2 text-left transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      
      <span className="flex h-20 w-full items-center justify-center overflow-hidden rounded-[2px] bg-[var(--desk)]">
        
        {url ? (
          <img
            src={url}
            alt={tr("{0} 서명", [signature.name])}
            className="max-h-14 max-w-[85%] bg-background object-contain p-1"
          />
        ) : (
          <span className="h-14 w-24 animate-pulse bg-muted" />
        )}
      </span>
      <span className="mt-2 flex items-center justify-between gap-2">
        
        <span className="truncate text-xs font-medium">{signature.name}</span>
        <span className="shrink-0 font-mono text-[12px] text-muted-foreground">
          
          {formatRelative(signature.createdAt)}
        </span>
      </span>
    </button>
  )
}

export function LoadingShell({ message }: { message: string }) {
  return (
    <div className="flex h-dvh flex-col bg-background">
      
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        
        <Link
          href="/app/documents"
          className="inline-flex items-center gap-1.5 rounded-[3px] text-[14px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          
          <ArrowLeft aria-hidden="true" className="size-4" />{tr("내 문서")}</Link>
        <span className="text-[12px] text-muted-foreground">
          
          DOITGO Editor
        </span>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        
        <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
        {message}
      </div>
    </div>
  )
}

export function ErrorShell({
  title,
  description,
  docId,
}: {
  title: string
  description: string
  docId?: string | null
}) {
  return (
    <div className="flex h-dvh flex-col bg-background">
      
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-border px-4">
        
        <Link
          href="/app/documents"
          className="inline-flex items-center gap-1.5 rounded-[3px] text-[14px] text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          
          <ArrowLeft aria-hidden="true" className="size-4" />{tr("내 문서")}</Link>
        <span className="text-[12px] text-muted-foreground">
          
          DOITGO Editor
        </span>
      </div>
      <div className="flex flex-1 items-center justify-center px-5">
        
        <div className="w-full max-w-md rounded-[4px] border border-border bg-background p-6">
          
          <p className="eyebrow">{tr("열 수 없음")}</p>
          <h1 className="mt-3 text-balance text-lg font-semibold tracking-[-0.02em]">{title}</h1>
          <p className="mt-2 text-pretty text-sm leading-relaxed text-muted-foreground">
            
            {description}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            
            <Link
              href="/app/documents"
              className="inline-flex h-9 items-center rounded-[3px] bg-foreground px-3.5 text-sm font-medium text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {tr("내 문서로 가기")}</Link>
            {docId ? (
              <Link
                href="/editor"
                className="inline-flex h-9 items-center rounded-[3px] border border-border px-3.5 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
              >
                {tr("다른 PDF 열기")}</Link>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

const currentState = (): EditorSnapshot => {
  const { pages, overlays, formValues, decor } = useEditorStore.getState()
  return { pages, overlays, formValues, decor }
}

const sameState = (a: EditorSnapshot, b: EditorSnapshot) => a.pages === b.pages && a.overlays === b.overlays && a.formValues === b.formValues && a.decor === b.decor

type Panels = { pages: boolean; properties: boolean }
const PANEL_KEY = 'doitgo.editor.panels'

/** 넓은 화면의 양옆 패널. 접은 상태를 이 브라우저에 기억합니다. */
function usePanels(): [Panels, (name: keyof Panels) => void] {
  const [panels, setPanels] = useState<Panels>({ pages: true, properties: true })
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PANEL_KEY) ?? 'null') as Partial<Panels> | null
      if (saved) setPanels({ pages: saved.pages !== false, properties: saved.properties !== false })
    } catch {
      // 기억하지 못해도 편집에는 영향이 없습니다.
    }
  }, [])
  const toggle = (name: keyof Panels) => setPanels((previous) => {
    const next = { ...previous, [name]: !previous[name] }
    try {
      localStorage.setItem(PANEL_KEY, JSON.stringify(next))
    } catch {
      // 위와 같습니다.
    }
    return next
  })
  return [panels, toggle]
}

function PanelToggle({ side, open, label, onClick }: { side: 'left' | 'right'; open: boolean; label: string; onClick: () => void }) {
  const Icon = side === 'left' ? PanelLeft : PanelRight
  return (
    <button type="button" aria-label={label} title={label} aria-expanded={open} onClick={onClick} className={cn('inline-flex size-7 items-center justify-center rounded-[3px] transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40', open ? 'text-foreground' : 'text-muted-foreground')}>
      <Icon aria-hidden="true" className="size-4" />
    </button>
  )
}

/** 주소의 ?tool= 로 바로 고를 수 있는 도구 */
const LINKED_TOOLS = ['text', 'edit-text', 'mark', 'redact', 'field-text', 'field-check'] as const

export function EditorWorkspace({
  doc,
  sourceBytes,
  toolParam,
  signatureParam,
}: {
  doc: StoredDocument
  sourceBytes: Uint8Array
  toolParam: string | null
  signatureParam: string | null
}) {
  const { toast } = useToast()
  const { data: signatures = [], isLoading: signaturesLoading } = useSignatures()

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null)
  const [pageMeta, setPageMeta] = useState<Record<number, PageMeta>>({})
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const [savedState, setSavedState] = useState<EditorSnapshot | null>(null)
  const [restored, setRestored] = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [review, setReview] = useState<{ output: EditedOutput; state: EditorSnapshot; action: 'save' | 'download' } | null>(null)
  const [decorOpen, setDecorOpen] = useState(false)
  const [findOpen, setFindOpen] = useState(false)
  const [toolsSheetOpen, setToolsSheetOpen] = useState(false)
  /** 이번에 만든 편집본. 다시 저장하면 새 문서 대신 이 문서의 새 버전이 됩니다. */
  const outputIdRef = useRef<string | null>(null)
  const autosaveRef = useRef<{ cancel: () => void }>({ cancel: () => {} })
  const [signaturePickerOpen, setSignaturePickerOpen] = useState(false)
  const [pagesSheetOpen, setPagesSheetOpen] = useState(false)
  const [propertiesSheetOpen, setPropertiesSheetOpen] = useState(false)
  const paramAppliedRef = useRef(false)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const cancelDraftRef = useRef<() => void>(() => {})

  const pages = useEditorStore((state) => state.pages)
  const past = useEditorStore((state) => state.past)
  const future = useEditorStore((state) => state.future)
  const tool = useEditorStore((state) => state.tool)
  const zoom = useEditorStore((state) => state.zoom)
  const activePageId = useEditorStore((state) => state.activePageId)
  const overlays = useEditorStore((state) => state.overlays)
  const formValues = useEditorStore((state) => state.formValues)
  const decor = useEditorStore((state) => state.decor)

  const textFocusToken = useEditorStore((state) => state.textFocusToken)

  const init = useEditorStore((state) => state.init)
  const setTool = useEditorStore((state) => state.setTool)
  const setPendingSignature = useEditorStore((state) => state.setPendingSignature)
  const setActivePage = useEditorStore((state) => state.setActivePage)
  const setZoom = useEditorStore((state) => state.setZoom)
  const undo = useEditorStore((state) => state.undo)
  const redo = useEditorStore((state) => state.redo)

  const selected = useEditorStore((state) => state.selectedId !== null)
  const [panels, togglePanel] = usePanels()

  const activeIndex = pages.findIndex((page) => page.id === activePageId)
  // 실행 취소로 저장 시점으로 돌아가면 '변경 없음'으로 봅니다.
  const dirty =
    pdfDoc !== null &&
    (savedState === null ||
      savedState.pages !== pages || savedState.overlays !== overlays || savedState.formValues !== formValues || (savedState.decor ?? null) !== decor)

  // 텍스트를 놓자마자 PDF와 같은 줄바꿈으로 보이도록 글꼴을 미리 받습니다.
  useEffect(() => preloadKoreanFonts(), [])

  useEffect(() => {
    let cancelled = false
    let loadedDoc: PDFDocumentProxy | null = null
    setPdfDoc(null)
    setLoadError(null)
    loadPdfDocument(sourceBytes)
      .then(async (pdfDocument) => {
        if (cancelled) {
          void destroyPdfDocument(pdfDocument)
          return
        }
        loadedDoc = pdfDocument
        // 편집한 뒤 저장 단계에서 실패하지 않도록 편집 제한 문서는 여는 단계에서 알립니다.
        if (await isEditRestricted(pdfDocument)) {
          if (!cancelled) setLoadError(restrictedMessage())
          return
        }
        const meta: Record<number, PageMeta> = {}
        for (let number = 1; number <= pdfDocument.numPages; number += 1) {
          const page = await pdfDocument.getPage(number)
          const viewport = page.getViewport({ scale: 1, rotation: 0 })
          meta[number - 1] = {
            width: viewport.width,
            height: viewport.height,
            rotate: page.rotate ?? 0,
          }
        }
        if (cancelled) return
        setPageMeta(meta)
        const draft = await loadDraft(doc.id).catch(() => null)
        if (cancelled) return
        const usable =
          !!draft?.pages?.length &&
          draft.pages.every((page) => page.blank || (page.sourceIndex >= 0 && page.sourceIndex < pdfDocument.numPages))
        init(
          Array.from({ length: pdfDocument.numPages }, (_, index) => ({
            id: uid('page'),
            sourceIndex: index,
            rotation: 0,
          })),
        )
        if (usable) {
          useEditorStore.setState({
            pages: draft.pages,
            overlays: draft.overlays,
            formValues: draft.formValues ?? {},
            decor: draft.decor ?? null,
            activePageId: draft.pages[0].id,
          })
        }
        // 복원한 내용은 아직 문서로 저장되지 않은 상태로 표시합니다.
        setSavedState(usable ? null : currentState())
        setRestored(usable)
        outputIdRef.current = null
        setPdfDoc(pdfDocument)
      })
      .catch((error) => {
        if (cancelled) return
        console.error('[DOITGO] editor load failed', error)
        setLoadError(describePdfError(error))
      })
    return () => {
      cancelled = true
      if (loadedDoc) void destroyPdfDocument(loadedDoc)
    }
    // doc.id와 toast는 sourceBytes가 바뀔 때 함께 바뀌거나 고정됩니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceBytes, init])

  useEffect(() => {
    if (!pdfDoc) return
    let timer: ReturnType<typeof setTimeout> | undefined
    let pending = false
    const flush = (leaving = false) => {
      if (!pending) return
      pending = false
      clearTimeout(timer)
      saveDraft(doc.id, currentState(), leaving).catch(() =>
        toast({ title: tr("자동 저장에 실패했습니다"), description: tr("저장 공간을 확인해 주세요."), tone: 'error' }),
      )
    }
    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      if (state.pages === previous.pages && state.overlays === previous.overlays && state.formValues === previous.formValues && state.decor === previous.decor) return
      pending = true
      clearTimeout(timer)
      timer = setTimeout(() => flush(), 500)
    })
    autosaveRef.current.cancel = () => {
      pending = false
      clearTimeout(timer)
    }
    // 모바일에서는 pagehide 없이 앱이 종료될 수 있어 화면이 가려질 때도 저장합니다.
    const flushOnLeave = () => flush(true)
    const flushWhenHidden = () => {
      if (document.visibilityState === 'hidden') flush(true)
    }
    window.addEventListener('pagehide', flushOnLeave)
    document.addEventListener('visibilitychange', flushWhenHidden)
    return () => {
      flush()
      unsubscribe()
      window.removeEventListener('pagehide', flushOnLeave)
      document.removeEventListener('visibilitychange', flushWhenHidden)
    }
  }, [pdfDoc, doc.id, toast])

  const insertImage = async (file: File) => {
    try {
      const image = await normalizeImageForPdf(file, 1600)
      const blob = new Blob([image.bytes.slice().buffer], { type: `image/${image.type}` })
      setPendingSignature({
        id: 'image',
        name: file.name,
        src: await blobToDataUrl(blob),
        aspect: image.width / image.height,
      })
      setTool('signature')
      toast({ title: tr("이미지를 선택했습니다"), description: tr("문서에서 배치할 위치를 눌러 주세요.") })
    } catch (error) {
      toast({
        title: tr("이미지를 불러오지 못했습니다"),
        description: error instanceof Error ? error.message : tr("다시 시도해 주세요."),
        tone: 'error',
      })
    }
  }

  const applySavedSignature = async (signature: StoredSignature) => {
    try {
      const src = await blobToDataUrl(signature.blob)
      const aspect = signature.width && signature.height ? signature.width / signature.height : 3
      setPendingSignature({ id: signature.id, name: signature.name, src, aspect })
      setTool('signature')
      setSignaturePickerOpen(false)
      setPagesSheetOpen(false)
      setPropertiesSheetOpen(false)
      toast({
        title: tr("서명을 선택했습니다"),
        description: tr("문서에서 서명을 배치할 위치를 눌러 주세요."),
        tone: 'success',
      })
    } catch (error) {
      toast({
        title: tr("서명을 불러오지 못했습니다"),
        description: error instanceof Error ? error.message : tr("다시 시도해 주세요."),
        tone: 'error',
      })
    }
  }

  useEffect(() => {
    if (!pdfDoc || paramAppliedRef.current || signaturesLoading) return
    if (toolParam && (LINKED_TOOLS as readonly string[]).includes(toolParam)) {
      setTool(toolParam as EditorTool)
      paramAppliedRef.current = true
      return
    }
    if (toolParam === 'signature') {
      paramAppliedRef.current = true
      const match = signatureParam
        ? signatures.find((signature) => signature.id === signatureParam)
        : undefined
      if (match) {
        void applySavedSignature(match)
      } else {
        setSignaturePickerOpen(true)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfDoc, signatures, signaturesLoading, toolParam, signatureParam])

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const editable =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      const state = useEditorStore.getState()
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()

      if (mod && key === 'z') {
        if (editable) return
        event.preventDefault()
        if (event.shiftKey) state.redo()
        else state.undo()
        return
      }
      if (mod && key === 'y') {
        if (editable) return
        event.preventDefault()
        state.redo()
        return
      }
      if (editable) return

      if (event.key === 'Escape') {
        if (state.tool !== 'select') state.setTool('select')
        else state.selectOverlay(null)
        return
      }
      if ((event.key === 'Delete' || event.key === 'Backspace') && state.selectedId) {
        event.preventDefault()
        state.deleteOverlay(state.selectedId)
        return
      }
      if (
        state.selectedId &&
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)
      ) {
        const overlay = state.overlays.find((item) => item.id === state.selectedId)
        if (!overlay) return
        event.preventDefault()
        const step = event.shiftKey ? 0.02 : 0.004
        let { cx, cy } = overlay
        if (event.key === 'ArrowUp') cy -= step
        if (event.key === 'ArrowDown') cy += step
        if (event.key === 'ArrowLeft') cx -= step
        if (event.key === 'ArrowRight') cx += step
        state.pushHistory()
        state.patchOverlay(overlay.id, {
          cx: Math.min(0.98, Math.max(0.02, cx)),
          cy: Math.min(0.98, Math.max(0.02, cy)),
        })
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  useEffect(() => {
    if (!dirty) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [dirty])

  // 휴대폰에서는 입력칸이 속성 시트 안에 있으므로 텍스트를 놓거나 두 번 누르면 시트를 엽니다.
  useEffect(() => {
    if (textFocusToken > 0 && !window.matchMedia('(min-width: 64rem)').matches) setPropertiesSheetOpen(true)
  }, [textFocusToken])

  const scrollToPage = (pageId: string) => {
    setActivePage(pageId)
    requestAnimationFrame(() => {
      const element = window.document.getElementById(`editor-page-${pageId}`)
      element?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  const openSignaturePicker = () => {
    setPagesSheetOpen(false)
    setPropertiesSheetOpen(false)
    setSignaturePickerOpen(true)
  }

  const outputName = () => tr("{0} (편집).pdf", [baseName(doc.name).replace(/\s*\((?:편집|edited)(?:\s*\d+)?\)$/, '')])

  const exportCurrent = async (): Promise<{ output: EditedOutput; state: EditorSnapshot }> => {
    const state = currentState()
    if (!pdfDoc || state.pages.length === 0) throw new Error(tr("내보낼 페이지가 없습니다."))
    return { output: await exportAndVerify(sourceBytes, pdfDoc, pageMeta, state), state }
  }

  const commitSave = async ({ output, state }: { output: EditedOutput; state: EditorSnapshot }) => {
    const blob = await pdfBlobFromBytes(output.bytes)
    const activity = { type: 'edit' as const, title: baseName(doc.name), detail: tr("페이지 {0}장 · 요소 {1}개", [output.pageCount, state.overlays.length]) }
    const updated = outputIdRef.current ? await updateOutputDocument(outputIdRef.current, { blob, pageCount: output.pageCount, activity }) : null
    if (!updated) {
      const saved = await saveOutputDocument({ name: outputName(), blob, kind: 'pdf', pageCount: output.pageCount, meta: { editedFrom: doc.id }, activity })
      outputIdRef.current = saved.id
    }
    setSavedState(state)
    setRestored(false)
    // 저장하는 동안 더 편집했다면 그 내용은 자동 저장본에 남겨 둡니다.
    if (sameState(state, currentState())) {
      autosaveRef.current.cancel()
      await clearDraft(doc.id)
    }
    toast({
      title: updated ? tr("편집본을 새 버전으로 저장했습니다") : tr("내 문서에 저장했습니다"),
      description: updated ? tr("이전 내용은 내 문서의 버전 기록에서 되돌릴 수 있습니다.") : tr("편집본은 새 문서로 저장되며 원본은 그대로 유지됩니다."),
      tone: 'success',
    })
  }

  const commitDownload = async ({ output }: { output: EditedOutput }) => {
    downloadBlob(await pdfBlobFromBytes(output.bytes), outputName())
    toast({ title: tr("편집본을 내려받았습니다"), description: outputName(), tone: 'success' })
  }

  const handleOutput = async (action: 'save' | 'download') => {
    if (saving || downloading || pages.length === 0) return
    const setWorking = action === 'save' ? setSaving : setDownloading
    setWorking(true)
    try {
      const result = await exportCurrent()
      // 검사에서 걸리는 것이 있으면 바로 저장하지 않고 결과를 먼저 보여 줍니다.
      if (result.output.report.status !== 'pass') setReview({ ...result, action })
      else if (action === 'save') await commitSave(result)
      else await commitDownload(result)
    } catch (error) {
      console.error('[DOITGO] export failed', error)
      toast({ title: action === 'save' ? tr("저장하지 못했습니다") : tr("내려받지 못했습니다"), description: describePdfError(error), tone: 'error' })
    } finally {
      setWorking(false)
    }
  }
  const handleSave = () => handleOutput('save')
  const handleDownload = () => handleOutput('download')

  const openPreview = async () => {
    if (previewing) return
    setPreviewing(true)
    try {
      setReview({ ...(await exportCurrent()), action: 'save' })
    } catch (error) {
      toast({ title: tr("미리보기를 만들지 못했습니다"), description: describePdfError(error), tone: 'error' })
    } finally {
      setPreviewing(false)
    }
  }

  const confirmReview = async () => {
    if (!review || saving) return
    setSaving(true)
    const saved = useEditorStore.getState()
    try {
      if (review.action === 'save') await commitSave(review)
      else await commitDownload(review)
      setReview(null)
    } catch (error) {
      toast({ title: tr("저장하지 못했습니다"), description: describePdfError(error), tone: 'error' })
    } finally {
      setSaving(false)
    }
  }

  const startOver = async () => {
    autosaveRef.current.cancel()
    init(Array.from({ length: pdfDoc?.numPages ?? 0 }, (_, index) => ({ id: uid('page'), sourceIndex: index, rotation: 0 })))
    autosaveRef.current.cancel()
    await clearDraft(doc.id).catch(() => {})
    setSavedState(currentState())
    setRestored(false)
  }

  const tab = useMemo(() => ({ id: doc.id, name: doc.name }), [doc.id, doc.name])
  const exportBytes = async () => (await exportCurrent()).output.bytes

  const fitZoom = (mode: 'width' | 'page') => {
    const viewport = window.document.getElementById('editor-canvas-viewport')
    const measure = window.document.getElementById('editor-canvas-measure')
    if (!viewport || !measure) return
    const width = measure.clientWidth
    if (width <= 0) return
    const baseWidth = Math.min(width, 840)
    if (mode === 'width') {
      setZoom(Math.round(Math.min(2.5, Math.max(0.4, width / baseWidth)) * 100) / 100)
      return
    }
    const verticalPadding = window.innerWidth >= 640 ? 64 : 40
    const availableHeight = viewport.clientHeight - verticalPadding
    const state = useEditorStore.getState()
    const page = state.pages.find((item) => item.id === state.activePageId) ?? state.pages[0]
    const meta = page?.blank ? { ...page.blank, rotate: 0 } : page ? pageMeta[page.sourceIndex] : undefined
    if (!page || !meta || availableHeight <= 0) return
    const total = (((meta.rotate + page.rotation) % 360) + 360) % 360
    const aspect = total % 180 === 0 ? meta.width / meta.height : meta.height / meta.width
    const targetWidth = Math.min(width, availableHeight * aspect)
    setZoom(Math.round(Math.min(2.5, Math.max(0.4, targetWidth / baseWidth)) * 100) / 100)
  }

  const goToPage = (index: number) => {
    const target = pages[Math.max(0, Math.min(pages.length - 1, index))]
    if (target) scrollToPage(target.id)
  }

  if (loadError) {
    return (
      <ErrorShell
        title={tr("이 PDF를 편집기에서 열 수 없습니다")}
        description={loadError}
      />
    )
  }

  if (!pdfDoc) {
    return <LoadingShell message={tr("PDF를 여는 중")} />
  }

  const placingText = tool === 'text'
  const placingSignature = tool === 'signature'
  const HINTS: Partial<Record<typeof tool, string>> = {
    text: tr("문서를 눌러 텍스트를 배치하세요"),
    signature: tr("문서를 눌러 서명·이미지를 배치하세요"),
    'edit-text': tr("고칠 글자를 누르세요. 점선으로 표시된 글자를 고칠 수 있습니다"),
    mark: tr("체크할 자리를 누르세요"),
    redact: tr("가릴 부분을 끌어서 표시하세요. 저장할 때 내용이 완전히 삭제됩니다"),
    'field-text': tr("입력 칸을 넣을 자리를 끌어서 표시하세요"),
    'field-check': tr("체크 칸을 넣을 자리를 누르세요"),
  }
  const hint = HINTS[tool]
  const zoomPercent = Math.round(zoom * 100)

  const undoDisabled = past.length === 0
  const redoDisabled = future.length === 0

  return (
    <main className="flex h-dvh flex-col overflow-hidden bg-background">
      <h1 className="sr-only">{tr("PDF 편집")} — {doc.name}</h1>
      
      {/* 넓은 화면: 문서 이름과 저장 */}
      <header className="hidden h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-3 lg:flex">
        <Link
          href="/app/documents"
          aria-label={tr("내 문서로 돌아가기")}
          title={tr("내 문서")}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-[4px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
        </Link>
        <Mascot className="size-6" />
        <span className="ml-1 min-w-0 truncate text-[15px] font-semibold tracking-[-0.02em]" title={doc.name}>{doc.name}</span>
        {dirty ? (
          <span className="ml-2 inline-flex shrink-0 items-center gap-1.5 text-[13px] text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-foreground" />{tr("저장되지 않은 변경")}</span>
        ) : null}
        <div className="ml-auto flex shrink-0 items-center gap-2">
        <div className="ml-1 flex items-center gap-0.5">
          
          <button
            type="button"
            aria-label={tr("실행 취소")}
            title={tr("실행 취소 (Ctrl/⌘ + Z)")}
            disabled={undoDisabled}
            onClick={undo}
            className="inline-flex size-8 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-35"
          >
            
            <Undo2 aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            aria-label={tr("다시 실행")}
            title={tr("다시 실행 (Ctrl/⌘ + Shift + Z)")}
            disabled={redoDisabled}
            onClick={redo}
            className="inline-flex size-8 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-35"
          >
            
            <Redo2 aria-hidden="true" className="size-4" />
          </button>
        </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleDownload()}
            disabled={downloading}
            aria-label={tr("편집본 내려받기")}
            title={tr("편집본을 기기로 내려받기")}
            className="h-8 px-2.5"
          >
            {downloading ? (
              <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
            ) : (
              <Download aria-hidden="true" className="size-3.5" />
            )}
            <span className="hidden xl:inline">{downloading ? tr("내려받는 중") : tr("내려받기")}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void handleSave()}
            disabled={saving}
            className="h-8 px-3"
          >
            
            {saving ? (
              <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
            ) : (
              <Save aria-hidden="true" className="size-3.5" />
            )}
            {saving ? tr("저장 중") : tr("저장")}
          </Button>
        </div>
      </header>

      {/* 넓은 화면: 도구 모음 */}
      <EditorTools
        variant="bar"
        lead={[
          { label: tr("선택 도구"), icon: MousePointer2, active: tool === 'select', onClick: () => setTool('select'), title: tr("요소를 고르고 옮깁니다") },
          { label: tr("텍스트"), icon: Type, active: placingText, onClick: () => setTool(placingText ? 'select' : 'text'), title: tr("문서에 새 글자를 놓습니다") },
          { label: tr("서명"), icon: PenLine, active: placingSignature, onClick: openSignaturePicker, title: tr("저장한 서명을 문서에 놓습니다"), popup: true },
          { label: tr("이미지"), icon: ImagePlus, onClick: () => imageInputRef.current?.click(), title: tr("사진이나 도장 이미지를 놓습니다") },
        ]}
        docName={doc.name} exportBytes={exportBytes} previewing={previewing} onDecor={() => setDecorOpen(true)} onFind={() => setFindOpen(true)} onPreview={() => void openPreview()}
      />

      {/* Mobile top bar */}
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-2 lg:hidden">
        
        <Link
          href="/app/documents"
          aria-label={tr("내 문서로 돌아가기")}
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-[3px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>
        <span className="min-w-0 flex-1 truncate px-1 text-[14px] font-medium" title={doc.name}>
          
          {doc.name}
        </span>
        <button
          type="button"
          aria-label={tr("실행 취소")}
          disabled={undoDisabled}
          onClick={undo}
          className="inline-flex size-9 items-center justify-center rounded-[3px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-30"
        >
          
          <Undo2 aria-hidden="true" className="size-[18px]" />
        </button>
        <button
          type="button"
          aria-label={tr("다시 실행")}
          disabled={redoDisabled}
          onClick={redo}
          className="inline-flex size-9 items-center justify-center rounded-[3px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-30"
        >
          
          <Redo2 aria-hidden="true" className="size-[18px]" />
        </button>
        <Button
          type="button"
          size="sm"
          onClick={() => void handleSave()}
          disabled={saving}
          className="ml-1 h-9 px-3"
        >
          
          {saving ? (
            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />
          ) : (
            <Save aria-hidden="true" className="size-3.5" />
          )}{tr("저장")}</Button>
      </header>

      <EditorTabs current={tab} />
      {restored ? (
        <div role="status" className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-muted px-4 py-2 text-xs">
          <span>{tr("지난번에 저장하지 않은 편집 내용을 되살렸습니다.")}</span>
          <span className="flex gap-2">
            <button type="button" onClick={() => void startOver()} className="inline-flex h-7 items-center gap-1.5 rounded-[2px] border border-border bg-background px-2 font-medium hover:bg-muted">
              <RotateCcw aria-hidden="true" className="size-3.5" />{tr("원본에서 다시 시작")}</button>
            <button type="button" onClick={() => setRestored(false)} className="inline-flex h-7 items-center rounded-[2px] px-2 font-medium hover:bg-background">{tr("계속 편집")}</button>
          </span>
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1">
        
        <aside
          aria-label={tr("페이지 목록")}
          className={cn('hidden w-[168px] shrink-0 border-r border-border bg-background', panels.pages && 'lg:block')}
        >
          
          <EditorThumbnails
            pdfDoc={pdfDoc}
            pageMeta={pageMeta}
            variant="rail"
            onNavigate={scrollToPage}
          />
        </aside>

        <section className="relative flex min-w-0 flex-1 flex-col" aria-label={tr("편집 캔버스")}>
          
          {hint ? (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center px-3">
              
              <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full bg-foreground py-1.5 pl-3.5 pr-1.5 text-xs font-medium text-background shadow-lg">
                
                <span className="truncate">
                  
                  {hint}
                </span>
                <button
                  type="button"
                  onClick={() => setTool('select')}
                  aria-label={tr("배치 취소")}
                  className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-background/80 transition-colors hover:bg-background/15 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50"
                >
                  
                  <X aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            </div>
          ) : null}
          <EditorCanvas sourceBytes={sourceBytes} pdfDoc={pdfDoc} pageMeta={pageMeta} />
        </section>

        <aside
          aria-label={tr("속성")}
          className={cn('hidden w-[288px] shrink-0 border-l border-border bg-background', (panels.properties || selected) && 'lg:block')}
        >
          
          <EditorProperties onOpenSignaturePicker={openSignaturePicker} />
        </aside>
      </div>

      {/* 넓은 화면: 쪽 이동과 확대 */}
      <div role="group" aria-label={tr("상태 표시줄")} className="hidden h-10 shrink-0 items-center gap-2 border-t border-border bg-background px-2 lg:flex">
        <PanelToggle side="left" open={panels.pages} label={panels.pages ? tr("페이지 목록 접기") : tr("페이지 목록 펴기")} onClick={() => togglePanel('pages')} />
          <div
            role="group"
            aria-label={tr("페이지 이동")}
            className="flex items-center gap-0.5"
          >
            <button
              type="button"
              aria-label={tr("이전 페이지")}
              title={tr("이전 페이지")}
              disabled={activeIndex <= 0}
              onClick={() => goToPage(activeIndex - 1)}
              className="inline-flex size-7 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-35"
            >
              <ChevronUp aria-hidden="true" className="size-3.5" />
            </button>
            <span className="min-w-[58px] px-1 text-center font-mono text-[12px] tabular-nums text-muted-foreground">
              {tr("{0} / {1} 페이지", [activeIndex >= 0 ? activeIndex + 1 : 1, pages.length])}
            </span>
            <button
              type="button"
              aria-label={tr("다음 페이지")}
              title={tr("다음 페이지")}
              disabled={activeIndex < 0 || activeIndex >= pages.length - 1}
              onClick={() => goToPage(activeIndex + 1)}
              className="inline-flex size-7 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-35"
            >
              <ChevronDown aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        <div className="ml-auto flex items-center gap-2">
        <div
          role="group"
          aria-label={tr("확대 및 축소")}
          className="flex items-center gap-0.5"
        >
          
          <button
            type="button"
            aria-label={tr("축소")}
            onClick={() => setZoom(Math.round((zoom - 0.1) * 10) / 10)}
            disabled={zoom <= 0.4}
            className="inline-flex size-7 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-35"
          >
            
            <Minus aria-hidden="true" className="size-3.5" />
          </button>
          <button
            type="button"
            title={tr("100%로 맞추기")}
            aria-label={tr("현재 확대 {0}%, 100%로 맞추기", [zoomPercent])}
            onClick={() => setZoom(1)}
            className="min-w-[46px] rounded-[2px] px-1 py-1 font-mono text-[12px] tabular-nums text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            
            {zoomPercent}%
          </button>
          <button
            type="button"
            aria-label={tr("확대")}
            onClick={() => setZoom(Math.round((zoom + 0.1) * 10) / 10)}
            disabled={zoom >= 2.5}
            className="inline-flex size-7 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-35"
          >
            
            <Plus aria-hidden="true" className="size-3.5" />
          </button>
          <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-border" />
          <button
            type="button"
            aria-label={tr("너비에 맞추기")}
            title={tr("너비에 맞추기")}
            onClick={() => fitZoom('width')}
            className="inline-flex size-7 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <MoveHorizontal aria-hidden="true" className="size-3.5" />
          </button>
          <button
            type="button"
            aria-label={tr("페이지에 맞추기")}
            title={tr("페이지에 맞추기")}
            onClick={() => fitZoom('page')}
            className="inline-flex size-7 items-center justify-center rounded-[2px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <Scan aria-hidden="true" className="size-3.5" />
          </button>
        </div>
          <PanelToggle side="right" open={panels.properties} label={panels.properties ? tr("속성 패널 접기") : tr("속성 패널 펴기")} onClick={() => togglePanel('properties')} />
        </div>
      </div>

      {/* Mobile bottom toolbar */}
      <nav
        aria-label={tr("편집 도구 모음")}
        className="z-30 shrink-0 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        
        <ul className="grid h-16 grid-cols-7">
          
          {(
            [
              {
                key: 'select',
                label: tr("선택 도구"),
                icon: MousePointer2,
                active: tool === 'select',
                onClick: () => setTool('select'),
              },
              {
                key: 'text',
                label: tr("텍스트"),
                icon: Type,
                active: placingText,
                onClick: () => setTool(placingText ? 'select' : 'text'),
              },
              {
                key: 'signature',
                label: tr("서명"),
                icon: PenLine,
                active: placingSignature,
                onClick: openSignaturePicker,
                haspopup: true,
              },
              {
                key: 'image',
                label: tr("이미지"),
                icon: ImagePlus,
                active: false,
                onClick: () => imageInputRef.current?.click(),
              },
              {
                key: 'pages',
                label: tr("페이지"),
                icon: Layers,
                active: pagesSheetOpen,
                onClick: () => setPagesSheetOpen(true),
                haspopup: true,
              },
              {
                key: 'properties',
                label: tr("속성"),
                icon: SlidersHorizontal,
                active: propertiesSheetOpen,
                onClick: () => setPropertiesSheetOpen(true),
                haspopup: true,
              },
              {
                key: 'more',
                label: tr("더보기"),
                icon: Ellipsis,
                active: toolsSheetOpen || !['select', 'text', 'signature'].includes(tool),
                onClick: () => setToolsSheetOpen(true),
                haspopup: true,
              },
            ] as const
          ).map((item) => {
            const Icon = item.icon
            return (
              <li key={item.key}>
                
                <button
                  type="button"
                  onClick={item.onClick}
                  aria-pressed={item.key === 'select' || item.key === 'text' ? item.active : undefined}
                  aria-haspopup={'haspopup' in item ? 'dialog' : undefined}
                  className={cn(
                    'flex h-full w-full flex-col items-center justify-center gap-1 text-[12px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40',
                    item.active ? 'font-semibold text-foreground' : 'text-muted-foreground',
                  )}
                >
                  
                  <span
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full transition-colors',
                      item.active ? 'bg-foreground text-background' : 'bg-transparent',
                    )}
                  >
                    
                    <Icon aria-hidden="true" className="size-[18px]" />
                  </span>
                  {item.label}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-label={tr("삽입할 이미지 선택")}
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void insertImage(file)
        }}
      />

      {/* Signature picker */}
      <Modal
        open={signaturePickerOpen}
        onClose={() => setSignaturePickerOpen(false)}
        title={tr("서명 선택")}
        description={tr("문서에 배치할 서명을 선택하세요. 서명은 이 기기의 저장소에만 보관됩니다.")}
        variant="sheet"
        size="lg"
        footer={
          <>
            
            <Link
              href="/app/signature"
              className="inline-flex h-7 items-center rounded-[3px] px-2.5 text-[0.8rem] font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {tr("서명 관리")}</Link>
            <Button type="button" variant="outline" size="sm" onClick={() => setSignaturePickerOpen(false)}>
              {tr("닫기")}</Button>
          </>
        }
      >
        
        {signaturesLoading ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            
            {[0, 1].map((key) => (
              <div key={key} className="h-[126px] animate-pulse rounded-[3px] bg-muted" />
            ))}
          </div>
        ) : signatures.length === 0 ? (
          <div className="rounded-[3px] border border-dashed border-border bg-muted/30 px-5 py-8 text-center">
            
            <p className="text-sm font-medium">{tr("저장된 서명이 없습니다")}</p>
            <p className="mt-1.5 text-pretty text-[14px] leading-relaxed text-muted-foreground">
              {tr("서명 화면에서 직접 그리거나 이미지로 저장한 뒤, 여기에서 문서에 배치할 수 있습니다.")}</p>
            <Link
              href="/app/signature"
              onClick={() => setSignaturePickerOpen(false)}
              className="mt-4 inline-flex h-9 items-center rounded-[3px] bg-foreground px-3.5 text-sm font-medium text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {tr("서명 만들기")}</Link>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            
            {signatures.map((signature) => (
              <li key={signature.id}>
                
                <SignatureCard
                  signature={signature}
                  onSelect={(selected) => void applySavedSignature(selected)}
                />
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {/* Mobile pages sheet */}
      <Modal
        open={pagesSheetOpen}
        onClose={() => setPagesSheetOpen(false)}
        title={tr("페이지 · 확대")}
        description={tr("썸네일을 눌러 이동하고, 위아래 버튼으로 순서를 바꿉니다. 회전과 삭제도 여기에서 합니다.")}
        variant="sheet"
        size="lg"
      >
        
        <div className="mb-4 space-y-2 rounded-[3px] border border-border px-3 py-2">
          <div className="flex items-center justify-between gap-3">
            
            <span className="text-xs font-medium text-muted-foreground">{tr("확대")}</span>
            <div className="flex items-center gap-1">
              
              <button
                type="button"
                aria-label={tr("축소")}
                onClick={() => setZoom(Math.round((zoom - 0.1) * 10) / 10)}
                disabled={zoom <= 0.4}
                className="inline-flex size-8 items-center justify-center rounded-[2px] border border-border text-foreground disabled:opacity-35"
              >
                
                <Minus aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                aria-label={tr("현재 확대 {0}%, 100%로 맞추기", [zoomPercent])}
                onClick={() => setZoom(1)}
                className="min-w-[56px] rounded-[2px] px-2 py-1.5 font-mono text-xs tabular-nums"
              >
                
                {zoomPercent}%
              </button>
              <button
                type="button"
                aria-label={tr("확대")}
                onClick={() => setZoom(Math.round((zoom + 0.1) * 10) / 10)}
                disabled={zoom >= 2.5}
                className="inline-flex size-8 items-center justify-center rounded-[2px] border border-border text-foreground disabled:opacity-35"
              >
                
                <Plus aria-hidden="true" className="size-4" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => fitZoom('width')}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[2px] border border-border text-xs text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <MoveHorizontal aria-hidden="true" className="size-3.5" />
              {tr("너비에 맞추기")}
            </button>
            <button
              type="button"
              onClick={() => fitZoom('page')}
              className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[2px] border border-border text-xs text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <Scan aria-hidden="true" className="size-3.5" />
              {tr("페이지에 맞추기")}
            </button>
          </div>
        </div>
        <EditorThumbnails
          pdfDoc={pdfDoc}
          pageMeta={pageMeta}
          variant="sheet"
          onNavigate={(pageId) => {
            setPagesSheetOpen(false)
            scrollToPage(pageId)
          }}
        />
      </Modal>

      <Modal open={toolsSheetOpen} onClose={() => setToolsSheetOpen(false)} title={tr("문서 도구")} variant="sheet" size="lg">
        <EditorTools variant="sheet" docName={doc.name} exportBytes={exportBytes} previewing={previewing} onDecor={() => setDecorOpen(true)} onFind={() => setFindOpen(true)} onPreview={() => void openPreview()} onDone={() => setToolsSheetOpen(false)} />
      </Modal>
      <PreviewDialog
        output={review?.output ?? null}
        pages={review?.state.pages ?? []}
        sourceDoc={pdfDoc}
        busy={saving}
        onClose={() => setReview(null)}
        onConfirm={() => void confirmReview()}
        confirmLabel={review?.action === 'download' ? tr("내려받기") : tr("저장")}
      />
      <DecorDialog open={decorOpen} onClose={() => setDecorOpen(false)} />
      <FindDialog
        open={findOpen}
        onClose={() => setFindOpen(false)}
        pdfDoc={pdfDoc}
        pageMeta={pageMeta}
        sourceBytes={sourceBytes}
        onJump={(pageId) => {
          setFindOpen(false)
          scrollToPage(pageId)
        }}
      />

      {/* Mobile properties sheet */}
      <Modal
        open={propertiesSheetOpen}
        onClose={() => setPropertiesSheetOpen(false)}
        title={tr("속성")}
        description={tr("선택한 요소의 내용과 크기, 색상을 조정합니다.")}
        variant="sheet"
        size="md"
      >
        
        <EditorProperties
          showHeader={false}
          onOpenSignaturePicker={() => {
            setPropertiesSheetOpen(false)
            setSignaturePickerOpen(true)
          }}
        />
      </Modal>
    </main>
  )
}
