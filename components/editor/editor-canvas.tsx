'use client'

import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { PdfThumbnail } from '@/components/pdf/pdf-thumbnail'
import { useElementWidth } from '@/hooks/use-element-width'
import { EditorFormLayer } from '@/components/editor/editor-form-layer'
import { useToast } from '@/components/doitgo/toast'
import { useMeasurer } from '@/hooks/use-measurer'
import { placeInside } from '@/lib/editor/layout'
import { replacedKeys, sampleBackground, segmentKey, toReplacement } from '@/lib/editor/replace'
import { readSegments, type TextSegment } from '@/lib/editor/segments'
import { useEditorStore } from '@/lib/editor/store'
import {
  MARK_PATH,
  TEXT_LINE_HEIGHT,
  overlayColor,
  type EditorPage,
  type Overlay,
  type PageMeta,
  type TextOverlay,
} from '@/lib/editor/types'
import { uid } from '@/lib/format'
import { inspectTextSpan } from '@/lib/pdf/content'
import { loadForEdit } from '@/lib/pdf/document'
import { CSS_FONT, normalizeText } from '@/lib/pdf/fonts'
import { layoutText } from '@/lib/pdf/text-layout'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

function clamp01(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function displaySize(meta: PageMeta, rotation: number): { width: number; height: number } {
  const total = (((meta.rotate + rotation) % 360) + 360) % 360
  return total % 180 === 0
    ? { width: meta.width, height: meta.height }
    : { width: meta.height, height: meta.width }
}

function Corner({ className }: { className: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute size-[7px] border border-foreground bg-background',
        className,
      )}
    />
  )
}

/** PDF에 그릴 줄과 똑같은 줄을 한 줄씩 그립니다. */
function TextBox({ overlay, scale }: { overlay: TextOverlay; scale: number }) {
  const family = overlay.family ?? 'sans'
  const measurer = useMeasurer(overlay.text, family, overlay.bold)
  const size = overlay.fontSize
  const lines = measurer
    ? layoutText(normalizeText(overlay.text), overlay.widthPt, (value) => measurer.widthOfTextAtSize(value, size))
    : overlay.text.split('\n')
  return (
    <div
      style={{
        fontFamily: CSS_FONT[family],
        fontSize: size * scale,
        lineHeight: TEXT_LINE_HEIGHT,
        fontWeight: overlay.bold ? 700 : 400,
        fontKerning: 'none',
        fontVariantLigatures: 'none',
        color: overlayColor(overlay),
      }}
    >
      {lines.map((line, index) => {
        const slack = measurer ? overlay.widthPt - measurer.widthOfTextAtSize(line, size) : 0
        const indent = overlay.align === 'center' ? slack / 2 : overlay.align === 'right' ? slack : 0
        return (
          <div key={index} className="whitespace-pre" style={{ paddingLeft: Math.max(0, indent * scale), marginRight: '-100%' }}>
            {line || ' '}
          </div>
        )
      })}
    </div>
  )
}

function OverlayItem({
  overlay,
  scale,
  pageSize,
  pageRef,
}: {
  overlay: Overlay
  scale: number
  /** 화면에 보이는 방향 기준 페이지 크기(pt) */
  pageSize: { width: number; height: number }
  pageRef: RefObject<HTMLDivElement | null>
}) {
  const selected = useEditorStore((state) => state.selectedId === overlay.id)
  const tool = useEditorStore((state) => state.tool)
  const selectOverlay = useEditorStore((state) => state.selectOverlay)
  const setActivePage = useEditorStore((state) => state.setActivePage)
  const pushHistory = useEditorStore((state) => state.pushHistory)
  const patchOverlay = useEditorStore((state) => state.patchOverlay)
  const requestTextFocus = useEditorStore((state) => state.requestTextFocus)

  const interactive = tool === 'select' || (tool === overlay.type && (overlay.type === 'redact' || overlay.type === 'mark'))
  const hasHeight = overlay.type === 'redact' || overlay.type === 'field'
  // 저장할 때와 같은 규칙으로 페이지 밖으로 나간 요소를 안으로 옮겨 보여 줍니다.
  const measurer = useMeasurer(overlay.type === 'text' ? overlay.text : '', overlay.type === 'text' ? overlay.family : 'sans', overlay.type === 'text' && overlay.bold)
  const boxCenter = placeInside(overlay, pageSize, measurer)
  const dragRef = useRef<{
    startX: number
    startY: number
    cx: number
    cy: number
    width: number
    height: number
    moved: boolean
  } | null>(null)
  const resizeRef = useRef<{ startX: number; startY: number; widthPt: number; heightPt: number; moved: boolean } | null>(null)

  const style: CSSProperties = {
    left: `${boxCenter.cx * 100}%`,
    top: `${boxCenter.cy * 100}%`,
    width: overlay.widthPt * scale,
    ...(hasHeight ? { height: overlay.heightPt * scale } : {}),
    transform: `translate(-50%, -50%)${overlay.turn ? ` rotate(${overlay.turn}deg)` : ''}`,
    pointerEvents: interactive ? 'auto' : 'none',
    touchAction: interactive ? 'none' : undefined,
  }

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive) return
    event.stopPropagation()
    selectOverlay(overlay.id)
    setActivePage(overlay.pageId)
    const rect = pageRef.current?.getBoundingClientRect()
    if (!rect) return
    dragRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      cx: boxCenter.cx,
      cy: boxCenter.cy,
      width: rect.width,
      height: rect.height,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const deltaX = event.clientX - drag.startX
    const deltaY = event.clientY - drag.startY
    if (!drag.moved) {
      if (Math.hypot(deltaX, deltaY) < 3) return
      pushHistory()
      drag.moved = true
    }
    patchOverlay(overlay.id, {
      cx: clamp01(drag.cx + deltaX / drag.width, 0.02, 0.98),
      cy: clamp01(drag.cy + deltaY / drag.height, 0.02, 0.98),
    })
  }

  const endDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const handleResizeDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation()
    event.preventDefault()
    resizeRef.current = { startX: event.clientX, startY: event.clientY, widthPt: overlay.widthPt, heightPt: hasHeight ? overlay.heightPt : 0, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handleResizeMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const resize = resizeRef.current
    if (!resize) return
    const deltaX = event.clientX - resize.startX
    const deltaY = event.clientY - resize.startY
    if (!resize.moved) {
      if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < 2) return
      pushHistory()
      resize.moved = true
    }
    const minimum = overlay.type === 'text' ? 24 : 8
    const rect = pageRef.current?.getBoundingClientRect()
    const limit = rect ? rect.width / Math.max(scale, 0.01) : 2000
    patchOverlay(overlay.id, {
      widthPt: clamp01(resize.widthPt + (deltaX * 2) / Math.max(scale, 0.01), minimum, limit),
      ...(hasHeight ? { heightPt: clamp01(resize.heightPt + (deltaY * 2) / Math.max(scale, 0.01), 6, limit * 2) } : {}),
    })
  }

  const endResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    resizeRef.current = null
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <div
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={
        overlay.type === 'text'
          ? tr("텍스트 요소: {0}", [overlay.text.slice(0, 40) || tr("빈 텍스트")])
          : overlay.type === 'signature'
            ? tr("서명 요소")
            : overlay.type === 'mark'
              ? tr("표시 요소")
              : overlay.type === 'redact'
                ? tr("개인정보 가림 영역")
                : tr("입력 칸: {0}", [overlay.name])
      }
      aria-pressed={interactive ? selected : undefined}
      data-overlay-id={overlay.id}
      className={cn(
        'absolute select-none outline-none',
        interactive && 'cursor-move focus-visible:ring-2 focus-visible:ring-foreground/60',
      )}
      style={style}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={(event) => {
        event.stopPropagation()
        if (overlay.type === 'text') requestTextFocus()
      }}
      onKeyDown={(event) => {
        if (!interactive) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          selectOverlay(overlay.id)
          if (overlay.type === 'text') requestTextFocus()
        }
      }}
    >
      
      {overlay.type === 'text' ? (
        <TextBox overlay={overlay} scale={scale} />
      ) : overlay.type === 'signature' ? (
        <img
          src={overlay.src}
          alt=""
          draggable={false}
          className="pointer-events-none block h-auto w-full select-none"
        />
      ) : overlay.type === 'mark' ? (
        <svg viewBox="0 0 24 24" className="block h-auto w-full overflow-visible" aria-hidden="true">
          <path
            d={MARK_PATH[overlay.shape].d}
            fill={MARK_PATH[overlay.shape].fill ? overlayColor(overlay) : 'none'}
            stroke={MARK_PATH[overlay.shape].fill ? 'none' : overlayColor(overlay)}
            strokeWidth={2.4}
          />
        </svg>
      ) : overlay.type === 'redact' ? (
        <div className="h-full w-full bg-black" />
      ) : (
        <div className="flex h-full w-full items-center overflow-hidden border border-foreground/60 bg-muted/70 px-1 text-[12px] text-muted-foreground">
          {overlay.kind === 'text' ? overlay.name : null}
        </div>
      )}

      {selected && interactive ? (
        <>
          
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[3px] border border-dashed border-foreground"
          />
          <Corner className="-left-[6px] -top-[6px]" />
          <Corner className="-right-[6px] -top-[6px]" />
          <Corner className="-bottom-[6px] -left-[6px]" />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-[24px] left-[-4px] whitespace-nowrap rounded-[2px] bg-foreground px-1.5 py-[3px] font-mono text-[12px] uppercase leading-none tracking-[0.08em] text-background"
          >
            
            {overlay.type === 'text'
              ? overlay.replaces ? tr("본문 수정") : tr("텍스트 · {0}pt", [Math.round(overlay.fontSize * 10) / 10])
              : overlay.type === 'signature' ? overlay.name || tr("서명")
              : overlay.type === 'mark' ? tr("표시")
              : overlay.type === 'redact' ? tr("가림") : tr("입력 칸")}
          </span>
          <button
            type="button"
            aria-label={tr("요소 크기 조절")}
            onPointerDown={handleResizeDown}
            onPointerMove={handleResizeMove}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            className="absolute -bottom-[11px] -right-[11px] flex size-[22px] cursor-nwse-resize touch-none items-center justify-center rounded-[2px] bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground/60"
          >
            
            <span className="block size-[9px] border border-foreground bg-background" />
          </button>
        </>
      ) : null}
    </div>
  )
}

/** 원본 본문 글자를 눌러 고치는 층 */
function TextEditLayer({
  pdfDoc, page, rotation, width, height, sourceBytes, canvasRef,
}: {
  pdfDoc: PDFDocumentProxy; page: EditorPage; rotation: number; width: number; height: number
  sourceBytes: Uint8Array; canvasRef: RefObject<HTMLCanvasElement | null>
}) {
  const { toast } = useToast()
  const [segments, setSegments] = useState<TextSegment[] | null>(null)
  const overlays = useEditorStore((state) => state.overlays)
  const addOverlay = useEditorStore((state) => state.addOverlay)
  const busyRef = useRef(false)

  useEffect(() => {
    let cancelled = false
    readSegments(pdfDoc, page.sourceIndex + 1, rotation).then(
      (value) => {
        if (!cancelled) setSegments(value)
      },
      () => {
        if (!cancelled) setSegments([])
      },
    )
    return () => {
      cancelled = true
    }
  }, [pdfDoc, page.sourceIndex, rotation])

  const taken = replacedKeys(overlays, page.id)

  const pick = async (segment: TextSegment) => {
    if (busyRef.current) return
    busyRef.current = true
    try {
      const doc = await loadForEdit(sourceBytes)
      const style = inspectTextSpan(doc, doc.getPage(page.sourceIndex), segment.span)
      if (!style) {
        toast({
          title: tr("이 글자는 직접 고칠 수 없습니다"),
          description: tr("특수한 방식으로 저장된 글자입니다. 텍스트 도구로 위에 새 글자를 넣을 수 있습니다."),
          tone: 'error',
        })
        return
      }
      addOverlay(await toReplacement(segment, style, page, { width, height }, sampleBackground(canvasRef.current, segment.box)), true)
    } catch (error) {
      toast({ title: tr("글자를 읽지 못했습니다"), description: error instanceof Error ? error.message : undefined, tone: 'error' })
    } finally {
      busyRef.current = false
    }
  }

  if (segments?.length === 0) {
    return (
      <p className="absolute inset-x-3 top-3 z-10 rounded-[3px] bg-foreground px-3 py-2 text-xs text-background">
        {tr("이 페이지에는 고칠 수 있는 글자가 없습니다. 스캔 문서라면 먼저 문자 인식(OCR)을 실행하거나 텍스트를 새로 넣어 주세요.")}
      </p>
    )
  }
  return (
    <>
      {segments?.map((segment, index) =>
        taken.has(segmentKey(segment.span)) ? null : (
          <button
            key={index}
            type="button"
            data-segment={segment.text}
            aria-label={tr("본문 글자 고치기: {0}", [segment.text.slice(0, 40)])}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => void pick(segment)}
            className="absolute cursor-text border border-dashed border-foreground/25 transition-colors hover:border-solid hover:border-foreground hover:bg-foreground/10 focus-visible:border-foreground focus-visible:bg-foreground/10 focus-visible:outline-none"
            style={{ left: `${segment.box.left * 100}%`, top: `${segment.box.top * 100}%`, width: `${segment.box.width * 100}%`, height: `${segment.box.height * 100}%` }}
          />
        ),
      )}
    </>
  )
}

function EditorPageView({
  sourceBytes,
  pdfDoc,
  page,
  position,
  meta,
  displayWidth,
}: {
  sourceBytes: Uint8Array
  pdfDoc: PDFDocumentProxy
  page: EditorPage
  /** 현재 순서(1부터). 순서를 바꾸면 원본 페이지 번호와 다를 수 있습니다. */
  position: number
  meta: PageMeta
  displayWidth: number
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const drawRef = useRef<{ x: number; y: number } | null>(null)
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const addOverlay = useEditorStore((state) => state.addOverlay)
  const pageRef = useRef<HTMLDivElement>(null)
  const placedTextRef = useRef(false)
  const requestTextFocus = useEditorStore((state) => state.requestTextFocus)
  const overlays = useEditorStore((state) => state.overlays)
  const tool = useEditorStore((state) => state.tool)
  const pendingSignature = useEditorStore((state) => state.pendingSignature)
  const setActivePage = useEditorStore((state) => state.setActivePage)
  const selectOverlay = useEditorStore((state) => state.selectOverlay)
  const addTextOverlay = useEditorStore((state) => state.addTextOverlay)
  const addSignatureOverlay = useEditorStore((state) => state.addSignatureOverlay)

  const size = displaySize(meta, page.rotation)
  const scale = displayWidth / size.width
  const displayHeight = size.height * scale
  const displayRotation = (((meta.rotate + page.rotation) % 360) + 360) % 360
  const pageOverlays = overlays.filter((overlay) => overlay.pageId === page.id)
  const drawing = tool === 'redact' || tool === 'field-text'
  const placing = tool === 'text' || tool === 'mark' || tool === 'field-check' || drawing || (tool === 'signature' && pendingSignature !== null)

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    setActivePage(page.id)
    if (placing) {
      const rect = pageRef.current?.getBoundingClientRect()
      if (!rect) return
      const cx = clamp01((event.clientX - rect.left) / rect.width, 0.005, 0.995)
      const cy = clamp01((event.clientY - rect.top) / rect.height, 0.005, 0.995)
      if (drawing) {
        drawRef.current = { x: cx, y: cy }
        event.currentTarget.setPointerCapture(event.pointerId)
        return
      }
      if (tool === 'mark') {
        addOverlay({ id: uid('ov'), type: 'mark', pageId: page.id, cx, cy, widthPt: 14, shape: 'check', color: 'ink' })
        return
      }
      if (tool === 'field-check') {
        addOverlay({ id: uid('ov'), type: 'field', kind: 'check', pageId: page.id, cx, cy, widthPt: 14, heightPt: 14, name: tr("체크") })
        return
      }
      if (tool === 'text') {
        placedTextRef.current = true
        addTextOverlay({ pageId: page.id, cx, cy })
      } else if (pendingSignature) {
        addSignatureOverlay({ pageId: page.id, cx, cy, signature: pendingSignature })
      }
      return
    }
    if (tool === 'select') selectOverlay(null)
  }

  const pointAt = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = pageRef.current!.getBoundingClientRect()
    return { x: clamp01((event.clientX - rect.left) / rect.width, 0, 1), y: clamp01((event.clientY - rect.top) / rect.height, 0, 1) }
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = drawRef.current
    if (!start) return
    const now = pointAt(event)
    setDraft({ x: Math.min(start.x, now.x), y: Math.min(start.y, now.y), w: Math.abs(now.x - start.x), h: Math.abs(now.y - start.y) })
  }

  const handlePointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = drawRef.current
    drawRef.current = null
    setDraft(null)
    if (!start) return
    const now = pointAt(event)
    const dragged = Math.abs(now.x - start.x) * size.width > 6 && Math.abs(now.y - start.y) * size.height > 4
    const widthPt = dragged ? Math.abs(now.x - start.x) * size.width : 160
    const heightPt = dragged ? Math.abs(now.y - start.y) * size.height : 22
    const center = dragged ? { cx: (now.x + start.x) / 2, cy: (now.y + start.y) / 2 } : { cx: start.x, cy: start.y }
    if (tool === 'redact') addOverlay({ id: uid('ov'), type: 'redact', pageId: page.id, ...center, widthPt, heightPt })
    else if (tool === 'field-text') addOverlay({ id: uid('ov'), type: 'field', kind: 'text', pageId: page.id, ...center, widthPt, heightPt, name: tr("입력 칸") })
  }

  return (
    <div
      ref={pageRef}
      id={`editor-page-${page.id}`}
      data-page-id={page.id}
      data-compact
      role="group"
      data-width-pt={size.width}
      aria-label={tr("페이지 {0}", [position])}
      className={cn(
        'relative shrink-0 bg-background sheet-shadow',
        placing && 'cursor-crosshair',
        drawing && 'touch-none',
      )}
      style={{ width: displayWidth, height: displayHeight }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        drawRef.current = null
        setDraft(null)
      }}
      onClick={() => {
        // 누르는 동작이 끝나면 브라우저가 포커스를 옮기므로, 그 뒤에 입력칸으로 포커스를 돌립니다.
        if (!placedTextRef.current) return
        placedTextRef.current = false
        requestTextFocus()
      }}
    >
      
      {page.blank ? null : (
        <PdfThumbnail
          document={pdfDoc}
          pageNumber={page.sourceIndex + 1}
          width={displayWidth}
          rotation={displayRotation}
          className="absolute inset-0 bg-background"
          onRendered={(canvas) => {
            canvasRef.current = canvas
          }}
        />
      )}
      {pageOverlays.map((overlay) =>
        overlay.type === 'text' && overlay.replaces ? (
          <div
            key={`cover-${overlay.id}`}
            aria-hidden="true"
            className="pointer-events-none absolute"
            style={{
              left: `${overlay.replaces.cover.left * 100}%`, top: `${overlay.replaces.cover.top * 100}%`,
              width: `${overlay.replaces.cover.width * 100}%`, height: `${overlay.replaces.cover.height * 100}%`, backgroundColor: overlay.replaces.cover.color,
            }}
          />
        ) : null,
      )}
      {page.blank || tool !== 'select' ? null : <EditorFormLayer pdfDoc={pdfDoc} page={page} rotation={displayRotation} scale={scale} />}
      {tool === 'edit-text' && !page.blank ? (
        <TextEditLayer pdfDoc={pdfDoc} page={page} rotation={displayRotation} width={size.width} height={size.height} sourceBytes={sourceBytes} canvasRef={canvasRef} />
      ) : null}
      {pageOverlays.map((overlay) => (
        <OverlayItem
          key={overlay.id}
          overlay={overlay}
          scale={scale}
          pageSize={size}
          pageRef={pageRef}
        />
      ))}
      {placing ? (
        <div className="pointer-events-none absolute inset-0 bg-foreground/[0.035]" />
      ) : null}
      {draft ? (
        <div
          aria-hidden="true"
          className={cn('pointer-events-none absolute border border-foreground', tool === 'redact' ? 'bg-black/70' : 'bg-muted/70')}
          style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%`, width: `${draft.w * 100}%`, height: `${draft.h * 100}%` }}
        />
      ) : null}
    </div>
  )
}

export function EditorCanvas({
  sourceBytes,
  pdfDoc,
  pageMeta,
}: {
  sourceBytes: Uint8Array
  pdfDoc: PDFDocumentProxy
  pageMeta: Record<number, PageMeta>
}) {
  const [measureRef, width] = useElementWidth<HTMLDivElement>()
  const pages = useEditorStore((state) => state.pages)
  const zoom = useEditorStore((state) => state.zoom)
  const baseWidth = width > 0 ? Math.min(width, 840) : 0
  const displayWidth = Math.round(baseWidth * zoom)

  return (
    <div id="editor-canvas-viewport" tabIndex={0} role="region" aria-label={tr("문서 화면")} className="focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring scroll-slim min-h-0 flex-1 overflow-auto scroll-pt-6 bg-[var(--desk)]">
      
      <div className="flex min-h-full w-full flex-col items-center px-3 py-5 sm:px-8 sm:py-8">
        
        <div id="editor-canvas-measure" ref={measureRef} className="flex w-full flex-col items-center gap-6">
          
          {displayWidth > 0
            ? pages.map((page, index) => {
                const meta: PageMeta | undefined = page.blank ? { ...page.blank, rotate: 0 } : pageMeta[page.sourceIndex]
                if (!meta) return null
                return (
                  <EditorPageView
                    key={page.id}
                    sourceBytes={sourceBytes}
                    pdfDoc={pdfDoc}
                    page={page}
                    position={index + 1}
                    meta={meta}
                    displayWidth={displayWidth}
                  />
                )
              })
            : null}
        </div>
      </div>
    </div>
  )
}
