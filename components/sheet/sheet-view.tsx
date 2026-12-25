'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { PageHeader } from '@/components/doitgo/page-header'
import { SheetEditor } from '@/components/sheet/sheet-editor'
import { useStoredDocument } from '@/lib/data'
import { tr } from '@/lib/i18n'

export function SheetView() {
  const docId = useSearchParams().get('doc')
  const { data: stored, isLoading } = useStoredDocument(docId)
  const [initial, setInitial] = useState<{ name: string; bytes: Uint8Array } | null>(null)
  useEffect(() => {
    let cancelled = false
    if (stored) void stored.blob.arrayBuffer().then((buffer) => {
      if (!cancelled) setInitial({ name: stored.name, bytes: new Uint8Array(buffer) })
    })
    return () => {
      cancelled = true
    }
  }, [stored])
  return (
    <div>
      <PageHeader eyebrow="Spreadsheet" title={tr("Excel 편집")} description={tr("XLSX를 열어 고친 셀만 바꾸고 원본 서식은 그대로 저장합니다. 파일은 서버로 전송되지 않습니다.")} />
      {docId && !isLoading && !stored ? <p role="alert" className="mt-4 text-[13px] text-muted-foreground">{tr("이 브라우저에서 문서를 찾지 못했습니다. 파일을 직접 선택해 주세요.")}</p> : null}
      <SheetEditor initial={initial} />
    </div>
  )
}
