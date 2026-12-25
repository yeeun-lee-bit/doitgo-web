import { tr } from '@/lib/i18n'
export type SignatureStroke = {
  /** Points normalized to the pad (x: 0..1 of width, y: 0..1 of height). */
  points: { x: number; y: number }[]
  /** Stroke thickness normalized to pad height. */
  width: number
}

const INK = '#111111'

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error(tr("이미지를 만들 수 없습니다.")))
    }, 'image/png')
  })
}

export async function exportStrokesToPng(
  strokes: SignatureStroke[],
): Promise<{ blob: Blob; width: number; height: number }> {
  const points = strokes.flatMap((stroke) => stroke.points)
  if (points.length === 0) throw new Error(tr("서명을 먼저 그려 주세요."))

  const padAxisWidth = 3
  const padAxisHeight = 1
  let minX = 1
  let maxX = 0
  let minY = 1
  let maxY = 0
  let maxStroke = 0.02
  for (const stroke of strokes) {
    maxStroke = Math.max(maxStroke, stroke.width)
    for (const point of stroke.points) {
      minX = Math.min(minX, point.x)
      maxX = Math.max(maxX, point.x)
      minY = Math.min(minY, point.y)
      maxY = Math.max(maxY, point.y)
    }
  }

  // Work in a virtual pixel space where the pad is 900 x 300.
  const virtualWidth = padAxisWidth * 300
  const virtualHeight = padAxisHeight * 300
  const padPx = maxStroke * virtualHeight * 0.9 + 14
  const left = Math.max(0, minX * virtualWidth - padPx)
  const right = Math.min(virtualWidth, maxX * virtualWidth + padPx)
  const top = Math.max(0, minY * virtualHeight - padPx)
  const bottom = Math.min(virtualHeight, maxY * virtualHeight + padPx)
  const cropWidth = Math.max(1, right - left)
  const cropHeight = Math.max(1, bottom - top)

  const targetHeight = 240
  const scale = Math.min(3, Math.max(0.5, targetHeight / cropHeight))
  const outputWidth = Math.max(1, Math.round(cropWidth * scale))
  const outputHeight = Math.max(1, Math.round(cropHeight * scale))

  const canvas = document.createElement('canvas')
  canvas.width = outputWidth
  canvas.height = outputHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error(tr("이미지를 만들 수 없습니다."))
  context.clearRect(0, 0, outputWidth, outputHeight)
  context.strokeStyle = INK
  context.fillStyle = INK
  context.lineCap = 'round'
  context.lineJoin = 'round'

  for (const stroke of strokes) {
    context.lineWidth = Math.max(1.2, stroke.width * virtualHeight * scale)
    const [first, ...rest] = stroke.points
    if (!first) continue
    if (rest.length === 0) {
      context.beginPath()
      context.arc(
        (first.x * virtualWidth - left) * scale,
        (first.y * virtualHeight - top) * scale,
        context.lineWidth / 2,
        0,
        Math.PI * 2,
      )
      context.fill()
      continue
    }
    context.beginPath()
    context.moveTo(
      (first.x * virtualWidth - left) * scale,
      (first.y * virtualHeight - top) * scale,
    )
    for (const point of rest) {
      context.lineTo(
        (point.x * virtualWidth - left) * scale,
        (point.y * virtualHeight - top) * scale,
      )
    }
    context.stroke()
  }

  return { blob: await canvasToBlob(canvas), width: outputWidth, height: outputHeight }
}

export async function processSignatureImage(
  file: File,
  removeWhiteBackground: boolean,
): Promise<{ blob: Blob; width: number; height: number }> {
  if (!file.type.startsWith('image/')) throw new Error(tr("이미지 파일만 사용할 수 있습니다."))
  const bitmap = await createImageBitmap(file)
  const maxDimension = 1400
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))

  const source = document.createElement('canvas')
  source.width = width
  source.height = height
  const context = source.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error(tr("이미지를 처리할 수 없습니다."))
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()

  const imageData = context.getImageData(0, 0, width, height)
  const data = imageData.data
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4
      const r = data[offset]
      const g = data[offset + 1]
      const b = data[offset + 2]
      const isLight = r > 236 && g > 236 && b > 236
      if (removeWhiteBackground && isLight) data[offset + 3] = 0
      const alpha = data[offset + 3]
      if (alpha > 24) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }

  if (maxX < 0) throw new Error(tr("서명으로 인식할 수 있는 내용이 없습니다."))

  context.putImageData(imageData, 0, 0)
  const padding = 12
  const cropX = Math.max(0, minX - padding)
  const cropY = Math.max(0, minY - padding)
  const cropWidth = Math.min(width - cropX, maxX - minX + 1 + padding * 2)
  const cropHeight = Math.min(height - cropY, maxY - minY + 1 + padding * 2)

  const output = document.createElement('canvas')
  output.width = cropWidth
  output.height = cropHeight
  const outputContext = output.getContext('2d')
  if (!outputContext) throw new Error(tr("이미지를 처리할 수 없습니다."))
  outputContext.drawImage(source, cropX, cropY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight)

  return { blob: await canvasToBlob(output), width: cropWidth, height: cropHeight }
}

export function signBlobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error ?? new Error(tr("파일을 읽지 못했습니다.")))
    reader.readAsDataURL(blob)
  })
}
