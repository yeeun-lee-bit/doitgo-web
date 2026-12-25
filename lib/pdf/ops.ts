import { PDFDocument, PDFName, degrees } from 'pdf-lib'
import { tr } from '@/lib/i18n'
import { getPaper, PAPER } from '@/lib/paper'
import { savePdf } from './optimize'

function toCopy(bytes: ArrayBuffer | Uint8Array): Uint8Array {
  return bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes.slice(0))
}

function stampMetadata(doc: PDFDocument, title: string): void {
  doc.setTitle(title)
  doc.setAuthor('DOITGO')
  doc.setCreator('DOITGO')
  doc.setProducer('DOITGO')
  doc.setCreationDate(new Date())
}

export async function inspectPdfLib(bytes: ArrayBuffer | Uint8Array): Promise<{ pageCount: number }> {
  const doc = await PDFDocument.load(toCopy(bytes), { updateMetadata: false })
  return { pageCount: doc.getPageCount() }
}

/**
 * 페이지를 새 문서로 복사하면 입력 양식(필드) 정보가 끊깁니다.
 * 입력된 값이 사라지지 않도록 복사 전에 화면에 보이는 모습으로 고정합니다.
 */
export function flattenForm(doc: PDFDocument): void {
  if (!doc.catalog.has(PDFName.of('AcroForm'))) return
  try {
    const form = doc.getForm()
    if (form.getFields().length > 0) form.flatten({ updateFieldAppearances: false })
  } catch (error) {
    console.error('[DOITGO] form flatten skipped', error)
  }
}

export async function mergePdfBytes(
  items: { name: string; bytes: ArrayBuffer | Uint8Array }[],
  title = tr("DOITGO 병합 문서"),
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const out = await PDFDocument.create()
  for (const item of items) {
    let source: PDFDocument
    try {
      source = await PDFDocument.load(toCopy(item.bytes))
      source.getPageCount()
    } catch (error) {
      // 여러 파일 중 어느 파일이 문제인지 알려 줍니다.
      throw new Error(
        error instanceof Error && /encrypted/i.test(error.message)
          ? tr("'{0}' 파일은 암호 또는 편집 제한이 있어 합칠 수 없습니다.", [item.name])
          : tr("'{0}' 파일을 읽을 수 없습니다. 손상된 파일인지 확인해 주세요.", [item.name]),
      )
    }
    flattenForm(source)
    const pages = await out.copyPages(source, source.getPageIndices())
    pages.forEach((page) => out.addPage(page))
  }
  stampMetadata(out, title)
  return { bytes: await savePdf(out), pageCount: out.getPageCount() }
}

export async function extractPdfPages(
  bytes: ArrayBuffer | Uint8Array,
  pageIndices: number[],
  title = tr("DOITGO 추출 문서"),
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const source = await PDFDocument.load(toCopy(bytes))
  flattenForm(source)
  const valid = pageIndices.filter((index) => index >= 0 && index < source.getPageCount())
  if (valid.length === 0) throw new Error(tr("선택한 페이지가 없습니다."))
  const out = await PDFDocument.create()
  const copied = await out.copyPages(source, valid)
  copied.forEach((page) => out.addPage(page))
  stampMetadata(out, title)
  return { bytes: await savePdf(out), pageCount: out.getPageCount() }
}

export async function splitPdfIntoRanges(
  bytes: ArrayBuffer | Uint8Array,
  ranges: number[][],
  baseTitle = tr("DOITGO 분할 문서"),
): Promise<{ label: string; bytes: Uint8Array; pageCount: number }[]> {
  const source = await PDFDocument.load(toCopy(bytes))
  flattenForm(source)
  const totalPages = source.getPageCount()
  const outputs: { label: string; bytes: Uint8Array; pageCount: number }[] = []

  for (const range of ranges) {
    const valid = range.filter((index) => index >= 0 && index < totalPages)
    if (valid.length === 0) continue
    const out = await PDFDocument.create()
    const copied = await out.copyPages(source, valid)
    copied.forEach((page) => out.addPage(page))
    const label =
      valid.length > 1 ? `${valid[0] + 1}-${valid[valid.length - 1] + 1}` : `${valid[0] + 1}`
    stampMetadata(out, `${baseTitle} ${label}`)
    outputs.push({ label, bytes: await savePdf(out), pageCount: valid.length })
  }

  if (outputs.length === 0) throw new Error(tr("분할할 페이지 범위를 확인해 주세요."))
  return outputs
}

export async function rotatePdfPages(
  bytes: ArrayBuffer | Uint8Array,
  rotations: Record<number, number>,
  title = tr("DOITGO 회전 문서"),
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await PDFDocument.load(toCopy(bytes))
  doc.getPages().forEach((page, index) => {
    const delta = rotations[index] ?? 0
    if (!delta) return
    const current = page.getRotation().angle
    page.setRotation(degrees(((current + delta) % 360 + 360) % 360))
  })
  stampMetadata(doc, title)
  return { bytes: await savePdf(doc), pageCount: doc.getPageCount() }
}

export type ImageInput = {
  bytes: Uint8Array
  type: 'png' | 'jpeg'
  width: number
  height: number
}

export type ImagesToPdfOptions = {
  pageSize: 'a4' | 'a4-landscape' | 'fit'
  margin: number
  title?: string
}

export async function imagesToPdfBytes(
  images: ImageInput[],
  options: ImagesToPdfOptions,
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  if (images.length === 0) throw new Error(tr("변환할 이미지가 없습니다."))
  const doc = await PDFDocument.create()

  for (const image of images) {
    const embedded =
      image.type === 'png'
        ? await doc.embedPng(new Uint8Array(image.bytes))
        : await doc.embedJpg(new Uint8Array(image.bytes))

    if (options.pageSize === 'fit') {
      const pageWidth = image.width + options.margin * 2
      const pageHeight = image.height + options.margin * 2
      const page = doc.addPage([pageWidth, pageHeight])
      page.drawImage(embedded, {
        x: options.margin,
        y: options.margin,
        width: image.width,
        height: image.height,
      })
      continue
    }

    const portrait = PAPER[getPaper()]
    const target =
      options.pageSize === 'a4-landscape'
        ? { width: portrait.height, height: portrait.width }
        : portrait
    const page = doc.addPage([target.width, target.height])
    const availableWidth = target.width - options.margin * 2
    const availableHeight = target.height - options.margin * 2
    const scale = Math.min(availableWidth / embedded.width, availableHeight / embedded.height, 1)
    const width = embedded.width * scale
    const height = embedded.height * scale
    page.drawImage(embedded, {
      x: (target.width - width) / 2,
      y: (target.height - height) / 2,
      width,
      height,
    })
  }

  stampMetadata(doc, options.title ?? tr("DOITGO 이미지 PDF"))
  return { bytes: await savePdf(doc), pageCount: doc.getPageCount() }
}

export function parsePageList(input: string, totalPages: number): number[] {
  const pages = new Set<number>()
  const cleaned = input.replace(/\s+/g, '')
  if (!cleaned) return []
  for (const part of cleaned.split(',')) {
    if (!part) continue
    const rangeMatch = part.match(/^(\d+)(?:[-~](\d+))?$/)
    if (!rangeMatch) throw new Error(tr("페이지 형식이 올바르지 않습니다: {0}", [part]))
    const start = Number(rangeMatch[1])
    const end = rangeMatch[2] ? Number(rangeMatch[2]) : start
    if (start < 1 || end < 1 || start > totalPages || end > totalPages || start > end) {
      throw new Error(tr("페이지 범위를 확인해 주세요: {0}", [part]))
    }
    for (let page = start; page <= end; page += 1) {
      pages.add(page - 1)
      if (pages.size > totalPages) break
    }
  }
  return Array.from(pages).sort((a, b) => a - b)
}
