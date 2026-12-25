import { tr } from '@/lib/i18n'
export type NormalizedImage = {
  bytes: Uint8Array
  type: 'png' | 'jpeg'
  width: number
  height: number
}

const MAX_IMAGE_DIMENSION = 4000

async function encodeCanvas(
  canvas: HTMLCanvasElement,
  mime: 'image/png' | 'image/jpeg',
  quality?: number,
): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result)
        else reject(new Error(tr("이미지를 변환할 수 없습니다.")))
      },
      mime,
      quality,
    )
  })
  return new Uint8Array(await blob.arrayBuffer())
}

function isOpaque(context: CanvasRenderingContext2D, width: number, height: number): boolean {
  const rows = 256
  for (let top = 0; top < height; top += rows) {
    const { data } = context.getImageData(0, top, width, Math.min(rows, height - top))
    for (let index = 3; index < data.length; index += 4) if (data[index] !== 255) return false
  }
  return true
}

/** EXIF·ICC 등 부가 정보가 없는 일반 RGB JPEG인지 확인합니다. */
function isPlainJpeg(bytes: Uint8Array): boolean {
  let offset = 2
  while (offset + 9 < bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1]
    if ((marker >= 0xe1 && marker <= 0xef) || marker === 0xfe) return false
    if (marker >= 0xc0 && marker <= 0xc3) return bytes[offset + 9] === 3
    offset += 2 + ((bytes[offset + 2] << 8) | bytes[offset + 3])
  }
  return false
}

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

  try {
    if (isJpeg) {
      const encoded = await encodeCanvas(canvas, 'image/jpeg', 0.88)
      // 크기 조정이 없고 위치 정보 같은 부가 정보(EXIF)도 없으면 더 작은 원본을 그대로 씁니다.
      if (scale === 1 && file.size <= encoded.length) {
        const original = new Uint8Array(await file.arrayBuffer())
        if (isPlainJpeg(original)) return { bytes: original, type: 'jpeg', width, height }
      }
      return { bytes: encoded, type: 'jpeg', width, height }
    }
    const png = await encodeCanvas(canvas, 'image/png')
    // 투명하지 않은 사진형 이미지는 JPEG가 훨씬 작을 때만 JPEG로 넣습니다. 글자 위주 화면은 PNG를 유지합니다.
    if (png.length > 200_000 && isOpaque(context, width, height)) {
      const jpeg = await encodeCanvas(canvas, 'image/jpeg', 0.9)
      if (jpeg.length < png.length * 0.5) return { bytes: jpeg, type: 'jpeg', width, height }
    }
    return { bytes: png, type: 'png', width, height }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}
