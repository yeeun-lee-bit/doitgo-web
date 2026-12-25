import { PDFName } from 'pdf-lib'
import { displaySize, getPageBox, loadForEdit, pruneFields, removeUnusedObjects, stampEdited, widgetRefs } from './document'
import { drawInDisplaySpace } from './edit'
import { destroyPdfDocument, loadPdfDocument } from './pdfjs'
import { canvasToBytes, releaseCanvas, renderPage } from './render'

export type RedactArea = { pageIndex: number; cx: number; cy: number; widthPt: number; heightPt: number }

const DPI = 200

/**
 * 가린 페이지를 이미지로 다시 만들어 원래 글자·이미지·주석을 파일에서 없앱니다.
 * 검은 칸을 덮기만 하면 아래 글자를 복사할 수 있으므로 그 방식은 쓰지 않습니다.
 */
export async function applyRedactions(bytes: Uint8Array, areas: RedactArea[]): Promise<Uint8Array> {
  if (areas.length === 0) return bytes
  const doc = await loadForEdit(bytes)
  const view = await loadPdfDocument(bytes)
  try {
    for (const pageIndex of new Set(areas.map((area) => area.pageIndex))) {
      const page = doc.getPage(pageIndex)
      const box = getPageBox(page)
      const size = displaySize(box)
      const { canvas, context, scale } = await renderPage(view, pageIndex + 1, { scale: DPI / 72 })
      context.fillStyle = '#000000'
      for (const area of areas.filter((item) => item.pageIndex === pageIndex)) {
        context.fillRect(
          Math.floor((area.cx * size.width - area.widthPt / 2) * scale),
          Math.floor((area.cy * size.height - area.heightPt / 2) * scale),
          Math.ceil(area.widthPt * scale) + 1,
          Math.ceil(area.heightPt * scale) + 1,
        )
      }
      const image = await doc.embedJpg(await canvasToBytes(canvas, 'image/jpeg', 0.92))
      releaseCanvas(canvas)
      pruneFields(doc, new Set(widgetRefs(page)))
      for (const key of ['Contents', 'Annots', 'Resources', 'Thumb', 'Metadata', 'PieceInfo', 'AA', 'B', 'StructParents', 'Group']) {
        page.node.delete(PDFName.of(key))
      }
      page.node.set(PDFName.of('Resources'), doc.context.obj({}))
      drawInDisplaySpace(page, box, () => page.drawImage(image, { x: 0, y: 0, width: size.width, height: size.height }))
    }
    // 본문 밖에도 가린 내용이 남을 수 있는 곳: 태그의 대체 글자, 책갈피, 첨부 파일, 문서 정보
    for (const key of ['StructTreeRoot', 'MarkInfo', 'Outlines', 'Names', 'Metadata', 'PieceInfo', 'OpenAction', 'AA']) {
      doc.catalog.delete(PDFName.of(key))
    }
    doc.setTitle('')
    doc.setSubject('')
    doc.setKeywords([])
    doc.setAuthor('')
    stampEdited(doc)
    await doc.flush()
    removeUnusedObjects(doc)
    return await doc.save({ updateFieldAppearances: false })
  } finally {
    await destroyPdfDocument(view)
  }
}
