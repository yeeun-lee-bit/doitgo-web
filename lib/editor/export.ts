import type { PDFDocumentProxy } from 'pdfjs-dist'
import { exportEditedPdf, hasDecor } from '@/lib/pdf/edit'
import { toViewRect } from '@/lib/pdf/pdfjs'
import { applyRedactions } from '@/lib/pdf/redact'
import { verifyPdf, type AllowedArea, type ExpectedPage, type VerifyReport } from '@/lib/pdf/verify'
import type { EditorSnapshot, PageMeta } from './types'

export type EditedOutput = { bytes: Uint8Array; pageCount: number; report: VerifyReport }

/** 내보내고, 다시 열어 원본과 비교한 결과를 함께 돌려줍니다. */
export async function exportAndVerify(
  source: Uint8Array, view: PDFDocumentProxy, meta: Record<number, PageMeta>, state: EditorSnapshot,
): Promise<EditedOutput> {
  const { pages, overlays, formValues = {}, decor } = state
  const edited = await exportEditedPdf({ source, pages, overlays, formValues, decor })
  const areas = pages.flatMap((page, pageIndex) =>
    overlays.flatMap((overlay) =>
      overlay.type === 'redact' && overlay.pageId === page.id ? [{ pageIndex, cx: overlay.cx, cy: overlay.cy, widthPt: overlay.widthPt, heightPt: overlay.heightPt }] : [],
    ),
  )
  const bytes = await applyRedactions(edited.bytes, areas)

  const expected: ExpectedPage[] = []
  for (const page of pages) {
    const size = page.blank ? { ...page.blank, rotate: 0 } : meta[page.sourceIndex]
    const rotation = (size.rotate + page.rotation) % 360
    const [width, height] = rotation % 180 === 0 ? [size.width, size.height] : [size.height, size.width]
    const own = overlays.filter((overlay) => overlay.pageId === page.id)
    const allowed: AllowedArea[] = own.flatMap((overlay): AllowedArea[] => {
      const lines = overlay.type === 'text' ? overlay.text.split('\n').reduce((sum, line) => sum + 1 + Math.floor((line.length * overlay.fontSize) / overlay.widthPt), 0) : 0
      const tall =
        overlay.type === 'text' ? lines * overlay.fontSize * 1.35 : overlay.type === 'signature' ? overlay.widthPt / Math.max(overlay.aspect, 0.05) : overlay.type === 'mark' ? overlay.widthPt : overlay.heightPt
      const [w, h] = (overlay.turn ?? 0) % 180 === 0 ? [overlay.widthPt, tall] : [tall, overlay.widthPt]
      const area = { left: overlay.cx - w / 2 / width, right: overlay.cx + w / 2 / width, top: overlay.cy - h / 2 / height, bottom: overlay.cy + h / 2 / height }
      if (overlay.type !== 'text' || !overlay.replaces) return [area]
      const { cover } = overlay.replaces
      return [area, { left: cover.left, top: cover.top, right: cover.left + cover.width, bottom: cover.top + cover.height }]
    })
    if (!page.blank && Object.keys(formValues).length > 0) {
      const proxy = await view.getPage(page.sourceIndex + 1)
      const viewport = proxy.getViewport({ scale: 1, rotation })
      for (const item of await proxy.getAnnotations()) {
        if (item.subtype !== 'Widget' || !(item.fieldName in formValues)) continue
        const [x0, y0, x1, y1] = toViewRect(viewport, item.rect)
        allowed.push({ left: x0 / width, right: x1 / width, top: y0 / height, bottom: y1 / height })
      }
    }
    const added = own.flatMap((overlay) => (overlay.type === 'text' ? overlay.text.split('\n') : []))
    if (hasDecor(decor)) {
      allowed.push({ left: 0, right: 1, top: 0, bottom: 60 / height }, { left: 0, right: 1, top: 1 - 60 / height, bottom: 1 })
      added.push(decor.header, decor.footer, decor.watermark)
    }
    expected.push({
      sourceIndex: page.blank ? null : page.sourceIndex, rotation: page.rotation, width, height, allowed,
      added: added.filter((line) => line.trim()),
      removed: own.flatMap((overlay) => (overlay.type === 'text' && overlay.replaces ? [overlay.replaces.text] : [])),
      redacted: own.some((overlay) => overlay.type === 'redact'),
    })
  }
  const report = await verifyPdf(source, bytes, expected, { watermark: hasDecor(decor) && decor.watermark.trim() !== '' })
  return { bytes, pageCount: edited.pageCount, report }
}
