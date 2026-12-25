'use client'

import { useEffect, useState } from 'react'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { LoaderCircle } from 'lucide-react'
import { PdfThumbnail } from '@/components/pdf/pdf-thumbnail'
import { useElementWidth } from '@/hooks/use-element-width'
import { describePdfError, destroyPdfDocument, loadPdfDocument } from '@/lib/pdf/pdfjs'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

export function PdfPreview({
  bytes,
  maxWidth = 720,
  className,
  label = tr("문서 미리보기"),
}: {
  bytes: Uint8Array | null | undefined
  maxWidth?: number
  className?: string
  label?: string
}) {
  const [containerRef, width] = useElementWidth<HTMLDivElement>()
  const [document, setDocument] = useState<PDFDocumentProxy | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let cancelled = false
    let loaded: PDFDocumentProxy | null = null
    if (!bytes) {
      setDocument(null)
      setError(null)
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    loadPdfDocument(bytes)
      .then((doc) => {
        if (cancelled) {
          void destroyPdfDocument(doc)
          return
        }
        loaded = doc
        setDocument(doc)
        setLoading(false)
      })
      .catch((cause) => {
        if (cancelled) return
        setError(describePdfError(cause))
        setLoading(false)
      })
    return () => {
      cancelled = true
      if (loaded) void destroyPdfDocument(loaded)
    }
  }, [bytes])

  const pageWidth = width > 0 ? Math.min(width, maxWidth) : 0

  return (
    <div ref={containerRef} className={cn('w-full', className)}>
      
      {loading && !document ? (
        <div className="flex aspect-[210/297] w-full items-center justify-center rounded-[3px] border border-border bg-background">
          
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            
            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />{tr("미리보기를 준비하는 중")}</span>
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="flex aspect-[210/297] w-full items-center justify-center rounded-[3px] border border-dashed border-border bg-background px-6 text-center text-sm text-muted-foreground"
        >
          
          {error}
        </div>
      ) : null}

      {document && !error ? (
        <div
          role="group"
          aria-label={tr("{0} · {1}페이지", [label, document.numPages])}
          className="flex flex-col items-center gap-5"
        >
          
          {Array.from({ length: document.numPages }, (_, index) => (
            <div
              key={index}
              className="relative overflow-hidden bg-background sheet-shadow"
              style={{ width: pageWidth || '100%' }}
            >
              
              {pageWidth > 0 ? (
                <PdfThumbnail
                  document={document}
                  pageNumber={index + 1}
                  width={pageWidth}
                  className="bg-background"
                />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
