'use client'

import { useRef, type CSSProperties, type RefObject } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { PdfThumbnail } from '@/components/pdf/pdf-thumbnail'
import { useElementWidth } from '@/hooks/use-element-width'
import { useTextMetrics } from '@/hooks/use-text-metrics'
import { layoutImage, layoutText, TEXT_LINE_HEIGHT } from '@/lib/editor/layout'
import { useEditorStore } from '@/lib/editor/store'
import {
  TEXT_COLOR_VALUE,
  type EditorPage,
  type Overlay,
  type PageMeta,
} from '@/lib/editor/types'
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

  const metrics = useTextMetrics(
    overlay.type === 'text' && overlay.bold ? 'bold' : 'regular',
    overlay.type === 'text' ? overlay.text : '',
  )
  const textLayout =
    overlay.type === 'text' && metrics ? layoutText(overlay, metrics, pageSize) : null
  const box = overlay.type === 'text' ? textLayout : layoutImage(overlay, pageSize)
  const boxCenter = box
    ? {
        cx: (box.left + box.width / 2) / pageSize.width,
        cy: (box.top + box.height / 2) / pageSize.height,
      }
    : { cx: overlay.cx, cy: overlay.cy }

  const interactive = tool === 'select'
  const dragRef = useRef<{
    startX: number
    startY: number
    cx: number
    cy: number
    width: number
    height: number
    moved: boolean
  } | null>(null)
  const resizeRef = useRef<{ startX: number; widthPt: number; moved: boolean } | null>(null)

  const style: CSSProperties = {
    left: `${boxCenter.cx * 100}%`,
    top: `${boxCenter.cy * 100}%`,
    width: (box?.width ?? overlay.widthPt) * scale,
    transform: 'translate(-50%, -50%)',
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
    resizeRef.current = { startX: event.clientX, widthPt: overlay.widthPt, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const handleResizeMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const resize = resizeRef.current
    if (!resize) return
    const deltaX = event.clientX - resize.startX
    if (!resize.moved) {
      if (Math.abs(deltaX) < 2) return
      pushHistory()
      resize.moved = true
    }
    const minimum = overlay.type === 'text' ? 60 : 36
    patchOverlay(overlay.id, {
      widthPt: clamp01(resize.widthPt + (deltaX * 2) / Math.max(scale, 0.01), minimum, 560),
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
          : tr("서명 요소")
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
        <div
          className={textLayout ? 'whitespace-pre' : 'whitespace-pre-wrap break-words'}
          style={{
            fontSize: overlay.fontSize * scale,
            lineHeight: TEXT_LINE_HEIGHT,
            // PDF에는 자간 보정과 글자 대체를 쓰지 않으므로 화면에서도 끕니다.
            fontKerning: 'none',
            fontFeatureSettings: '"calt" 0, "liga" 0, "clig" 0, "ccmp" 0',
            fontWeight: overlay.bold ? 700 : 400,
            color: TEXT_COLOR_VALUE[overlay.color],
            textAlign: overlay.align,
          }}
        >
          
          {textLayout
            ? textLayout.lines.map((line, index) => (
                <div key={index} style={{ textAlign: 'left', paddingLeft: line.x * scale }}>
                  {line.text || ' '}
                </div>
              ))
            : overlay.text || ' '}
        </div>
      ) : (
        <img
          src={overlay.src}
          alt=""
          draggable={false}
          className="pointer-events-none block h-auto w-full select-none"
        />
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
            className="pointer-events-none absolute -top-[24px] left-[-4px] whitespace-nowrap rounded-[2px] bg-foreground px-1.5 py-[3px] font-mono text-[9px] uppercase leading-none tracking-[0.08em] text-background"
          >
            
            {overlay.type === 'text' ? tr("텍스트 · {0}pt", [overlay.fontSize]) : overlay.name || tr("서명")}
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

function EditorPageView({
  pdfDoc,
  page,
  position,
  meta,
  displayWidth,
}: {
  pdfDoc: PDFDocumentProxy
  page: EditorPage
  /** 현재 순서(1부터). 순서를 바꾸면 원본 페이지 번호와 다를 수 있습니다. */
  position: number
  meta: PageMeta
  displayWidth: number
}) {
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
  const placing = tool === 'text' || (tool === 'signature' && pendingSignature !== null)

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    setActivePage(page.id)
    if (placing) {
      const rect = pageRef.current?.getBoundingClientRect()
      if (!rect) return
      const cx = clamp01((event.clientX - rect.left) / rect.width, 0.04, 0.96)
      const cy = clamp01((event.clientY - rect.top) / rect.height, 0.04, 0.96)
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

  return (
    <div
      ref={pageRef}
      id={`editor-page-${page.id}`}
      data-page-id={page.id}
      aria-label={tr("페이지 {0}", [position])}
      className={cn(
        'relative shrink-0 bg-background sheet-shadow',
        placing && 'cursor-crosshair',
      )}
      style={{ width: displayWidth, height: displayHeight }}
      onPointerDown={handlePointerDown}
      onClick={() => {
        // 누르는 동작이 끝나면 브라우저가 포커스를 옮기므로, 그 뒤에 입력칸으로 포커스를 돌립니다.
        if (!placedTextRef.current) return
        placedTextRef.current = false
        requestTextFocus()
      }}
    >
      
      <PdfThumbnail
        document={pdfDoc}
        pageNumber={page.sourceIndex + 1}
        width={displayWidth}
        rotation={displayRotation}
        className="absolute inset-0 bg-background"
      />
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
    </div>
  )
}

export function EditorCanvas({
  pdfDoc,
  pageMeta,
}: {
  pdfDoc: PDFDocumentProxy
  pageMeta: Record<number, PageMeta>
}) {
  const [measureRef, width] = useElementWidth<HTMLDivElement>()
  const pages = useEditorStore((state) => state.pages)
  const zoom = useEditorStore((state) => state.zoom)
  const baseWidth = width > 0 ? Math.min(width, 840) : 0
  const displayWidth = Math.round(baseWidth * zoom)

  return (
    <div id="editor-canvas-viewport" className="scroll-slim min-h-0 flex-1 overflow-auto scroll-pt-6 bg-[var(--desk)]">
      
      <div className="flex min-h-full w-full flex-col items-center px-3 py-5 sm:px-8 sm:py-8">
        
        <div id="editor-canvas-measure" ref={measureRef} className="flex w-full flex-col items-center gap-6">
          
          {displayWidth > 0
            ? pages.map((page, index) => {
                const meta = pageMeta[page.sourceIndex]
                if (!meta) return null
                return (
                  <EditorPageView
                    key={page.id}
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
