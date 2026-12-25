'use client'

import { useEffect, useRef, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { renderPdfPage } from '@/lib/pdf/pdfjs'
import { cn } from '@/lib/utils'

export function PdfThumbnail({
  document,
  pageNumber,
  width,
  rotation,
  className,
}: {
  document: PDFDocumentProxy
  pageNumber: number
  width: number
  /** Absolute rotation in degrees. Defaults to the page's own rotation. */
  rotation?: number
  className?: string
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [aspect, setAspect] = useState(210 / 297)
  const [ready, setReady] = useState(false)
  const [near, setNear] = useState(false)

  // 화면 근처에 있는 페이지만 그려 쪽수가 많은 문서도 메모리를 넘기지 않게 합니다.
  useEffect(() => {
    const element = wrapRef.current
    if (!element) return
    const observer = new IntersectionObserver(
      (entries) => setNear(entries[entries.length - 1].isIntersecting),
      // scrollMargin은 스크롤 상자 안에서도 미리 그리게 합니다(지원하지 않는 브라우저는 무시).
      { rootMargin: '1200px 600px', scrollMargin: '1200px 600px' } as IntersectionObserverInit,
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (width <= 0) return
    if (!near) {
      const canvas = canvasRef.current
      if (canvas) {
        canvas.width = 0
        canvas.height = 0
      }
      setReady(false)
      return
    }
    const controller = new AbortController()
    ;(async () => {
      try {
        const page = await document.getPage(pageNumber)
        const canvas = canvasRef.current
        if (controller.signal.aborted || !canvas) return
        const result = await renderPdfPage(page, canvas, {
          width,
          rotation,
          maxPixelRatio: 2,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setAspect(result.cssWidth / Math.max(result.cssHeight, 1))
        setReady(true)
      } catch (error) {
        if (!controller.signal.aborted) console.error('[DOITGO] thumbnail render failed', error)
      }
    })()
    return () => controller.abort()
  }, [document, pageNumber, width, rotation, near])

  return (
    <div
      ref={wrapRef}
      className={cn('relative overflow-hidden bg-background', className)}
      style={{ width, aspectRatio: String(aspect) }}
    >
      {!ready ? <div className="absolute inset-0 animate-pulse bg-muted" /> : null}
      <canvas ref={canvasRef} className="block max-w-none" aria-hidden="true" />
    </div>
  )
}
