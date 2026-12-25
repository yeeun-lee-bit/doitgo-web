import { tr } from '@/lib/i18n'
export type NormalizedImage = {
  bytes: Uint8Array
  type: 'png' | 'jpeg'
  width: number
  height: number
}

const MAX_IMAGE_DIMENSION = 4000

/**
 * Draws any browser-supported image onto a canvas to normalize EXIF orientation,
 * convert WEBP to PNG, and cap very large dimensions before embedding into a PDF.
 */
export async function normalizeImageForPdf(
  file: File,
  maxDimension = MAX_IMAGE_DIMENSION,
): Promise<NormalizedImage> {
  if (file.size > 50 * 1024 * 1024) throw new Error(tr("50MB 이하의 이미지를 사용해 주세요."))
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(tr("이미지를 읽을 수 없습니다. 다른 이미지 파일을 사용해 주세요."))
  }

  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) {
    bitmap.close()
    throw new Error(tr("이미지를 처리할 수 없습니다."))
  }

  const isJpeg = file.type === 'image/jpeg' || file.type === 'image/jpg'
  if (isJpeg) {
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, width, height)
  }
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const mime = isJpeg ? 'image/jpeg' : 'image/png'
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result)
        else reject(new Error(tr("이미지를 변환할 수 없습니다.")))
      },
      mime,
      isJpeg ? 0.92 : undefined,
    )
  })
  const bytes = new Uint8Array(await blob.arrayBuffer())
  return { bytes, type: isJpeg ? 'jpeg' : 'png', width, height }
}
