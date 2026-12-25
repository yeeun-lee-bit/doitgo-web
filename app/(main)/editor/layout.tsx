import { LocaleGate } from '@/components/doitgo/locale-gate'

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  return <LocaleGate>{children}</LocaleGate>
}
