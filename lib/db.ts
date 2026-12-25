import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import {
  DEFAULT_SETTINGS,
  type Activity,
  type AppSettings,
  type DocumentVersion,
  type Folder,
  type StoredDocument,
  type StoredSignature,
} from '@/lib/types'
import { tr } from '@/lib/i18n'

// 문서는 이전 이름(PAPERLY) 때부터 쓰던 저장소에 그대로 둡니다.
// 이 저장소의 버전을 올리면 이전 배포로 되돌렸을 때 문서를 열 수 없으므로 절대 올리지 않습니다.
// 새로 생긴 자료(폴더, 버전 기록, 자동 백업, 초안, 내 글꼴)는 모두 별도 저장소에 둡니다.
const DB_NAME = 'paperly'
const EXTRA_NAME = 'doitgo-extra'
const EXTRA_VERSION = 1
export const MAX_VERSIONS = 10
const MAX_ACTIVITY_ITEMS = 60

interface DoitgoDB extends DBSchema {
  documents: { key: string; value: StoredDocument }
  signatures: { key: string; value: StoredSignature }
  activity: { key: string; value: Activity; indexes: { 'by-at': number } }
  settings: { key: string; value: { key: string; value: unknown } }
  // 시험 배포(버전 2)에서만 있었던 자리. 있으면 별도 저장소로 옮겨 씁니다.
  folders: { key: string; value: Folder }
  versions: { key: string; value: DocumentVersion; indexes: { 'by-doc': string } }
}

/** 문서를 처음 바꾸기 직전 상태를 통째로 남긴 자동 백업 */
export type Snapshot = { id: string; createdAt: number; reason: string; bytes: number; documents: StoredDocument[]; signatures: StoredSignature[]; settings: { key: string; value: unknown }[] }
/** 저장하기 전의 편집 내용. 비정상 종료 뒤에 되살립니다. */
export type Draft = { id: string; tool: 'hwp' | 'sheet'; docId?: string; name: string; bytes: Uint8Array; /** 처음 연 원본. 원본 보존 저장에 씁니다. */ source?: Uint8Array; updatedAt: number }
/** 이용자가 직접 고른 글꼴. 이 기기 밖으로 보내지 않습니다. */
export type UserFont = { id: string; family: string; aliases: string[]; bytes: Uint8Array; embeddable: boolean; createdAt: number }

interface ExtraDB extends DBSchema {
  folders: { key: string; value: Folder }
  versions: { key: string; value: DocumentVersion; indexes: { 'by-doc': string } }
  snapshots: { key: string; value: Snapshot }
  drafts: { key: string; value: Draft }
  fonts: { key: string; value: UserFont }
  meta: { key: string; value: { key: string; value: unknown } }
}

let dbPromise: Promise<IDBPDatabase<DoitgoDB>> | null = null
let extraPromise: Promise<IDBPDatabase<ExtraDB>> | null = null

const unavailable = () => new Error(tr("이 브라우저에서는 로컬 저장소를 사용할 수 없습니다."))

function getDb(): Promise<IDBPDatabase<DoitgoDB>> {
  if (typeof indexedDB === 'undefined') return Promise.reject(unavailable())
  if (!dbPromise) {
    // 버전을 적지 않으면 지금 있는 버전으로 열고, 처음이면 버전 1로 만듭니다.
    dbPromise = openDB<DoitgoDB>(DB_NAME, undefined, {
      upgrade(db) {
        db.createObjectStore('documents', { keyPath: 'id' })
        db.createObjectStore('signatures', { keyPath: 'id' })
        db.createObjectStore('activity', { keyPath: 'id' }).createIndex('by-at', 'at')
        db.createObjectStore('settings', { keyPath: 'key' })
      },
      // 다른 탭이 저장소를 바꾸려 할 때 막지 않도록 연결을 놓아줍니다.
      blocking(_current, _blocked, event) {
        ;(event.target as IDBDatabase).close()
        dbPromise = null
      },
      terminated() {
        dbPromise = null
      },
    }).catch((error) => {
      dbPromise = null
      throw error
    })
  }
  return dbPromise
}

function getExtra(): Promise<IDBPDatabase<ExtraDB>> {
  if (typeof indexedDB === 'undefined') return Promise.reject(unavailable())
  if (!extraPromise) {
    extraPromise = (async () => {
      const extra = await openDB<ExtraDB>(EXTRA_NAME, EXTRA_VERSION, {
        upgrade(db) {
          db.createObjectStore('folders', { keyPath: 'id' })
          db.createObjectStore('versions', { keyPath: 'id' }).createIndex('by-doc', 'docId')
          db.createObjectStore('snapshots', { keyPath: 'id' })
          db.createObjectStore('drafts', { keyPath: 'id' })
          db.createObjectStore('fonts', { keyPath: 'id' })
          db.createObjectStore('meta', { keyPath: 'key' })
        },
        blocking(_current, _blocked, event) {
          ;(event.target as IDBDatabase).close()
          extraPromise = null
        },
        terminated() {
          extraPromise = null
        },
      })
      await adoptTrialStores(extra)
      return extra
    })().catch((error) => {
      extraPromise = null
      throw error
    })
  }
  return extraPromise
}

/** 시험 배포에서 문서 저장소 안에 만들었던 폴더와 버전 기록을 한 번만 옮겨 옵니다. 원래 자료는 지우지 않습니다. */
async function adoptTrialStores(extra: IDBPDatabase<ExtraDB>): Promise<void> {
  if (await extra.get('meta', 'adopted')) return
  const db = await getDb()
  const names = Array.from(db.objectStoreNames) as string[]
  const folders = names.includes('folders') ? await db.getAll('folders') : []
  const versions = names.includes('versions') ? await db.getAll('versions') : []
  const tx = extra.transaction(['folders', 'versions', 'meta'], 'readwrite')
  await Promise.all([
    ...folders.map((item) => tx.objectStore('folders').put(item)),
    ...versions.map((item) => tx.objectStore('versions').put(item)),
    tx.objectStore('meta').put({ key: 'adopted', value: Date.now() }),
    tx.done,
  ])
}

const SNAPSHOT_LIMIT = 300 * 1024 * 1024
export type SnapshotState = { status: 'none' | 'saved' | 'skipped'; snapshot?: Omit<Snapshot, 'documents' | 'signatures' | 'settings'> & { count: number } }

/**
 * 이 판을 처음 열 때 기존 문서와 서명을 통째로 복사해 둡니다.
 * 자리가 모자라면 만들지 않고 건너뛴 사실을 남겨 설정 화면에서 알립니다.
 */
export async function ensureSnapshot(release: string): Promise<SnapshotState['status']> {
  const [db, extra] = await Promise.all([getDb(), getExtra()])
  const key = `snapshot:${release}`
  const known = await extra.get('meta', key)
  if (known) return known.value as SnapshotState['status']
  const [documents, signatures, settings] = await Promise.all([db.getAll('documents'), db.getAll('signatures'), db.getAll('settings')])
  const bytes = [...documents, ...signatures].reduce((sum, item) => sum + (item.blob?.size ?? 0), 0)
  let status: SnapshotState['status'] = 'none'
  if (documents.length + signatures.length > 0) {
    const estimate = await navigator.storage?.estimate?.().catch(() => null)
    const room = estimate?.quota ? estimate.quota - (estimate.usage ?? 0) : Infinity
    status = 'skipped'
    if (bytes <= SNAPSHOT_LIMIT && room > bytes * 2) {
      try {
        const tx = extra.transaction('snapshots', 'readwrite')
        await tx.store.clear()
        await tx.store.put({ id: release, createdAt: Date.now(), reason: release, bytes, documents, signatures, settings })
        await tx.done
        status = 'saved'
      } catch {
        // 용량 초과 등. 기존 문서는 건드리지 않았습니다.
      }
    }
  }
  await extra.put('meta', { key, value: status })
  return status
}

export async function getSnapshot(): Promise<Snapshot | undefined> {
  return (await (await getExtra()).getAll('snapshots')).sort((a, b) => b.createdAt - a.createdAt)[0]
}

export async function getSnapshotState(release: string): Promise<SnapshotState> {
  const snapshot = await getSnapshot()
  if (snapshot) return { status: 'saved', snapshot: { id: snapshot.id, createdAt: snapshot.createdAt, reason: snapshot.reason, bytes: snapshot.bytes, count: snapshot.documents.length } }
  const known = await (await getExtra()).get('meta', `snapshot:${release}`)
  return { status: known?.value === 'skipped' ? 'skipped' : 'none' }
}

export async function deleteSnapshot(): Promise<void> {
  await (await getExtra()).clear('snapshots')
}

const sameBlob = async (a: Blob, b: Blob): Promise<boolean> => {
  if (a.size !== b.size) return false
  const [x, y] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()])
  const [left, right] = [new Uint8Array(x), new Uint8Array(y)]
  return left.every((value, index) => value === right[index])
}

/** 자동 백업 시점의 문서로 되돌립니다. 그 뒤에 바뀐 내용은 버전 기록에 남기고, 새로 만든 문서는 그대로 둡니다. */
export async function restoreSnapshot(): Promise<number> {
  const snapshot = await getSnapshot()
  if (!snapshot) return 0
  const db = await getDb()
  let restored = 0
  for (const item of snapshot.documents) {
    const current = await db.get('documents', item.id)
    if (current && (await sameBlob(current.blob, item.blob))) {
      if (current.trashedAt && !item.trashedAt) await db.put('documents', { ...current, trashedAt: undefined })
      else continue
    } else if (current) await replaceDocument({ ...item, updatedAt: Date.now() })
    else await db.put('documents', item)
    restored += 1
  }
  for (const item of snapshot.signatures) if (!(await db.get('signatures', item.id))) await db.put('signatures', item)
  return restored
}

export async function putDraft(draft: Draft): Promise<void> {
  await (await getExtra()).put('drafts', draft)
}

export async function listDrafts(tool: Draft['tool']): Promise<Draft[]> {
  return (await (await getExtra()).getAll('drafts')).filter((draft) => draft.tool === tool).sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function deleteDraft(id: string): Promise<void> {
  await (await getExtra()).delete('drafts', id)
}

export async function listFonts(): Promise<UserFont[]> {
  return (await getExtra()).getAll('fonts')
}

export async function putFont(font: UserFont): Promise<void> {
  await (await getExtra()).put('fonts', font)
}

export async function deleteFont(id: string): Promise<void> {
  await (await getExtra()).delete('fonts', id)
}

/** 휴지통에 있는 문서는 빼고 돌려줍니다. */
export async function listDocuments(): Promise<StoredDocument[]> {
  return (await listAllDocuments()).filter((doc) => !doc.trashedAt)
}

export async function listAllDocuments(): Promise<StoredDocument[]> {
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
  // 저장소가 가득 찼을 때 빈 파일로 남는 브라우저가 있어 크기를 다시 확인합니다.
  const saved = await db.get('documents', doc.id)
  if (!saved || saved.blob.size !== doc.blob.size) throw new Error(tr("문서를 저장소에 온전히 쓰지 못했습니다. 저장 공간을 확인해 주세요."))
}

export async function deleteDocument(id: string): Promise<void> {
  const db = await getDb()
  const tx = db.transaction(['documents', 'settings'], 'readwrite')
  await Promise.all([tx.objectStore('documents').delete(id), tx.objectStore('settings').delete(`editor:${id}`), tx.done])
  const extra = await getExtra()
  const versions = extra.transaction('versions', 'readwrite')
  for (const key of await versions.store.index('by-doc').getAllKeys(id)) await versions.store.delete(key)
  await versions.done
}

/**
 * 문서를 새 내용으로 바꾸면서 바꾸기 전 내용을 버전으로 남깁니다.
 * 이전 내용을 먼저 확실히 저장한 다음에만 문서를 바꾸므로, 도중에 멈춰도 잃는 내용이 없습니다.
 */
export async function replaceDocument(next: StoredDocument): Promise<void> {
  const [db, extra] = await Promise.all([getDb(), getExtra()])
  const previous = await db.get('documents', next.id)
  if (previous) {
    const tx = extra.transaction('versions', 'readwrite')
    await tx.store.put({ id: `${next.id}:${Date.now()}`, docId: next.id, blob: previous.blob, size: previous.size, pageCount: previous.pageCount, createdAt: previous.updatedAt })
    const all = (await tx.store.index('by-doc').getAll(next.id)).sort((a, b) => b.id.localeCompare(a.id))
    for (const item of all.slice(MAX_VERSIONS)) await tx.store.delete(item.id)
    await tx.done
  }
  await db.put('documents', next)
}

export async function listVersions(docId: string): Promise<DocumentVersion[]> {
  return (await (await getExtra()).getAllFromIndex('versions', 'by-doc', docId)).sort((a, b) => b.id.localeCompare(a.id))
}

export async function listFolders(): Promise<Folder[]> {
  return (await (await getExtra()).getAll('folders')).sort((a, b) => a.name.localeCompare(b.name, 'ko'))
}

export async function putFolder(folder: Folder): Promise<void> {
  await (await getExtra()).put('folders', folder)
}

/** 폴더만 지우고 안에 있던 문서는 폴더 밖으로 옮깁니다. */
export async function deleteFolder(id: string): Promise<void> {
  const db = await getDb()
  const tx = db.transaction('documents', 'readwrite')
  for (const doc of await tx.store.getAll()) if (doc.folderId === id) await tx.store.put({ ...doc, folderId: undefined })
  await tx.done
  await (await getExtra()).delete('folders', id)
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

/** 시험 배포에서 남은 자리까지 비웁니다. */
const clearTrialStores = (db: IDBPDatabase<DoitgoDB>): Promise<void>[] =>
  (['folders', 'versions'] as const).filter((name) => (Array.from(db.objectStoreNames) as string[]).includes(name)).map((name) => db.clear(name))

export async function clearDocuments(): Promise<void> {
  const [db, extra] = await Promise.all([getDb(), getExtra()])
  await Promise.all([db.clear('documents'), extra.clear('versions'), extra.clear('folders'), extra.clear('drafts'), extra.clear('snapshots'), ...clearTrialStores(db)])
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
  const [db, extra] = await Promise.all([getDb(), getExtra()])
  await Promise.all([
    db.clear('documents'),
    db.clear('signatures'),
    db.clear('activity'),
    db.clear('settings'),
    ...clearTrialStores(db),
    ...(['folders', 'versions', 'snapshots', 'drafts', 'fonts'] as const).map((name) => extra.clear(name)),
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
  const [db, extra] = await Promise.all([getDb(), getExtra()])
  const [docs, versions, signatures, activity] = await Promise.all([
    db.getAll('documents'),
    extra.getAll('versions'),
    db.getAll('signatures'),
    db.count('activity'),
  ])
  const bytes = [...docs, ...versions, ...signatures].reduce((sum, item) => sum + (item.blob?.size ?? 0), 0)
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
  folders: Folder[]
  versions: DocumentVersion[]
}

export async function exportAll(): Promise<DataDump> {
  const [db, extra] = await Promise.all([getDb(), getExtra()])
  const [documents, signatures, activity, settings, folders, versions] = await Promise.all([
    db.getAll('documents'),
    db.getAll('signatures'),
    db.getAll('activity'),
    db.getAll('settings'),
    extra.getAll('folders'),
    extra.getAll('versions'),
  ])
  return { documents, signatures, activity, settings, folders, versions }
}

/** 백업 내용을 더합니다. 같은 id는 덮어쓰고 나머지는 그대로 둡니다. */
export async function importAll(dump: DataDump): Promise<void> {
  const [db, extra] = await Promise.all([getDb(), getExtra()])
  const more = extra.transaction(['folders', 'versions'], 'readwrite')
  await Promise.all([
    ...dump.folders.map((item) => more.objectStore('folders').put(item)),
    ...dump.versions.map((item) => more.objectStore('versions').put(item)),
    more.done,
  ])
  // 내용이 다른 문서를 덮어쓸 때는 지금 내용을 버전 기록에 남깁니다.
  const fresh: StoredDocument[] = []
  for (const item of dump.documents) {
    const current = await db.get('documents', item.id)
    if (current && !(await sameBlob(current.blob, item.blob))) await replaceDocument(item)
    else fresh.push(item)
  }
  const tx = db.transaction(['documents', 'signatures', 'activity', 'settings'], 'readwrite')
  await Promise.all([
    ...fresh.map((item) => tx.objectStore('documents').put(item)),
    ...dump.signatures.map((item) => tx.objectStore('signatures').put(item)),
    ...dump.activity.map((item) => tx.objectStore('activity').put(item)),
    ...dump.settings.map((item) => tx.objectStore('settings').put(item)),
    tx.done,
  ])
}
