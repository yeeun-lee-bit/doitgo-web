import { Suspense } from 'react'
import type { Metadata } from 'next'
import { ConvertView } from '@/components/convert/convert-view'

export const metadata: Metadata = {
  title: '파일 변환',
  description:
    '이미지를 PDF로, PDF를 이미지·텍스트로, HWPX를 텍스트로 변환합니다. 모든 변환은 브라우저에서 실행됩니다.',
}

export default function ConvertPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground">
          변환 도구를 준비하는 중
        </div>
      }
    >
      <ConvertView />
    </Suspense>
  )
}
