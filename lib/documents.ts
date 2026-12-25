'use client'

import { addActivity, putDocument, getSetting, deleteDocument } from '@/lib/db'
import { clearDraftStash } from '@/lib/draft-store'
import { ensurePdfName, uid } from '@/lib/format'
import { revalidateDocuments } from '@/lib/data'
import type { ActivityType, DocumentKind, StoredDocument } from '@/lib/types'
import { tr } from '@/lib/i18n'

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // iPhone Safari는 다운로드 확인 창을 누른 뒤에 파일을 읽으므로 주소를 바로 해제하지 않습니다.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function downloadBytes(bytes: Uint8Array, filename: string, mime = 'application/pdf'): void {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  downloadBlob(new Blob([buffer], { type: mime }), filename)
}

export type SaveDocumentInput = {
  name: string
  blob: Blob
  kind: DocumentKind
  pageCount?: number
  meta?: Record<string, unknown>
  download?: boolean
  activity?: {
    type: ActivityType
    title: string
    detail?: string
  }
}

export async function saveOutputDocument(input: SaveDocumentInput): Promise<StoredDocument> {
  const now = Date.now()
  const name = ensurePdfName(input.name.normalize('NFC'))
  const doc: StoredDocument = {
    id: uid('doc'),
    name,
    mime: input.blob.type || 'application/pdf',
    size: input.blob.size,
    pageCount: input.pageCount,
    kind: input.kind,
    blob: input.blob,
    createdAt: now,
    updatedAt: now,
    meta: input.meta,
  }
  try {
    await putDocument(doc)
  } catch (error) {
    if ((error as { name?: string })?.name === 'QuotaExceededError') {
      throw new Error(tr("저장 공간이 부족합니다. 설정에서 문서를 정리해 주세요."))
    }
    throw error
  }
  void navigator.storage?.persist?.()
  if (input.activity) {
    await addActivity({ ...input.activity, docId: doc.id })
  }
  await revalidateDocuments()

  const shouldDownload = input.download ?? (await getSetting('autoDownload', true))
  if (shouldDownload) {
    downloadBlob(doc.blob, doc.name)
  }
  return doc
}

export async function removeDocument(id: string): Promise<void> {
  await deleteDocument(id)
  clearDraftStash((key) => key.endsWith(`:${id}`))
  await revalidateDocuments()
}

export function blobFromBytes(bytes: Uint8Array, type: string): Blob {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  return new Blob([buffer], { type })
}

export async function pdfBlobFromBytes(bytes: Uint8Array): Promise<Blob> {
  return blobFromBytes(bytes, 'application/pdf')
}

export async function bytesFromBlob(blob: Blob): Promise<ArrayBuffer> {
  return blob.arrayBuffer()
}

export function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? ''
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}
