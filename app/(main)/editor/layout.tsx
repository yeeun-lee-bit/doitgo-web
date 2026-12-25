import { LocaleGate } from '@/components/paperly/locale-gate'

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  return <LocaleGate>{children}</LocaleGate>
}
