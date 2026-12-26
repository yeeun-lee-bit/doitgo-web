import { strFromU8, strToU8, zipSync, type Zippable } from 'fflate'
import { exportAll, importAll, type DataDump } from '@/lib/db'
import { safeUnzip } from '@/lib/inspect/zip'
import { tr } from '@/lib/i18n'

const MAX_BACKUP = 200 * 1024 * 1024

export async function createBackup(): Promise<Blob> {
  const dump = await exportAll()
  const files: Zippable = {}
  let total = 0
  const pack = async <T extends { id: string; blob: Blob }>(folder: string, items: T[]) => {
    const out = []
    for (const { blob, ...rest } of items) {
      total += blob.size
      if (total > MAX_BACKUP) throw new Error(tr("백업 가능한 용량(200MB)을 넘었습니다. 문서를 내려받아 정리해 주세요."))
      const path: string = `${folder}/${out.length}`
      files[path] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }]
      out.push({ ...rest, path, type: blob.type })
    }
    return out
  }
  const manifest = {
    app: 'DOITGO',
    version: 2,
    documents: await pack('documents', dump.documents),
    signatures: await pack('signatures', dump.signatures),
    activity: dump.activity,
    settings: dump.settings,
    folders: dump.folders,
    versions: await pack('versions', dump.versions),
  }
  files['manifest.json'] = strToU8(JSON.stringify(manifest))
  return new Blob([zipSync(files).slice().buffer], { type: 'application/zip' })
}

type Packed = { id: string; path: string; type: string; name: string }

export async function restoreBackup(file: File): Promise<{ documents: number; signatures: number }> {
  if (file.size > MAX_BACKUP + 10 * 1024 * 1024) throw new Error(tr("백업 파일이 너무 큽니다."))
  const invalid = new Error(tr("DOITGO 백업 파일이 아니거나 손상되었습니다."))
  let entries
  let manifest
  try {
    entries = safeUnzip(new Uint8Array(await file.arrayBuffer()), () => true)
    manifest = JSON.parse(strFromU8(entries['manifest.json']))
  } catch {
    throw invalid
  }
  const lists = ['documents', 'signatures', 'activity', 'settings'] as const
  if (!['DOITGO', 'PAPERLY'].includes(manifest?.app) || ![1, 2].includes(manifest.version) || !lists.every((k) => Array.isArray(manifest[k]))) {
    throw invalid
  }
  const unpack = (items: Packed[], needsName = true) =>
    items.map(({ path, type, ...rest }) => {
      const data = entries[path]
      if (!data || typeof rest.id !== 'string' || (needsName && typeof rest.name !== 'string')) throw invalid
      return { ...rest, blob: new Blob([data.slice().buffer], { type }) }
    })
  if (!manifest.activity.every((a: { id?: unknown }) => typeof a?.id === 'string')) throw invalid
  if (!manifest.settings.every((s: { key?: unknown }) => typeof s?.key === 'string')) throw invalid
  const dump = {
    documents: unpack(manifest.documents),
    signatures: unpack(manifest.signatures),
    activity: manifest.activity,
    settings: manifest.settings,
    // 이전 버전(PAPERLY) 백업에는 폴더와 버전 기록이 없습니다.
    folders: Array.isArray(manifest.folders) ? manifest.folders.filter((f: { id?: unknown; name?: unknown }) => typeof f?.id === 'string' && typeof f?.name === 'string') : [],
    versions: Array.isArray(manifest.versions) ? unpack(manifest.versions, false) : [],
  } as unknown as DataDump
  await importAll(dump)
  return { documents: dump.documents.length, signatures: dump.signatures.length }
}
