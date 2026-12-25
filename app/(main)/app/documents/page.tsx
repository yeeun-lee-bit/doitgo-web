import type { Metadata } from 'next'
import { DocumentsView } from '@/components/documents/documents-view'

export const metadata: Metadata = {
  title: '내 문서',
  description: '이 브라우저에 저장된 문서와 최근 작업 기록을 확인하고 관리합니다.',
}

export default function DocumentsPage() {
  return <DocumentsView />
}
