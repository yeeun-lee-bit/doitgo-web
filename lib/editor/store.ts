'use client'

import { create } from 'zustand'
import { uid } from '@/lib/format'
import type {
  EditorPage,
  EditorSnapshot,
  EditorTool,
  Overlay,
  PendingSignature,
  SignatureOverlay,
  TextOverlay,
} from './types'
import { tr } from '@/lib/i18n'

const MAX_HISTORY = 60
export const DEFAULT_TEXT = tr("텍스트를 입력하세요")

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

type EditorStore = {
  pages: EditorPage[]
  overlays: Overlay[]
  past: EditorSnapshot[]
  future: EditorSnapshot[]
  selectedId: string | null
  activePageId: string | null
  tool: EditorTool
  pendingSignature: PendingSignature | null
  zoom: number
  textFocusToken: number
  editVersion: number

  init: (pages: EditorPage[]) => void
  setTool: (tool: EditorTool) => void
  setPendingSignature: (signature: PendingSignature | null) => void
  selectOverlay: (id: string | null) => void
  setActivePage: (id: string | null) => void
  setZoom: (zoom: number) => void
  requestTextFocus: () => void

  pushHistory: () => void
  undo: () => void
  redo: () => void

  addTextOverlay: (input: { pageId: string; cx: number; cy: number }) => string
  addSignatureOverlay: (input: {
    pageId: string
    cx: number
    cy: number
    signature: PendingSignature
  }) => string
  patchOverlay: (id: string, patch: Partial<TextOverlay> | Partial<SignatureOverlay>) => void
  deleteOverlay: (id: string) => void
  duplicateOverlay: (id: string) => string | null

  rotatePage: (pageId: string, delta: 90 | 180 | 270) => void
  movePage: (fromIndex: number, toIndex: number) => void
  deletePage: (pageId: string) => void
}

function snapshotOf(state: Pick<EditorStore, 'pages' | 'overlays'>): EditorSnapshot {
  return { pages: state.pages, overlays: state.overlays }
}

function rotateOverlayCenter(overlay: Overlay, delta: 90 | 180 | 270): Overlay {
  if (delta === 90) return { ...overlay, cx: 1 - overlay.cy, cy: overlay.cx }
  if (delta === 270) return { ...overlay, cx: overlay.cy, cy: 1 - overlay.cx }
  return { ...overlay, cx: 1 - overlay.cx, cy: 1 - overlay.cy }
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  pages: [],
  overlays: [],
  past: [],
  future: [],
  selectedId: null,
  activePageId: null,
  tool: 'select',
  pendingSignature: null,
  zoom: 1,
  textFocusToken: 0,
  editVersion: 0,

  init: (pages) =>
    set({
      pages,
      overlays: [],
      past: [],
      future: [],
      selectedId: null,
      activePageId: pages[0]?.id ?? null,
      tool: 'select',
      pendingSignature: null,
      zoom: 1,
      textFocusToken: 0,
      editVersion: 0,
    }),

  setTool: (tool) =>
    set((state) => ({
      tool,
      pendingSignature: tool === 'signature' ? state.pendingSignature : null,
      selectedId: tool === 'select' ? state.selectedId : null,
    })),

  setPendingSignature: (signature) => set({ pendingSignature: signature }),
  selectOverlay: (id) => set({ selectedId: id }),
  setActivePage: (id) => set({ activePageId: id }),
  setZoom: (zoom) => set({ zoom: clamp(Number.isFinite(zoom) ? zoom : 1, 0.4, 2.5) }),
  requestTextFocus: () =>
    set((state) => ({ textFocusToken: state.textFocusToken + 1 })),

  pushHistory: () =>
    set((state) => ({
      past: [...state.past.slice(-(MAX_HISTORY - 1)), snapshotOf(state)],
      future: [],
      editVersion: state.editVersion + 1,
    })),

  undo: () =>
    set((state) => {
      const previous = state.past[state.past.length - 1]
      if (!previous) return state
      const selectedStillExists =
        state.selectedId && previous.overlays.some((overlay) => overlay.id === state.selectedId)
      const activeStillExists =
        state.activePageId && previous.pages.some((page) => page.id === state.activePageId)
      return {
        ...previous,
        past: state.past.slice(0, -1),
        future: [snapshotOf(state), ...state.future].slice(0, MAX_HISTORY),
        editVersion: state.editVersion + 1,
        selectedId: selectedStillExists ? state.selectedId : null,
        activePageId: activeStillExists ? state.activePageId : (previous.pages[0]?.id ?? null),
      }
    }),

  redo: () =>
    set((state) => {
      const next = state.future[0]
      if (!next) return state
      const selectedStillExists =
        state.selectedId && next.overlays.some((overlay) => overlay.id === state.selectedId)
      const activeStillExists =
        state.activePageId && next.pages.some((page) => page.id === state.activePageId)
      return {
        ...next,
        past: [...state.past, snapshotOf(state)].slice(-MAX_HISTORY),
        future: state.future.slice(1),
        editVersion: state.editVersion + 1,
        selectedId: selectedStillExists ? state.selectedId : null,
        activePageId: activeStillExists ? state.activePageId : (next.pages[0]?.id ?? null),
      }
    }),

  addTextOverlay: ({ pageId, cx, cy }) => {
    const state = get()
    state.pushHistory()
    const id = uid('ov')
    const overlay: TextOverlay = {
      id,
      type: 'text',
      pageId,
      cx: clamp(cx, 0.08, 0.92),
      cy: clamp(cy, 0.05, 0.95),
      widthPt: 170,
      fontSize: 14,
      bold: false,
      color: 'ink',
      align: 'left',
      text: DEFAULT_TEXT,
    }
    set((current) => ({
      overlays: [...current.overlays, overlay],
      selectedId: id,
      activePageId: pageId,
      tool: 'select',
    }))
    return id
  },

  addSignatureOverlay: ({ pageId, cx, cy, signature }) => {
    const state = get()
    state.pushHistory()
    const id = uid('ov')
    const overlay: SignatureOverlay = {
      id,
      type: 'signature',
      pageId,
      cx: clamp(cx, 0.08, 0.92),
      cy: clamp(cy, 0.06, 0.94),
      widthPt: 130,
      aspect: signature.aspect || 3,
      src: signature.src,
      name: signature.name,
      signatureId: signature.id,
    }
    set((current) => ({
      overlays: [...current.overlays, overlay],
      selectedId: id,
      activePageId: pageId,
      tool: 'select',
      pendingSignature: null,
    }))
    return id
  },

  patchOverlay: (id, patch) =>
    set((state) => ({
      overlays: state.overlays.map((overlay) =>
        overlay.id === id ? ({ ...overlay, ...patch } as Overlay) : overlay,
      ),
    })),

  deleteOverlay: (id) => {
    const state = get()
    if (!state.overlays.some((overlay) => overlay.id === id)) return
    state.pushHistory()
    set((current) => ({
      overlays: current.overlays.filter((overlay) => overlay.id !== id),
      selectedId: current.selectedId === id ? null : current.selectedId,
    }))
  },

  duplicateOverlay: (id) => {
    const state = get()
    const source = state.overlays.find((overlay) => overlay.id === id)
    if (!source) return null
    state.pushHistory()
    const newId = uid('ov')
    const clone = {
      ...source,
      id: newId,
      cx: clamp(source.cx + 0.035, 0.02, 0.98),
      cy: clamp(source.cy + 0.035, 0.02, 0.98),
    } as Overlay
    set((current) => ({
      overlays: [...current.overlays, clone],
      selectedId: newId,
    }))
    return newId
  },

  rotatePage: (pageId, delta) => {
    const state = get()
    if (!state.pages.some((page) => page.id === pageId)) return
    state.pushHistory()
    set((current) => ({
      pages: current.pages.map((page) =>
        page.id === pageId ? { ...page, rotation: (page.rotation + delta) % 360 } : page,
      ),
      overlays: current.overlays.map((overlay) =>
        overlay.pageId === pageId ? rotateOverlayCenter(overlay, delta) : overlay,
      ),
      activePageId: pageId,
    }))
  },

  movePage: (fromIndex, toIndex) => {
    const state = get()
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= state.pages.length ||
      toIndex >= state.pages.length
    ) {
      return
    }
    state.pushHistory()
    set((current) => {
      const pages = [...current.pages]
      const [moved] = pages.splice(fromIndex, 1)
      pages.splice(toIndex, 0, moved)
      return { pages }
    })
  },

  deletePage: (pageId) => {
    const state = get()
    if (state.pages.length <= 1) return
    if (!state.pages.some((page) => page.id === pageId)) return
    state.pushHistory()
    set((current) => {
      const index = current.pages.findIndex((page) => page.id === pageId)
      const pages = current.pages.filter((page) => page.id !== pageId)
      const overlays = current.overlays.filter((overlay) => overlay.pageId !== pageId)
      const nextActive =
        current.activePageId === pageId
          ? (pages[Math.min(index, pages.length - 1)]?.id ?? null)
          : current.activePageId
      return {
        pages,
        overlays,
        activePageId: nextActive,
        selectedId:
          current.selectedId && overlays.some((overlay) => overlay.id === current.selectedId)
            ? current.selectedId
            : null,
      }
    })
  },
}))
