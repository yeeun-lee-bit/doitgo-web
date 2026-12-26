'use client'

import { addActivity, deleteDocument, getDocument, getSetting, putDocument, replaceDocument } from '@/lib/db'
import { clearDraftStash } from '@/lib/draft-store'
import { ensurePdfName, sanitizeFilename, uid } from '@/lib/format'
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
  // Safari는 큰 파일을 늦게 읽기 시작하므로 넉넉히 기다린 뒤 해제합니다.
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
  const isPdf = (input.blob.type || 'application/pdf') === 'application/pdf'
  const name = (isPdf ? ensurePdfName(input.name) : sanitizeFilename(input.name)).normalize('NFC')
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
  await store(() => putDocument(doc))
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

async function store(action: () => Promise<void>): Promise<void> {
  try {
    await action()
  } catch (error) {
    if ((error as { name?: string })?.name === 'QuotaExceededError') {
      throw new Error(tr("저장 공간이 부족합니다. 설정에서 문서를 정리해 주세요."))
    }
    throw error
  }
}

/** 이미 저장한 편집본을 새 내용으로 바꿉니다. 바꾸기 전 내용은 버전 기록에 남습니다. */
export async function updateOutputDocument(
  id: string, input: { blob: Blob; pageCount?: number; meta?: Record<string, unknown>; activity?: SaveDocumentInput['activity']; download?: boolean },
): Promise<StoredDocument | null> {
  const current = await getDocument(id)
  if (!current || current.trashedAt) return null
  const next: StoredDocument = {
    ...current, blob: input.blob, size: input.blob.size, mime: input.blob.type || current.mime, pageCount: input.pageCount ?? current.pageCount, updatedAt: Date.now(),
    meta: { ...current.meta, ...input.meta },
  }
  await store(() => replaceDocument(next))
  if (input.activity) await addActivity({ ...input.activity, docId: id })
  await revalidateDocuments()
  if (input.download ?? (await getSetting('autoDownload', true))) downloadBlob(next.blob, next.name)
  return next
}

export async function changeDocument(id: string, patch: Partial<Pick<StoredDocument, 'name' | 'folderId' | 'favorite' | 'trashedAt'>>): Promise<void> {
  const current = await getDocument(id)
  if (!current) return
  await store(() => putDocument({ ...current, ...patch }))
  await revalidateDocuments()
}

export async function duplicateDocument(source: StoredDocument): Promise<StoredDocument> {
  const dot = source.name.lastIndexOf('.')
  const now = Date.now()
  const copy: StoredDocument = {
    ...source, id: uid('doc'), name: `${dot > 0 ? source.name.slice(0, dot) : source.name}${tr(" 사본")}${dot > 0 ? source.name.slice(dot) : ''}`, createdAt: now, updatedAt: now, favorite: false,
  }
  await store(() => putDocument(copy))
  await revalidateDocuments()
  return copy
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
