import type { Metadata } from 'next'
import { LocaleGate } from '@/components/doitgo/locale-gate'

export const metadata: Metadata = { robots: { index: false, follow: true } }

export default function EditorLayout({ children }: { children: React.ReactNode }) {
  return <LocaleGate>{children}</LocaleGate>
}
