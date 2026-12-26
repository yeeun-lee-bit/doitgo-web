import type { Metadata, Viewport } from 'next'
import { EnglishHint } from '@/components/marketing/client-locale'
import { ToastProvider } from '@/components/doitgo/toast'
import { InAppNotice } from '@/components/doitgo/in-app-notice'
import { IN_APP_SCRIPT } from '@/lib/site/in-app'
import { SITE_URL, verification } from '@/lib/site/config'
import '../../globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: 'DOITGO',
  verification,
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '32x32' },
      { url: '/icon.svg', type: 'image/svg+xml', sizes: 'any' },
    ],
    apple: { url: '/icons/apple-touch-icon.png', sizes: '180x180' },
  },
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0c0c0c' }

export default function EnglishLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="bg-background">
      <head>
        <script dangerouslySetInnerHTML={{ __html: IN_APP_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <ToastProvider>{children}</ToastProvider>
        <EnglishHint />
        <InAppNotice />
      </body>
    </html>
  )
}
