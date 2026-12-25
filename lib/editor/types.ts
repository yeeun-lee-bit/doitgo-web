export type EditorPage = {
  id: string
  /** 원본 페이지 번호(0부터). 빈 페이지는 -1 */
  sourceIndex: number
  /** Additional clockwise rotation in degrees (0, 90, 180, 270) on top of the source page rotation. */
  rotation: number
  /** 새로 넣은 빈 페이지의 크기(포인트) */
  blank?: { width: number; height: number }
}

export type TextColor = 'ink' | 'gray' | 'white' | 'blue' | 'red'

type OverlayBase = {
  id: string
  pageId: string
  /** Normalized center of the overlay in the displayed page (top-left origin). */
  cx: number
  cy: number
  widthPt: number
  /** 화면 기준 회전. 본문을 고친 뒤 페이지를 돌리면 글자도 함께 돕니다. */
  turn?: number
}

export type TextOverlay = OverlayBase & {
  type: 'text'
  fontSize: number
  bold: boolean
  color: TextColor
  /** 원본 글자색을 유지할 때 쓰는 #rrggbb. 있으면 color보다 우선합니다. */
  customColor?: string
  family?: 'sans' | 'serif'
  align: 'left' | 'center' | 'right'
  text: string
  /** 원본 본문을 고친 요소. 저장할 때 원본 글자를 삭제하고 이 글자를 그립니다. */
  replaces?: {
    text: string
    /** 원본 PDF 좌표의 기준선 */
    span: { x: number; y: number; endX: number; endY: number }
    /** 편집 화면에서 원본 글자를 가릴 영역(표시 페이지 기준 비율)과 배경색 */
    cover: { left: number; top: number; width: number; height: number; color: string }
  }
}

export type SignatureOverlay = OverlayBase & {
  type: 'signature'
  /** width / height ratio of the signature image. */
  aspect: number
  src: string
  name?: string
  signatureId?: string
}

export type MarkShape = 'check' | 'cross' | 'circle' | 'dot' | 'square'

export type MarkOverlay = OverlayBase & {
  type: 'mark'
  shape: MarkShape
  color: TextColor
}

/** 저장할 때 해당 페이지를 이미지로 다시 만들어 아래 내용을 완전히 없앱니다. */
export type RedactOverlay = OverlayBase & {
  type: 'redact'
  heightPt: number
}

/** 저장한 PDF에서 입력할 수 있는 양식 칸 */
export type FieldOverlay = OverlayBase & {
  type: 'field'
  kind: 'text' | 'check'
  heightPt: number
  name: string
}

export type Overlay = TextOverlay | SignatureOverlay | MarkOverlay | RedactOverlay | FieldOverlay

export type EditorTool = 'select' | 'text' | 'signature' | 'edit-text' | 'mark' | 'redact' | 'field-text' | 'field-check'

export type FormValue = string | boolean | string[]

export type PageDecor = {
  header: string
  footer: string
  pageNumber: 'none' | 'n' | 'n/total' | '- n -'
  pageNumberAt: 'bottom-center' | 'bottom-right' | 'top-right'
  fontSize: number
  watermark: string
  watermarkOpacity: number
}

export type EditorSnapshot = {
  pages: EditorPage[]
  overlays: Overlay[]
  formValues?: Record<string, FormValue>
  decor?: PageDecor | null
}

export type PendingSignature = {
  id: string
  name: string
  src: string
  aspect: number
}

export type PageMeta = {
  /** Unrotated page width in PDF points. */
  width: number
  /** Unrotated page height in PDF points. */
  height: number
  /** Rotation stored on the source page. */
  rotate: number
}

export const TEXT_COLOR_VALUE: Record<TextColor, string> = {
  ink: '#111111',
  gray: '#6b6b6b',
  white: '#ffffff',
  blue: '#1a3fae',
  red: '#c81e1e',
}

export const TEXT_LINE_HEIGHT = 1.35
/** 줄 상자 위에서 기준선까지의 거리(글자 크기 대비) */
export const TEXT_BASELINE = 0.9

export const overlayColor = (overlay: { color: TextColor; customColor?: string }) =>
  overlay.customColor ?? TEXT_COLOR_VALUE[overlay.color]

/** 24×24 칸에 그린 표시 모양. 화면과 PDF가 같은 경로를 씁니다. */
export const MARK_PATH: Record<MarkShape, { d: string; fill?: boolean }> = {
  check: { d: 'M4 13 L10 19 L21 5' },
  cross: { d: 'M5 5 L19 19 M19 5 L5 19' },
  circle: { d: 'M22 12 C22 17.523 17.523 22 12 22 C6.477 22 2 17.523 2 12 C2 6.477 6.477 2 12 2 C17.523 2 22 6.477 22 12 Z' },
  dot: { d: 'M17 12 C17 14.761 14.761 17 12 17 C9.239 17 7 14.761 7 12 C7 9.239 9.239 7 12 7 C14.761 7 17 9.239 17 12 Z', fill: true },
  square: { d: 'M3 3 L21 3 L21 21 L3 21 Z', fill: true },
}
