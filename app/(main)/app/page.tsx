import type { Metadata } from 'next'
import { HomeView } from '@/components/home/home-view'

export const metadata: Metadata = {
  title: '작업 홈',
  description: '문서를 열고 편집·변환·서명·검증 작업을 시작합니다. 모든 처리는 브라우저에서 실행됩니다.',
}

export default function WorkspaceHomePage() {
  return <HomeView />
}
