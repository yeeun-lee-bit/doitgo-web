import { Suspense } from 'react'
import type { Metadata } from 'next'
import { BatchView } from '@/components/batch/batch-view'

export const metadata: Metadata = {
  title: '일괄 처리',
  description: '여러 PDF를 한 번에 압축하고 쪽 번호·워터마크를 넣거나 문자 인식(OCR)을 실행합니다. 모든 처리는 브라우저에서 실행됩니다.',
}

export default function BatchPage() {
  return <Suspense><BatchView /></Suspense>
}
