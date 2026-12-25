import type { Metadata, Viewport } from 'next'
import { EnglishHint } from '@/components/marketing/client-locale'
import { SITE_URL } from '@/lib/site/config'
import '../../globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: 'PAPERLY',
  icons: { apple: '/icons/icon-192.png' },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0c0c0c' }

export default function EnglishLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-background">
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        {children}
        <EnglishHint />
      </body>
    </html>
  )
}
