import { tr } from '@/lib/i18n'
export type DocumentKind = 'pdf' | 'application' | 'report' | 'converted' | 'formatted'

export type StoredDocument = {
  id: string
  name: string
  mime: string
  size: number
  pageCount?: number
  kind: DocumentKind
  blob: Blob
  createdAt: number
  updatedAt: number
  meta?: Record<string, unknown>
}

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  pdf: 'PDF',
  application: tr("지원서"),
  report: tr("리포트"),
  converted: tr("변환본"),
  formatted: tr("서식 문서"),
}

export type StoredSignature = {
  id: string
  name: string
  blob: Blob
  createdAt: number
  width: number
  height: number
}

export type ActivityType =
  | 'open'
  | 'edit'
  | 'sign'
  | 'convert'
  | 'organize'
  | 'inspect'
  | 'format'
  | 'apply'
  | 'validate'

export const ACTIVITY_LABEL: Record<ActivityType, string> = {
  open: tr("열기"),
  edit: tr("편집"),
  sign: tr("서명"),
  convert: tr("변환"),
  organize: tr("페이지 정리"),
  inspect: tr("호환성 검사"),
  format: tr("문서 서식"),
  apply: tr("지원서 작성"),
  validate: tr("제출 전 검증"),
}

export type Activity = {
  id: string
  type: ActivityType
  title: string
  detail?: string
  at: number
  docId?: string
}

export type AppSettings = {
  autoDownload: boolean
  logActivity: boolean
}

export const DEFAULT_SETTINGS: AppSettings = {
  autoDownload: true,
  logActivity: true,
}
