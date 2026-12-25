import { LocaleGate } from '@/components/paperly/locale-gate'
import { AppShell } from '@/components/paperly/app-shell'

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <LocaleGate>
      <AppShell>{children}</AppShell>
    </LocaleGate>
  )
}
