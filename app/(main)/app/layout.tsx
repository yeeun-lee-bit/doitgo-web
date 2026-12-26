import { LocaleGate } from '@/components/doitgo/locale-gate'
import { AppShell } from '@/components/doitgo/app-shell'
import type { Metadata } from 'next'

// 화면이 이용자 기기에서만 그려지므로 검색 결과에는 소개 페이지를 대신 보여 줍니다.
export const metadata: Metadata = { robots: { index: false, follow: true } }

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <LocaleGate>
      <AppShell>{children}</AppShell>
    </LocaleGate>
  )
}
