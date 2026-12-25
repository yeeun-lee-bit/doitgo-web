import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  DEFAULT_SETTINGS,
  type Activity,
  type AppSettings,
  type StoredDocument,
  type StoredSignature,
} from '@/lib/types'
import { tr } from '@/lib/i18n'

const DB_NAME = 'paperly'
const DB_VERSION = 1
const MAX_ACTIVITY_ITEMS = 60

interface DoitgoDB extends DBSchema {
  documents: { key: string; value: StoredDocument }
  signatures: { key: string; value: StoredSignature }
  activity: { key: string; value: Activity; indexes: { 'by-at': number } }
  settings: { key: string; value: { key: string; value: unknown } }
}

/**
 * 일부 WebKit 환경(예: Safari 개인정보 보호 브라우징)은 Blob을 IndexedDB에 넣지 못합니다.
 * 그럴 때만 내용을 ArrayBuffer로 저장하고, 읽을 때 Blob으로 되돌립니다.
 */
type StoredBytes = { bytes?: ArrayBuffer; bytesType?: string }

function restoreBlob<T extends { blob: Blob }>(item: T): T {
  const { bytes, bytesType, ...rest } = item as T & StoredBytes
  if (!bytes) return item
  return { ...rest, blob: new Blob([bytes], { type: bytesType }) } as unknown as T
}

async function putWithBlob<T extends { blob: Blob }>(
  item: T,
  put: (value: T) => Promise<unknown>,
): Promise<void> {
  try {
    await put(item)
  } catch (error) {
    if ((error as { name?: string })?.name === 'QuotaExceededError') throw error
    const { blob, ...rest } = item
    await put({ ...rest, bytes: await blob.arrayBuffer(), bytesType: blob.type } as unknown as T)
  }
}

let dbPromise: Promise<IDBPDatabase<DoitgoDB>> | null = null

function getDb(): Promise<IDBPDatabase<DoitgoDB>> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error(tr("이 브라우저에서는 로컬 저장소를 사용할 수 없습니다.")))
  }
  if (!dbPromise) {
    dbPromise = openDB<DoitgoDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('documents')) {
          db.createObjectStore('documents', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('signatures')) {
          db.createObjectStore('signatures', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('activity')) {
          const store = db.createObjectStore('activity', { keyPath: 'id' })
          store.createIndex('by-at', 'at')
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' })
        }
      },
    })
  }
  return dbPromise
}

export async function listDocuments(): Promise<StoredDocument[]> {
  const db = await getDb()
  const all = (await db.getAll('documents')).map(restoreBlob)
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getDocument(id: string): Promise<StoredDocument | undefined> {
  const db = await getDb()
  const item = await db.get('documents', id)
  return item && restoreBlob(item)
}

export async function putDocument(doc: StoredDocument): Promise<void> {
  const db = await getDb()
  await putWithBlob(doc, (value) => db.put('documents', value))
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('documents', id)
  await db.delete('settings', `editor:${id}`)
  await db.delete('settings', `applyDraft:${id}`)
}

export async function listSignatures(): Promise<StoredSignature[]> {
  const db = await getDb()
  const all = (await db.getAll('signatures')).map(restoreBlob)
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export async function getSignature(id: string): Promise<StoredSignature | undefined> {
  const db = await getDb()
  const item = await db.get('signatures', id)
  return item && restoreBlob(item)
}

export async function putSignature(signature: StoredSignature): Promise<void> {
  const db = await getDb()
  await putWithBlob(signature, (value) => db.put('signatures', value))
}

export async function deleteSignature(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('signatures', id)
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb()
  const entry = await db.get('settings', key)
  return entry === undefined ? fallback : (entry.value as T)
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  const db = await getDb()
  await db.put('settings', { key, value })
}

export async function deleteSetting(key: string): Promise<void> {
  const db = await getDb()
  await db.delete('settings', key)
}

export async function getSettings(): Promise<AppSettings> {
  const [autoDownload, logActivity] = await Promise.all([
    getSetting('autoDownload', DEFAULT_SETTINGS.autoDownload),
    getSetting('logActivity', DEFAULT_SETTINGS.logActivity),
  ])
  return { autoDownload, logActivity }
}

export async function saveSettings(patch: Partial<AppSettings>): Promise<void> {
  const current = await getSettings()
  const next = { ...current, ...patch }
  await Promise.all([
    setSetting('autoDownload', next.autoDownload),
    setSetting('logActivity', next.logActivity),
  ])
}

export async function addActivity(entry: Omit<Activity, 'id' | 'at'>): Promise<void> {
  const db = await getDb()
  const logActivity = await getSetting('logActivity', true)
  if (!logActivity) return
  const item: Activity = {
    ...entry,
    id:
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`,
    at: Date.now(),
  }
  await db.put('activity', item)
  const all = await db.getAll('activity')
  if (all.length > MAX_ACTIVITY_ITEMS) {
    const oldest = all.sort((a, b) => a.at - b.at).slice(0, all.length - MAX_ACTIVITY_ITEMS)
    await Promise.all(oldest.map((entry) => db.delete('activity', entry.id)))
  }
}

export async function listActivity(): Promise<Activity[]> {
  const db = await getDb()
  const all = await db.getAll('activity')
  return all.sort((a, b) => b.at - a.at)
}

export async function clearActivity(): Promise<void> {
  const db = await getDb()
  await db.clear('activity')
}

export async function clearDocuments(): Promise<void> {
  const db = await getDb()
  await db.clear('documents')
  const keys = await db.getAllKeys('settings')
  await Promise.all(
    keys
      .filter((key) => /^(?:editor|applyDraft):/.test(String(key)))
      .map((key) => db.delete('settings', key)),
  )
}

export async function clearSignatures(): Promise<void> {
  const db = await getDb()
  await db.clear('signatures')
}

export async function resetSettings(): Promise<void> {
  const db = await getDb()
  await db.clear('settings')
}

export async function clearAllLocalData(): Promise<void> {
  const db = await getDb()
  await Promise.all([
    db.clear('documents'),
    db.clear('signatures'),
    db.clear('activity'),
    db.clear('settings'),
  ])
}

export type StorageSummary = {
  documents: number
  signatures: number
  activity: number
  bytes: number
  quota: number
  usage: number
}

export async function getStorageSummary(): Promise<StorageSummary> {
  const db = await getDb()
  const [docs, signatures, activity] = await Promise.all([
    db.getAll('documents'),
    db.getAll('signatures'),
    db.count('activity'),
  ])
  const bytes = [...docs, ...signatures].map(restoreBlob).reduce((sum, item) => sum + (item.blob?.size ?? 0), 0)
  let quota = 0
  let usage = 0
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const estimate = await navigator.storage.estimate()
      quota = estimate.quota ?? 0
      usage = estimate.usage ?? 0
    }
  } catch {
    quota = 0
  }
  return {
    documents: docs.length,
    signatures: signatures.length,
    activity,
    bytes,
    quota,
    usage,
  }
}

export type DataDump = {
  documents: StoredDocument[]
  signatures: StoredSignature[]
  activity: Activity[]
  settings: { key: string; value: unknown }[]
}

export async function exportAll(): Promise<DataDump> {
  const db = await getDb()
  const [documents, signatures, activity, settings] = await Promise.all([
    db.getAll('documents'),
    db.getAll('signatures'),
    db.getAll('activity'),
    db.getAll('settings'),
  ])
  return {
    documents: documents.map(restoreBlob),
    signatures: signatures.map(restoreBlob),
    activity,
    settings,
  }
}

/** Adds backup contents in one transaction. Items with the same id are overwritten; others are kept. */
export async function importAll(dump: DataDump): Promise<void> {
  try {
    await writeDump(dump)
  } catch (error) {
    if ((error as { name?: string })?.name === 'QuotaExceededError') throw error
    const toBytes = async <T extends { blob: Blob }>({ blob, ...rest }: T) =>
      ({ ...rest, bytes: await blob.arrayBuffer(), bytesType: blob.type }) as unknown as T
    await writeDump({
      ...dump,
      documents: await Promise.all(dump.documents.map(toBytes)),
      signatures: await Promise.all(dump.signatures.map(toBytes)),
    })
  }
}

async function writeDump(dump: DataDump): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['documents', 'signatures', 'activity', 'settings'], 'readwrite')
  await Promise.all([
    ...dump.documents.map((item) => tx.objectStore('documents').put(item)),
    ...dump.signatures.map((item) => tx.objectStore('signatures').put(item)),
    ...dump.activity.map((item) => tx.objectStore('activity').put(item)),
    ...dump.settings.map((item) => tx.objectStore('settings').put(item)),
    tx.done,
  ])
}
