import { fileExtension } from '@/lib/format'

// 화면이 형식만 확인할 때 큰 변환 엔진까지 받지 않도록 따로 둡니다.
export type SourceFormat = 'pdf' | 'docx' | 'xlsx' | 'pptx' | 'hwp' | 'hwpx' | 'txt' | 'csv'
export type TargetFormat = 'pdf' | 'docx' | 'xlsx' | 'hwpx' | 'hwp' | 'txt' | 'csv'

/** high: 배치까지 유지, medium: 내용·표 구조 유지, low: 글 위주 */
export type Fidelity = 'high' | 'medium' | 'low'

export const CONVERSIONS: Record<SourceFormat, Partial<Record<TargetFormat, Fidelity>>> = {
  hwp: { pdf: 'high', hwpx: 'high', docx: 'medium', xlsx: 'low', txt: 'low' },
  hwpx: { pdf: 'high', hwp: 'high', docx: 'medium', xlsx: 'low', txt: 'low' },
  pdf: { hwpx: 'high', hwp: 'high', docx: 'medium', xlsx: 'low', txt: 'low' },
  docx: { pdf: 'medium', hwpx: 'medium', hwp: 'medium', xlsx: 'low', txt: 'low' },
  xlsx: { pdf: 'high', hwpx: 'medium', docx: 'medium', csv: 'low', txt: 'low' },
  pptx: { pdf: 'low', docx: 'low', hwpx: 'low', txt: 'low' },
  csv: { xlsx: 'medium', pdf: 'medium', hwpx: 'medium', docx: 'medium', txt: 'low' },
  txt: { pdf: 'medium', docx: 'medium', hwpx: 'medium', hwp: 'medium' },
}

export const MIME: Record<TargetFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  hwpx: 'application/hwp+zip',
  hwp: 'application/x-hwp',
  txt: 'text/plain;charset=utf-8',
  csv: 'text/csv;charset=utf-8',
}

export const sourceMime = (source: SourceFormat): string =>
  source === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : MIME[source]

export function detectSource(name: string, bytes: Uint8Array): SourceFormat | null {
  const extension = fileExtension(name)
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b
  const ole = bytes[0] === 0xd0 && bytes[1] === 0xcf
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) return 'pdf'
  if (zip && (['docx', 'xlsx', 'pptx', 'hwpx'] as string[]).includes(extension)) return extension as SourceFormat
  if ((ole || !zip) && extension === 'hwp') return 'hwp'
  if (zip && extension === 'hwp') return 'hwpx'
  if (extension === 'csv' || extension === 'tsv') return 'csv'
  if (extension === 'txt' || extension === 'md') return 'txt'
  if (ole && ['docx', 'xlsx', 'pptx'].includes(extension)) return extension as SourceFormat
  return null
}
