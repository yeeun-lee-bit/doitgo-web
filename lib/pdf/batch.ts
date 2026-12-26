import { drawDecor, FontCache, hasDecor, isolateContent, requestDecorFonts } from './edit'
import { getPageBox, loadForEdit, removeUnusedObjects, stampEdited } from './document'
import type { PageDecor } from '../editor/types'

/** 편집기를 열지 않고 모든 쪽에 머리말·쪽 번호·워터마크를 넣습니다. */
export async function stampDecor(bytes: Uint8Array, decor: PageDecor): Promise<Uint8Array> {
  if (!hasDecor(decor)) return bytes
  const doc = await loadForEdit(bytes)
  const fonts = new FontCache(doc)
  requestDecorFonts(fonts, decor)
  await fonts.prepare()
  const pages = doc.getPages()
  pages.forEach((page, index) => {
    isolateContent(page)
    drawDecor(page, getPageBox(page), decor, fonts, index, pages.length)
  })
  stampEdited(doc)
  await doc.flush()
  removeUnusedObjects(doc)
  return doc.save({ updateFieldAppearances: false })
}
