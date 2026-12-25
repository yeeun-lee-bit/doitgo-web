import { deleteDraftValue, loadDraftValue, saveDraftValue } from '@/lib/draft-store'
import type { EditorSnapshot } from './types'

const key = (docId: string) => `editor:${docId}`

export const loadDraft = (docId: string) => loadDraftValue<EditorSnapshot>(key(docId))
export const saveDraft = (docId: string, draft: EditorSnapshot, leaving = false) =>
  saveDraftValue(key(docId), draft, leaving)
export const clearDraft = (docId: string) => deleteDraftValue(key(docId))
