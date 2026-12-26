import { Suspense } from 'react'
import type { Metadata } from 'next'
import { SheetView } from '@/components/sheet/sheet-view'

export const metadata: Metadata = {
  title: 'Excel 편집',
  description: 'XLSX 문서를 브라우저에서 열어 셀, 수식, 서식, 시트를 고치고 원본 서식을 유지해 저장합니다. CSV와 PDF로도 내보냅니다.',
}

export default function SheetPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-[3px] bg-muted" />}>
      <SheetView />
    </Suspense>
  )
}
