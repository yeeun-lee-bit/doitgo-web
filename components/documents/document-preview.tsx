'use client'

import { useEffect, useRef, useState } from 'react'
import type { HwpDocument } from '@rhwp/core'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { LoaderCircle } from 'lucide-react'
import { PdfThumbnail } from '@/components/pdf/pdf-thumbnail'
import { blocksToText } from '@/lib/convert/blocks'
import { parseDocx } from '@/lib/convert/docx'
import { detectSource } from '@/lib/convert/source'
import { parsePptx } from '@/lib/convert/pptx'
import { decodeText, parseXlsx, sheetToTable } from '@/lib/convert/sheet'
import { HwpPasswordNeeded, openHwp } from '@/lib/hwp/engine'
import { destroyPdfDocument, loadPdfDocument } from '@/lib/pdf/pdfjs'
import type { StoredDocument } from '@/lib/types'
import { tr } from '@/lib/i18n'

const MAX_TEXT = 60_000

type Content =
  | { type: 'pdf'; doc: PDFDocumentProxy }
  | { type: 'hwp'; doc: HwpDocument; pages: number }
  | { type: 'text'; text: string; note: string }
  | { type: 'image'; url: string }

function HwpSheet({ doc, index, width }: { doc: HwpDocument; index: number; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const info = JSON.parse(doc.getPageInfo(index)) as { width: number; height: number }
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    doc.renderPageToCanvas(index, canvas, (width / info.width) * ratio)
    canvas.style.width = `${width}px`
    canvas.style.height = `${(info.height * width) / info.width}px`
  }, [doc, index, width])
  return <canvas ref={ref} className="bg-white" role="img" aria-label={tr("{0}쪽", [index + 1])} />
}

/** 저장된 문서를 바꾸지 않고 내용만 보여 줍니다. */
export function DocumentPreview({ document: item }: { document: StoredDocument }) {
  const rootRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [content, setContent] = useState<Content | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const room = rootRef.current?.clientWidth ?? 320
    setWidth(Math.min(620, Math.max(200, room - 32)))
  }, [])

  useEffect(() => {
    let closed = false
    let dispose = () => {}
    setContent(null)
    setError(null)
    ;(async () => {
      if (item.mime.startsWith('image/')) {
        const url = URL.createObjectURL(item.blob)
        dispose = () => URL.revokeObjectURL(url)
        if (closed) dispose()
        else setContent({ type: 'image', url })
        return
      }
      const bytes = new Uint8Array(await item.blob.arrayBuffer())
      const source = detectSource(item.name, bytes)
      let next: Content
      if (source === 'pdf') {
        const doc = await loadPdfDocument(bytes)
        dispose = () => void destroyPdfDocument(doc)
        next = { type: 'pdf', doc }
      } else if (source === 'hwp' || source === 'hwpx') {
        const doc = await openHwp(bytes)
        dispose = () => doc.free()
        next = { type: 'hwp', doc, pages: doc.pageCount() }
      } else if (source) {
        const text =
          source === 'docx' ? blocksToText(parseDocx(bytes).blocks)
          : source === 'pptx' ? blocksToText(parsePptx(bytes).blocks)
          : source === 'xlsx' ? parseXlsx(bytes).sheets.map((sheet) => `[${sheet.name}]\n${blocksToText([sheetToTable(sheet)])}`).join('\n\n')
          : decodeText(bytes).text
        next = { type: 'text', text: text.slice(0, MAX_TEXT), note: text.length > MAX_TEXT ? tr("앞부분만 표시합니다.") : tr("글 내용만 표시합니다. 원래 모양은 해당 프로그램에서 확인하세요.") }
      } else throw new Error(tr("미리보기를 지원하지 않는 형식입니다."))
      if (closed) dispose()
      else setContent(next)
    })().catch((cause: unknown) => {
      if (!closed) setError(cause instanceof HwpPasswordNeeded ? tr("비밀번호가 걸린 문서입니다. 편집 화면에서 열어 주세요.") : cause instanceof Error ? cause.message : tr("미리보기를 만들지 못했습니다."))
    })
    return () => {
      closed = true
      dispose()
    }
  }, [item])

  return (
    <div ref={rootRef} className="scroll-slim max-h-[65dvh] overflow-auto rounded-[3px] bg-[var(--desk)] p-4">
      {error ? <p role="alert" className="py-10 text-center text-[14px] text-muted-foreground">{error}</p> : null}
      {!content && !error ? <p role="status" className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground"><LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" />{tr("문서를 불러오는 중…")}</p> : null}
      <div className="flex flex-col items-center gap-4">
        {content?.type === 'pdf' && width > 0 ? Array.from({ length: content.doc.numPages }, (_, index) => <PdfThumbnail key={index} document={content.doc} pageNumber={index + 1} width={width} className="sheet-shadow" />) : null}
        {content?.type === 'hwp' && width > 0 ? Array.from({ length: Math.min(20, content.pages) }, (_, index) => <HwpSheet key={index} doc={content.doc} index={index} width={width} />) : null}
        {content?.type === 'hwp' && content.pages > 20 ? <p className="text-xs text-muted-foreground">{tr("앞 20쪽만 표시합니다. 전체는 편집 화면에서 볼 수 있습니다.")}</p> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {content?.type === 'image' ? <img src={content.url} alt={item.name} className="max-w-full" /> : null}
      </div>
      {content?.type === 'text' ? (
        <>
          <p className="mb-2 text-[12px] text-muted-foreground">{content.note}</p>
          <pre className="whitespace-pre-wrap break-words bg-background p-4 font-sans text-[14px] leading-relaxed">{content.text || tr("글자가 없습니다.")}</pre>
        </>
      ) : null}
    </div>
  )
}
