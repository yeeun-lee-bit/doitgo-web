import { Suspense } from 'react'
import type { Metadata } from 'next'
import { ApplyView } from '@/components/apply/apply-view'

export const metadata: Metadata = {
  title: '입사지원서 자동 작성',
  description:
    '지원 정보를 입력하면 표준 양식의 입사지원서를 자동으로 조판해 PDF로 만듭니다. 저장한 서명을 넣고 제출 전 검증까지 이어서 진행합니다.',
}

export default function ApplyPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
          지원서 작성 도구를 준비하는 중
        </div>
      }
    >
      <ApplyView />
    </Suspense>
  )
}
