import { Suspense } from 'react'
import type { Metadata } from 'next'
import { HwpView } from '@/components/hwp/hwp-view'

export const metadata: Metadata = {
  title: '한글 문서 편집',
  description: 'HWP·HWPX 문서를 브라우저에서 열어 글자와 표 칸을 고치고 HWP·HWPX·PDF로 저장합니다. 파일 형식과 구조도 검사할 수 있습니다.',
}

export default function HwpPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-[3px] bg-muted" />}>
      <HwpView />
    </Suspense>
  )
}
