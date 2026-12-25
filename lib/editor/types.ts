export type EditorPage = {
  id: string
  sourceIndex: number
  /** Additional clockwise rotation in degrees (0, 90, 180, 270) on top of the source page rotation. */
  rotation: number
}

export type TextColor = 'ink' | 'gray' | 'white'

export type TextOverlay = {
  id: string
  type: 'text'
  pageId: string
  /** Normalized center of the overlay in the displayed page (top-left origin). */
  cx: number
  cy: number
  widthPt: number
  fontSize: number
  bold: boolean
  color: TextColor
  align: 'left' | 'center'
  text: string
}

export type SignatureOverlay = {
  id: string
  type: 'signature'
  pageId: string
  cx: number
  cy: number
  widthPt: number
  /** width / height ratio of the signature image. */
  aspect: number
  src: string
  name?: string
  signatureId?: string
}

export type Overlay = TextOverlay | SignatureOverlay

export type EditorTool = 'select' | 'text' | 'signature'

export type EditorSnapshot = {
  pages: EditorPage[]
  overlays: Overlay[]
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
}
