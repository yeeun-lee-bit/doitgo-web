'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, FileText } from 'lucide-react'
import { FileDrop } from '@/components/paperly/file-drop'
import { useToast } from '@/components/paperly/toast'
import { MAX_FILE_SIZE } from '@/lib/constants'
import { pdfBlobFromBytes, saveOutputDocument } from '@/lib/documents'
import { describePdfError } from '@/lib/pdf/pdfjs'
import { usePdfIntake } from '@/components/pdf/use-pdf-intake'
import { tr } from '@/lib/i18n'
import type { Locale } from '@/lib/i18n'

/** 랜딩의 끌어다 놓기 영역. PDF를 고르면 이 브라우저에 저장하고 편집기를 바로 엽니다. */
export function LandingUpload({ locale }: { locale: Locale }) {
  const router = useRouter()
  const { toast } = useToast()
  const [busy, setBusy] = useState(false)
  const { element: passwordPrompt, prepare } = usePdfIntake()
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)

  const openFile = async (file: File) => {
    if (busy) return
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
    if (!isPdf) {
      toast({
        title: t('PDF 파일만 바로 열 수 있습니다'),
        description: t('HWP·Word·Excel 같은 다른 문서는 작업 공간에서 열 수 있습니다.'),
        tone: 'error',
      })
      return
    }
    if (file.size > MAX_FILE_SIZE) {
      toast({
        title: t('파일이 너무 큽니다'),
        description: t('50MB 이하의 PDF를 선택해 주세요.'),
        tone: 'error',
      })
      return
    }
    setBusy(true)
    try {
      const info = await prepare(file)
      if (!info) {
        setBusy(false)
        return
      }
      const saved = await saveOutputDocument({
        name: file.name,
        blob: await pdfBlobFromBytes(info.bytes),
        kind: 'pdf',
        pageCount: info.pageCount,
        download: false,
        activity: {
          type: 'open',
          title: file.name,
          detail: t('PDF {0}페이지', [info.pageCount]),
        },
      })
      router.push(`/editor?doc=${saved.id}`)
    } catch (error) {
      console.error('[DOITGO] landing upload failed', error)
      toast({
        title: t('PDF를 열 수 없습니다'),
        description: describePdfError(error),
        tone: 'error',
      })
      setBusy(false)
    }
  }

  return (
    <div>
      {passwordPrompt}
      <FileDrop
        accept="application/pdf,.pdf"
        disabled={busy}
        onFiles={(files) => {
          const file = files[0]
          if (file) void openFile(file)
        }}
        title={busy ? t('PDF를 여는 중…') : t('PDF를 여기에 놓거나 눌러서 선택하세요')}
        hint={t('최대 50MB · 파일은 서버로 전송되지 않고 이 브라우저 안에서 열립니다')}
        className="border-foreground/25 bg-background py-12 hover:border-foreground sm:py-14"
      />
      <ul className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <li className="inline-flex items-center gap-1.5">
          <FileText aria-hidden="true" className="size-3.5" />
          {t('PDF · 최대 50MB')}
        </li>
        <li className="inline-flex items-center gap-1.5">
          <ArrowRight aria-hidden="true" className="size-3.5" />
          {t('선택하면 바로 편집기가 열립니다')}
        </li>
        <li className="inline-flex items-center gap-1.5">
          {t('가입 없음 · 설치 없음')}
        </li>
      </ul>
    </div>
  )
}
