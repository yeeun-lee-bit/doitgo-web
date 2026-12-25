import { LocaleGate } from '@/components/doitgo/locale-gate'
import { AppShell } from '@/components/doitgo/app-shell'

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <LocaleGate>
      <AppShell>{children}</AppShell>
    </LocaleGate>
  )
}
