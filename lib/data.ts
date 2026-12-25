'use client'

import useSWR, { mutate } from 'swr'
import {
  getDocument,
  getSettings,
  getSignature,
  listActivity,
  listAllDocuments,
  listDocuments,
  listFolders,
  listSignatures,
  saveSettings,
} from '@/lib/db'
import {
  DEFAULT_SETTINGS,
  type Activity,
  type AppSettings,
  type Folder,
  type StoredDocument,
  type StoredSignature,
} from '@/lib/types'

const swrOptions = { revalidateOnFocus: false, shouldRetryOnError: false } as const

export function useDocuments() {
  return useSWR<StoredDocument[]>('documents', listDocuments, {
    ...swrOptions,
    fallbackData: [],
  })
}

/** 휴지통까지 포함한 전체 목록 */
export function useAllDocuments() {
  return useSWR<StoredDocument[]>('documents-all', listAllDocuments, { ...swrOptions, fallbackData: [] })
}

export function useFolders() {
  return useSWR<Folder[]>('folders', listFolders, { ...swrOptions, fallbackData: [] })
}

export function useSignatures() {
  return useSWR<StoredSignature[]>('signatures', listSignatures, {
    ...swrOptions,
    fallbackData: [],
  })
}

export function useActivity(limit?: number) {
  const result = useSWR<Activity[]>('activity', listActivity, {
    ...swrOptions,
    fallbackData: [],
  })
  return {
    ...result,
    data: limit ? (result.data ?? []).slice(0, limit) : result.data,
  }
}

export function useSettings() {
  return useSWR<AppSettings>('settings', getSettings, {
    ...swrOptions,
    fallbackData: DEFAULT_SETTINGS,
  })
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<void> {
  await saveSettings(patch)
  await mutate('settings')
}

const DOCUMENT_KEY_PREFIX = 'document:'
const SIGNATURE_KEY_PREFIX = 'signature:'

export function useStoredDocument(id: string | null | undefined) {
  return useSWR<StoredDocument | undefined>(
    id ? `${DOCUMENT_KEY_PREFIX}${id}` : null,
    (key: string) => getDocument(key.slice(DOCUMENT_KEY_PREFIX.length)),
    swrOptions,
  )
}

export function useStoredSignature(id: string | null | undefined) {
  return useSWR<StoredSignature | undefined>(
    id ? `${SIGNATURE_KEY_PREFIX}${id}` : null,
    (key: string) => getSignature(key.slice(SIGNATURE_KEY_PREFIX.length)),
    swrOptions,
  )
}

export async function revalidateDocuments(): Promise<void> {
  await Promise.all([mutate('documents'), mutate('documents-all'), mutate('folders'), mutate('activity'), mutate('storage-summary')])
}

export async function revalidateSignatures(): Promise<void> {
  await Promise.all([mutate('signatures'), mutate('storage-summary')])
}

export async function revalidateActivity(): Promise<void> {
  await mutate('activity')
}

export { mutate }
