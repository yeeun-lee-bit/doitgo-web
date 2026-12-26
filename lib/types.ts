import { tr } from '@/lib/i18n'
export type DocumentKind = 'pdf' | 'application' | 'report' | 'converted' | 'formatted' | 'file'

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
  folderId?: string
  favorite?: boolean
  /** 휴지통으로 옮긴 시각. 직접 비우기 전에는 지우지 않습니다. */
  trashedAt?: number
}

export type Folder = { id: string; name: string; createdAt: number }

/** 덮어 저장하기 직전의 내용 */
export type DocumentVersion = { id: string; docId: string; blob: Blob; size: number; pageCount?: number; createdAt: number }

export const DOCUMENT_KIND_LABEL: Record<DocumentKind, string> = {
  pdf: 'PDF',
  application: tr("지원서"),
  report: tr("리포트"),
  converted: tr("변환본"),
  formatted: tr("서식 문서"),
  file: tr("문서 파일"),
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
  | 'batch'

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
  batch: tr("일괄 처리"),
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
