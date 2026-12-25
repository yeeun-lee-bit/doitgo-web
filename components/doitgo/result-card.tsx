import Link from 'next/link'
import type { ReactNode } from 'react'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { downloadBlob } from '@/lib/documents'
import { tr } from '@/lib/i18n'

export type ResultCardData = {
  blob: Blob
  name: string
  summary: string
  savedDocId?: string
}

export function ResultCard({
  result,
  note,
  extra,
}: {
  result: ResultCardData
  note?: ReactNode
  extra?: ReactNode
}) {
  return (
    <div className="mt-5 rounded-[4px] border border-foreground bg-muted/40 p-4 sm:p-5">
      
      <p className="eyebrow">{tr("완료")}</p>
      <p className="mt-2 break-all text-[15px] font-semibold">{result.name}</p>
      <p className="mt-1 text-pretty text-[14px] leading-relaxed text-muted-foreground">
        
        {result.summary}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        
        <Button type="button" size="sm" onClick={() => downloadBlob(result.blob, result.name)}>
          
          <Download aria-hidden="true" className="size-3.5" />{tr("내려받기")}</Button>
        {result.savedDocId ? (
          <Link
            href="/app/documents"
            className="inline-flex h-7 items-center rounded-[3px] border border-border bg-background px-2.5 text-[0.8rem] font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            {tr("내 문서에서 보기")}</Link>
        ) : null}
        {extra}
      </div>
      {note ? (
        <p className="mt-3 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">{note}</p>
      ) : null}
    </div>
  )
}
