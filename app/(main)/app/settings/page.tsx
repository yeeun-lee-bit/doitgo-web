import type { Metadata } from 'next'
import { SettingsView } from '@/components/settings/settings-view'

export const metadata: Metadata = {
  title: '설정 및 개인정보',
  description:
    'PAPERLY의 저장 공간, 작업 환경, 개인정보 처리 방식을 확인하고 로컬 데이터를 관리합니다.',
}

export default function SettingsPage() {
  return <SettingsView />
}
