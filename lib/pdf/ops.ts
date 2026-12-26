import { PDFDocument, PDFName, degrees } from 'pdf-lib'
import { appendPages, arrangePages, getPageBox, loadForEdit, readTraits, removeUnusedObjects, stampEdited, type Bytes } from './document'
import { tr } from '@/lib/i18n'
import { getPaper, PAPER } from '@/lib/paper'

type PdfOutput = { bytes: Uint8Array; pageCount: number }

/** 원본 양식 칸의 모양을 다시 만들지 않고 저장합니다. */
async function finish(doc: PDFDocument): Promise<PdfOutput> {
  stampEdited(doc)
  await doc.flush()
  removeUnusedObjects(doc)
  return { bytes: await doc.save({ updateFieldAppearances: false }), pageCount: doc.getPageCount() }
}

function stampNew(doc: PDFDocument, title: string): void {
  doc.setTitle(title)
  doc.setCreator('DOITGO')
  doc.setProducer('DOITGO')
  doc.setCreationDate(new Date())
}

export async function inspectPdfLib(bytes: Bytes): Promise<{ pageCount: number }> {
  return { pageCount: (await loadForEdit(bytes)).getPageCount() }
}

export async function mergePdfBytes(items: { name?: string; bytes: Bytes }[], title = tr("DOITGO 병합 문서")): Promise<PdfOutput> {
  if (items.length === 0) throw new Error(tr("PDF를 두 개 이상 추가하세요."))
  const out = await PDFDocument.create()
  for (const item of items) {
    try {
      await appendPages(out, await loadForEdit(item.bytes))
    } catch (error) {
      // 여러 파일 중 어느 파일이 문제인지 알려 줍니다.
      console.error('[DOITGO] merge source failed', error)
      const locked = error instanceof Error && /encrypted/i.test(error.message)
      throw new Error(locked ? tr("'{0}' 파일은 암호 또는 편집 제한이 있어 합칠 수 없습니다.", [item.name ?? '']) : tr("'{0}' 파일을 읽을 수 없습니다. 손상된 파일인지 확인해 주세요.", [item.name ?? '']))
    }
  }
  stampNew(out, title)
  return finish(out)
}

async function keepPages(bytes: Bytes, indices: number[]): Promise<PdfOutput> {
  const doc = await loadForEdit(bytes)
  arrangePages(doc, indices.map((sourceIndex) => ({ sourceIndex })))
  // 책갈피는 빠진 페이지를 가리킬 수 있어 일부만 뽑은 파일에서는 뺍니다.
  doc.catalog.delete(PDFName.of('Outlines'))
  return finish(doc)
}

export async function extractPdfPages(bytes: Bytes, pageIndices: number[]): Promise<PdfOutput> {
  const total = (await loadForEdit(bytes)).getPageCount()
  const valid = pageIndices.filter((index) => index >= 0 && index < total)
  if (valid.length === 0) throw new Error(tr("선택한 페이지가 없습니다."))
  return keepPages(bytes, valid)
}

export async function splitPdfIntoRanges(
  bytes: Bytes, ranges: number[][],
): Promise<{ label: string; bytes: Uint8Array; pageCount: number; indices: number[] }[]> {
  const source = await loadForEdit(bytes)
  const totalPages = source.getPageCount()
  // 양식이 있으면 칸이 사라지지 않도록 원본을 직접 줄이고, 아니면 빠른 복사 방식을 씁니다.
  const inPlace = readTraits(source).hasForm || ranges.length <= 8
  const outputs: { label: string; bytes: Uint8Array; pageCount: number; indices: number[] }[] = []
  for (const range of ranges) {
    const indices = range.filter((index) => index >= 0 && index < totalPages)
    if (indices.length === 0) continue
    const label = indices.length > 1 ? `${indices[0] + 1}-${indices[indices.length - 1] + 1}` : `${indices[0] + 1}`
    let result: PdfOutput
    if (inPlace) result = await keepPages(bytes, indices)
    else {
      const out = await PDFDocument.create()
      for (const page of await out.copyPages(source, indices)) out.addPage(page)
      stampNew(out, source.getTitle() ?? '')
      result = await finish(out)
    }
    outputs.push({ label, indices, ...result })
  }
  if (outputs.length === 0) throw new Error(tr("분할할 페이지 범위를 확인해 주세요."))
  return outputs
}

export async function rotatePdfPages(bytes: Bytes, rotations: Record<number, number>): Promise<PdfOutput> {
  const doc = await loadForEdit(bytes)
  doc.getPages().forEach((page, index) => {
    const delta = rotations[index] ?? 0
    if (delta) page.setRotation(degrees(getPageBox(page, delta).rotation))
  })
  return finish(doc)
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

  stampNew(doc, options.title ?? tr("DOITGO 이미지 PDF"))
  return { bytes: await doc.save(), pageCount: doc.getPageCount() }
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
