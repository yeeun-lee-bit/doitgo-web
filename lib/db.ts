import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  DEFAULT_SETTINGS,
  type Activity,
  type AppSettings,
  type StoredDocument,
  type StoredSignature,
} from '@/lib/types'
import { tr } from '@/lib/i18n'

// 이전 이름(PAPERLY) 때 저장한 문서가 이 이름의 데이터베이스에 있습니다. 바꾸면 기존 문서가 보이지 않으므로 유지합니다.
const DB_NAME = 'paperly'
const DB_VERSION = 1
const MAX_ACTIVITY_ITEMS = 60

interface DoitgoDB extends DBSchema {
  documents: { key: string; value: StoredDocument }
  signatures: { key: string; value: StoredSignature }
  activity: { key: string; value: Activity; indexes: { 'by-at': number } }
  settings: { key: string; value: { key: string; value: unknown } }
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
  const all = await db.getAll('documents')
  return all.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getDocument(id: string): Promise<StoredDocument | undefined> {
  const db = await getDb()
  return db.get('documents', id)
}

export async function putDocument(doc: StoredDocument): Promise<void> {
  const db = await getDb()
  await db.put('documents', doc)
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDb()
  await db.delete('documents', id)
  await db.delete('settings', `editor:${id}`)
}

export async function listSignatures(): Promise<StoredSignature[]> {
  const db = await getDb()
  const all = await db.getAll('signatures')
  return all.sort((a, b) => b.createdAt - a.createdAt)
}

export async function getSignature(id: string): Promise<StoredSignature | undefined> {
  const db = await getDb()
  return db.get('signatures', id)
}

export async function putSignature(signature: StoredSignature): Promise<void> {
  const db = await getDb()
  await db.put('signatures', signature)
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
    keys.filter((key) => String(key).startsWith('editor:')).map((key) => db.delete('settings', key)),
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
  const bytes = [...docs, ...signatures].reduce((sum, item) => sum + (item.blob?.size ?? 0), 0)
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
  return { documents, signatures, activity, settings }
}

/** Adds backup contents in one transaction. Items with the same id are overwritten; others are kept. */
export async function importAll(dump: DataDump): Promise<void> {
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
