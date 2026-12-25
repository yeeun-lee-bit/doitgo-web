import { fileExtension } from '@/lib/format'
import type { StoredDocument } from '@/lib/types'
import { tr } from '@/lib/i18n'

export const isPdfDocument = (doc: Pick<StoredDocument, 'mime' | 'name'>) => doc.mime === 'application/pdf' || fileExtension(doc.name) === 'pdf'

/** 형식에 맞는 화면. 편집기가 없는 형식은 할 수 있는 작업(변환)으로 안내합니다. */
export function openTarget(doc: StoredDocument): { href: string; label: string } | null {
  if (isPdfDocument(doc)) {
    if (doc.kind === 'application') return { href: `/app/validate?doc=${doc.id}`, label: tr("검증") }
    return { href: `/editor?doc=${doc.id}`, label: tr("편집") }
  }
  const extension = fileExtension(doc.name)
  if (extension === 'hwp' || extension === 'hwpx') return { href: `/app/hwp?doc=${doc.id}`, label: tr("편집") }
  if (extension === 'xlsx' || extension === 'csv') return { href: `/app/sheet?doc=${doc.id}`, label: tr("편집") }
  if (['docx', 'pptx', 'txt'].includes(extension)) return { href: `/app/convert?doc=${doc.id}`, label: tr("변환") }
  return null
}
