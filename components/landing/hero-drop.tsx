'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { LoaderCircle } from 'lucide-react'
import { MascotFace } from '@/components/doitgo/mascot'
import { OPEN_ACCEPT, useOpenDocument } from '@/components/doitgo/use-open-document'
import { openTarget } from '@/lib/open'
import { cn } from '@/lib/utils'
import { tr, type Locale } from '@/lib/i18n'

/** 첫 화면의 파일 놓는 자리. 캐릭터의 몸이 곧 종이이고, 화면 어디에 놓아도 받습니다. */
export function HeroDrop({ locale }: { locale: Locale }) {
  const router = useRouter()
  const { element, busy, open } = useOpenDocument(locale)
  const [dragging, setDragging] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)
  const working = busy || leaving

  const take = async (files: FileList | null | undefined) => {
    const file = files?.[0]
    if (!file || working) return
    const saved = await open(file)
    if (!saved) return
    setLeaving(true)
    router.push(openTarget(saved)?.href ?? '/app/documents')
  }
  const takeRef = useRef(take)
  takeRef.current = take

  useEffect(() => {
    const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false
    const over = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      setDragging(true)
    }
    const leave = (event: DragEvent) => {
      if (event.relatedTarget === null) setDragging(false)
    }
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      setDragging(false)
      void takeRef.current(event.dataTransfer?.files)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [])

  return (
    <div>
      {element}
      <label
        data-hero-drop
        className={cn(
          'group relative flex cursor-pointer flex-col items-center justify-center rounded-[28px] rounded-tr-none border-[3px] border-foreground px-6 pb-8 pt-6 text-center transition-colors focus-within:ring-4 focus-within:ring-ring/25 sm:pb-10 sm:pt-8 lg:min-h-[440px] xl:min-h-[480px]',
          dragging ? 'bg-muted' : 'bg-background hover:bg-muted/50',
          working && 'pointer-events-none',
        )}
      >
        {/* 접힌 귀퉁이: 캐릭터의 모자이자 종이의 표시 */}
        <span aria-hidden="true" className="absolute -right-[3px] -top-[3px] block size-14 bg-background sm:size-20">
          <svg viewBox="0 0 80 80" className="size-full"><path d="M1.5 1.5v65a12 12 0 0 0 12 12h65z" fill="#0c0c0c" stroke="#0c0c0c" strokeWidth="3" strokeLinejoin="round" /></svg>
        </span>
        <input
          ref={input}
          type="file"
          accept={OPEN_ACCEPT}
          disabled={working}
          className="sr-only"
          onChange={(event) => {
            void take(event.target.files)
            event.target.value = ''
          }}
        />
        <svg aria-hidden="true" viewBox="12 20 38 32" className="h-24 w-auto sm:h-32 xl:h-40"><MascotFace awake={dragging || working} /></svg>
        <span className="mt-5 block text-[19px] font-bold tracking-[-0.03em] sm:text-[22px]">
          {working ? t('문서를 여는 중입니다') : dragging ? t('여기에 놓으세요') : t('문서를 끌어다 놓으세요')}
        </span>
        <span className="mt-1.5 block text-pretty text-[14px] leading-relaxed text-muted-foreground">
          {t('PDF, 한글, Word, Excel, PowerPoint 파일을 50MB까지 엽니다')}
        </span>
        <span className="mt-5 inline-flex h-12 items-center gap-2 rounded-[4px] bg-foreground px-6 text-[15px] font-semibold text-background transition-opacity group-hover:opacity-85">
          {working ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : null}
          {t('파일 선택')}
        </span>
      </label>
      <p role="status" className="sr-only">{working ? t('문서를 여는 중입니다') : ''}</p>
    </div>
  )
}
