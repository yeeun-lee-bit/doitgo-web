import type { Metadata } from 'next'
import { FormatView } from '@/components/format/format-view'

export const metadata: Metadata = {
  title: '문서 서식 편집기',
  description:
    '규칙 기반 서식으로 공문서·보고서·일반 문서를 정리하고 PDF로 저장합니다. 미리보기는 실제 생성된 PDF입니다.',
}

export default function FormatPage() {
  return <FormatView />
}
