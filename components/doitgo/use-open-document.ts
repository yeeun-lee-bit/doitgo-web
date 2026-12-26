'use client'

import { useState } from 'react'
import { usePdfIntake } from '@/components/pdf/use-pdf-intake'
import { useToast } from '@/components/doitgo/toast'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { detectSource, sourceMime } from '@/lib/convert/source'
import { blobFromBytes, saveOutputDocument } from '@/lib/documents'
import { describePdfError } from '@/lib/pdf/pdfjs'
import type { StoredDocument } from '@/lib/types'
import { tr, type Locale } from '@/lib/i18n'

export const OPEN_ACCEPT = '.pdf,.hwp,.hwpx,.docx,.xlsx,.pptx,.txt,.csv'

/** 첫 화면과 작업 홈이 함께 쓰는 '문서 열기'. 파일은 이 브라우저의 내 문서에만 저장합니다. */
export function useOpenDocument(locale?: Locale) {
  const { toast } = useToast()
  const { element, prepare } = usePdfIntake()
  const [busy, setBusy] = useState(false)
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)

  const open = async (file: File): Promise<StoredDocument | null> => {
    if (busy) return null
    setBusy(true)
    try {
      if (file.size > MAX_FILE_SIZE) throw new Error(t('파일당 50MB 이하만 사용할 수 있습니다.'))
      const bytes = new Uint8Array(await file.arrayBuffer())
      const source = detectSource(file.name, bytes)
      if (!source) {
        toast({
          title: t('지원하지 않는 형식입니다'),
          description: t('PDF, HWP, HWPX, Word, Excel, PowerPoint, 텍스트 파일을 열 수 있습니다. 이미지 → PDF 변환은 파일 변환 화면에서 이용하세요.'),
          tone: 'error',
        })
        return null
      }
      const pdf = source === 'pdf' ? await prepare(file) : null
      if (source === 'pdf' && !pdf) return null
      return await saveOutputDocument({
        name: file.name,
        blob: blobFromBytes(pdf?.bytes ?? bytes, sourceMime(source)),
        kind: pdf ? 'pdf' : 'file',
        pageCount: pdf?.pageCount,
        download: false,
        activity: { type: 'open', title: file.name, detail: pdf ? t('PDF {0}페이지', [pdf.pageCount]) : source.toUpperCase() },
      })
    } catch (error) {
      console.error('[DOITGO] open failed', error)
      toast({ title: t('파일을 열지 못했습니다'), description: describePdfError(error), tone: 'error' })
      return null
    } finally {
      setBusy(false)
    }
  }

  return { element, busy, open }
}
