import { Suspense } from 'react'
import type { Metadata } from 'next'
import { ValidateView } from '@/components/validate/validate-view'

export const metadata: Metadata = {
  title: '제출 전 검증',
  description:
    '제출 전에 문서의 누락 항목, 미완성 표시, 개인정보 노출, 서명 여부를 자동으로 점검합니다.',
}

export default function ValidatePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
          검증 도구를 준비하는 중
        </div>
      }
    >
      <ValidateView />
    </Suspense>
  )
}
