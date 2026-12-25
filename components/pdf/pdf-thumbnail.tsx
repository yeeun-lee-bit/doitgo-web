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
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [aspect, setAspect] = useState(210 / 297)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let cancelled = false
    setReady(false)
    if (width <= 0) return
    ;(async () => {
      try {
        const page = await document.getPage(pageNumber)
        if (cancelled) return
        const canvas = canvasRef.current
        if (!canvas) return
        const result = await renderPdfPage(page, canvas, {
          width,
          rotation,
          maxPixelRatio: 2,
        })
        if (cancelled) return
        setAspect(result.cssWidth / Math.max(result.cssHeight, 1))
        setReady(true)
      } catch (error) {
        if (!cancelled) console.error('[PAPERLY] thumbnail render failed', error)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [document, pageNumber, width, rotation])

  return (
    <div
      className={cn('relative overflow-hidden bg-background', className)}
      style={{ width, aspectRatio: String(aspect) }}
    >
      {!ready ? <div className="absolute inset-0 animate-pulse bg-muted" /> : null}
      <canvas ref={canvasRef} className="block max-w-none" aria-hidden="true" />
    </div>
  )
}
