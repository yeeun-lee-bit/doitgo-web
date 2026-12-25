'use client'

import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { renderPdfPage } from '@/lib/pdf/pdfjs'
import { releaseCanvas } from '@/lib/pdf/render'
import { cn } from '@/lib/utils'

/** 화면 근처에 있는 페이지만 그리고, 멀어지면 메모리를 비웁니다. 수백 쪽 문서도 열 수 있습니다. */
export function PdfThumbnail({
  document,
  pageNumber,
  width,
  rotation,
  className,
  onRendered,
}: {
  document: PDFDocumentProxy
  pageNumber: number
  width: number
  /** Absolute rotation in degrees. Defaults to the page's own rotation. */
  rotation?: number
  className?: string
  onRendered?: (canvas: HTMLCanvasElement) => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const renderedRef = useRef(onRendered)
  renderedRef.current = onRendered
  const [aspect, setAspect] = useState(210 / 297)
  const [ready, setReady] = useState(false)
  const [near, setNear] = useState(false)

  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const observer = new IntersectionObserver((entries) => setNear(entries.some((entry) => entry.isIntersecting)), { rootMargin: '1200px 600px', scrollMargin: '1200px 600px' } as IntersectionObserverInit)
    observer.observe(root)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (near) return
    const canvas = canvasRef.current
    if (canvas) releaseCanvas(canvas)
    setReady(false)
  }, [near])

  useEffect(() => {
    if (width <= 0 || !near) return
    const controller = new AbortController()
    ;(async () => {
      try {
        const page = await document.getPage(pageNumber)
        const canvas = canvasRef.current
        if (controller.signal.aborted || !canvas) return
        const result = await renderPdfPage(page, canvas, { width, rotation, maxPixelRatio: 2, signal: controller.signal })
        if (controller.signal.aborted) return
        setAspect(result.cssWidth / Math.max(result.cssHeight, 1))
        setReady(true)
        renderedRef.current?.(canvas)
      } catch (error) {
        if (!controller.signal.aborted) console.error('[DOITGO] page render failed', error)
      }
    })()
    return () => controller.abort()
  }, [document, pageNumber, width, rotation, near])

  return (
    <div
      ref={rootRef}
      className={cn('relative overflow-hidden bg-background', className)}
      style={{ width, aspectRatio: String(aspect) }}
    >
      <canvas ref={canvasRef} className="block max-w-none" aria-hidden="true" />
      {!ready ? <div className="absolute inset-0 animate-pulse bg-muted" /> : null}
    </div>
  )
}
