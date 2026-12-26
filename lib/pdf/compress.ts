import { PDFArray, PDFDict, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib'
import { loadForEdit, removeUnusedObjects, stampEdited, type Bytes } from './document'
import { canvasToBytes, makeCanvas, releaseCanvas } from './render'

export type CompressLevel = 'light' | 'normal' | 'strong'
const LEVELS: Record<CompressLevel, { maxSide: number; quality: number }> = {
  light: { maxSide: 2600, quality: 0.85 },
  normal: { maxSide: 1800, quality: 0.72 },
  strong: { maxSide: 1200, quality: 0.55 },
}

export type CompressResult = { bytes: Uint8Array; before: number; after: number; images: number; skipped: number; reduced: boolean }

const name = (value: string) => PDFName.of(value)

/**
 * 사진(JPEG)만 다시 압축하고 글자·선·글꼴은 건드리지 않습니다.
 * 줄어들지 않으면 원본을 그대로 돌려줍니다.
 */
export async function compressPdf(input: Bytes, level: CompressLevel, onProgress?: (done: number, total: number) => void): Promise<CompressResult> {
  const { maxSide, quality } = LEVELS[level]
  const doc = await loadForEdit(input)
  const { context } = doc
  removeUnusedObjects(doc)
  const candidates = context.enumerateIndirectObjects().filter(
    (entry): entry is [(typeof entry)[0], PDFRawStream] =>
      entry[1] instanceof PDFRawStream && entry[1].dict.lookup(name('Subtype')) === name('Image') && entry[1].contents.length > 20_000,
  )
  let images = 0
  let skipped = 0
  for (let index = 0; index < candidates.length; index += 1) {
    onProgress?.(index + 1, candidates.length)
    const [ref, stream] = candidates[index]
    const { dict } = stream
    const filterValue = dict.lookup(name('Filter'))
    const filter = filterValue instanceof PDFArray && filterValue.size() === 1 ? filterValue.lookup(0) : filterValue
    const space = dict.lookup(name('ColorSpace'))
    const plain =
      space === name('DeviceRGB') || space === name('DeviceGray') ||
      (space instanceof PDFArray && space.lookup(0) === name('ICCBased') &&
        [1, 3].includes((((space.lookup(1) as PDFRawStream).dict.lookup(name('N')) as PDFNumber) ?? PDFNumber.of(0)).asNumber()))
    // 인쇄용 CMYK, 색 반전, 마스크가 걸린 이미지는 색이 바뀔 수 있어 그대로 둡니다.
    if (filter !== name('DCTDecode') || !plain || dict.has(name('Decode')) || dict.lookup(name('Mask')) instanceof PDFArray) {
      skipped += 1
      continue
    }
    try {
      const bitmap = await createImageBitmap(new Blob([stream.contents.slice().buffer as ArrayBuffer], { type: 'image/jpeg' }), {
        imageOrientation: 'none', colorSpaceConversion: 'none',
      })
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
      const [canvas, drawing] = makeCanvas(bitmap.width * scale, bitmap.height * scale)
      drawing.imageSmoothingQuality = 'high'
      drawing.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      const encoded = await canvasToBytes(canvas, 'image/jpeg', quality)
      const { width, height } = canvas
      releaseCanvas(canvas)
      if (encoded.length > stream.contents.length * 0.92) {
        skipped += 1
        continue
      }
      const next = PDFDict.fromMapWithContext(new Map(dict.entries()), context)
      next.set(name('Width'), PDFNumber.of(width))
      next.set(name('Height'), PDFNumber.of(height))
      next.set(name('BitsPerComponent'), PDFNumber.of(8))
      next.set(name('ColorSpace'), name('DeviceRGB'))
      next.set(name('Filter'), name('DCTDecode'))
      next.delete(name('DecodeParms'))
      context.assign(ref, PDFRawStream.of(next, encoded))
      images += 1
    } catch {
      skipped += 1
    }
  }
  stampEdited(doc)
  await doc.flush()
  removeUnusedObjects(doc)
  const bytes = await doc.save({ updateFieldAppearances: false })
  const before = input.byteLength
  const reduced = bytes.length < before * 0.98
  return { bytes: reduced ? bytes : new Uint8Array(input as ArrayBuffer), before, after: reduced ? bytes.length : before, images, skipped, reduced }
}
