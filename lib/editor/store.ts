'use client'

import { create } from 'zustand'
import { uid } from '@/lib/format'
import type {
  EditorPage,
  EditorSnapshot,
  EditorTool,
  FormValue,
  Overlay,
  PageDecor,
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
  formValues: Record<string, FormValue>
  decor: PageDecor | null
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
  /** 표시·가림·양식 칸·본문 수정처럼 모양이 정해진 요소를 넣습니다. */
  addOverlay: (overlay: Overlay, focusText?: boolean) => void
  addOverlays: (overlays: Overlay[]) => void
  patchOverlay: (id: string, patch: Partial<Overlay>) => void
  setFormValue: (name: string, value: FormValue) => void
  setDecor: (decor: PageDecor | null) => void
  deleteOverlay: (id: string) => void
  duplicateOverlay: (id: string) => string | null

  rotatePage: (pageId: string, delta: 90 | 180 | 270) => void
  movePage: (fromIndex: number, toIndex: number) => void
  deletePage: (pageId: string) => void
  duplicatePage: (pageId: string) => void
  addBlankPage: (afterPageId: string, size: { width: number; height: number }) => void
}

function snapshotOf(state: Pick<EditorStore, 'pages' | 'overlays' | 'formValues' | 'decor'>): EditorSnapshot {
  return { pages: state.pages, overlays: state.overlays, formValues: state.formValues, decor: state.decor }
}

function rotatePoint(x: number, y: number, delta: 90 | 180 | 270): [number, number] {
  return delta === 90 ? [1 - y, x] : delta === 270 ? [y, 1 - x] : [1 - x, 1 - y]
}

function rotateOverlay(overlay: Overlay, delta: 90 | 180 | 270): Overlay {
  const [cx, cy] = rotatePoint(overlay.cx, overlay.cy, delta)
  if ((overlay.type === 'redact' || overlay.type === 'field') && delta !== 180) {
    return { ...overlay, cx, cy, widthPt: overlay.heightPt, heightPt: overlay.widthPt }
  }
  if (overlay.type === 'text' && overlay.replaces) {
    const { cover } = overlay.replaces
    const [x, y] = rotatePoint(cover.left + cover.width / 2, cover.top + cover.height / 2, delta)
    const [width, height] = delta === 180 ? [cover.width, cover.height] : [cover.height, cover.width]
    return {
      ...overlay, cx, cy, turn: ((overlay.turn ?? 0) + delta) % 360,
      replaces: { ...overlay.replaces, cover: { ...cover, left: x - width / 2, top: y - height / 2, width, height } },
    }
  }
  return { ...overlay, cx, cy }
}

export const useEditorStore = create<EditorStore>((set, get) => ({
  pages: [],
  overlays: [],
  formValues: {},
  decor: null,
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
      formValues: {},
      decor: null,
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

  addOverlay: (overlay, focusText = false) => {
    get().pushHistory()
    set((current) => ({
      overlays: [...current.overlays, overlay],
      selectedId: overlay.id,
      activePageId: overlay.pageId,
      tool: overlay.type === 'redact' ? 'redact' : overlay.type === 'mark' ? 'mark' : focusText ? current.tool : 'select',
      textFocusToken: focusText ? current.textFocusToken + 1 : current.textFocusToken,
    }))
  },

  addOverlays: (overlays) => {
    if (overlays.length === 0) return
    get().pushHistory()
    set((current) => ({ overlays: [...current.overlays, ...overlays] }))
  },

  setFormValue: (name, value) => set((state) => ({ formValues: { ...state.formValues, [name]: value } })),

  setDecor: (decor) => {
    get().pushHistory()
    set({ decor })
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
    // 본문을 고친 요소의 사본은 원본 글자를 다시 지우지 않는 일반 글자로 만듭니다.
    const clone = {
      ...source,
      ...(source.type === 'text' ? { replaces: undefined } : {}),
      ...(source.type === 'field' ? { name: `${source.name}_2` } : {}),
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
        overlay.pageId === pageId ? rotateOverlay(overlay, delta) : overlay,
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

  duplicatePage: (pageId) => {
    const state = get()
    const index = state.pages.findIndex((page) => page.id === pageId)
    if (index < 0) return
    state.pushHistory()
    const copy = { ...state.pages[index], id: uid('page') }
    set((current) => ({
      pages: [...current.pages.slice(0, index + 1), copy, ...current.pages.slice(index + 1)],
      overlays: [
        ...current.overlays,
        ...current.overlays
          .filter((overlay) => overlay.pageId === pageId && overlay.type !== 'field')
          .map((overlay) => ({ ...overlay, id: uid('ov'), pageId: copy.id })),
      ],
      activePageId: copy.id,
    }))
  },

  addBlankPage: (afterPageId, size) => {
    const state = get()
    const index = state.pages.findIndex((page) => page.id === afterPageId)
    state.pushHistory()
    const page: EditorPage = { id: uid('page'), sourceIndex: -1, rotation: 0, blank: size }
    set((current) => ({
      pages: [...current.pages.slice(0, index + 1), page, ...current.pages.slice(index + 1)],
      activePageId: page.id,
    }))
  },
}))
