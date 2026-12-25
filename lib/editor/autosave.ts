import { getSetting, setSetting, deleteSetting } from '@/lib/db'
import type { EditorSnapshot } from './types'

const key = (docId: string) => `editor:${docId}`

export const loadDraft = (docId: string) => getSetting<EditorSnapshot | null>(key(docId), null)
export const saveDraft = (docId: string, draft: EditorSnapshot) => setSetting(key(docId), draft)
export const clearDraft = (docId: string) => deleteSetting(key(docId))
