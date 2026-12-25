import { Suspense } from 'react'
import type { Metadata } from 'next'
import { OrganizeView } from '@/components/organize/organize-view'

export const metadata: Metadata = {
  title: '페이지 정리',
  description: 'PDF 병합, 분할, 페이지 추출, 회전을 브라우저 안에서 실행합니다.',
}

export default function OrganizePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
          페이지 정리 도구를 준비하는 중
        </div>
      }
    >
      <OrganizeView />
    </Suspense>
  )
}
