import type { Metadata, Viewport } from 'next'
import { ToastProvider } from '@/components/paperly/toast'
import { RegisterServiceWorker } from '@/components/paperly/register-sw'
import { SITE_URL } from '@/lib/site/config'
import '../globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  icons: { apple: '/icons/icon-192.png' },
  title: {
    default: 'PAPERLY — LESS PAPERWORK, MORE LIFE.',
    template: '%s · PAPERLY',
  },
  description:
    'PDF 편집, 이미지 서명, 파일 변환, 페이지 정리, HWPX 호환성 검사, 입사지원서 작성, 제출 전 검증까지. 모든 처리는 브라우저 안에서 실행되는 무료 문서 작업 플랫폼 PAPERLY.',
  applicationName: 'PAPERLY',
  keywords: [
    'PDF 편집',
    'PDF 편집기',
    'PDF 편집 사이트',
    '이미지 서명',
    'PDF 서명',
    'PDF 병합',
    'PDF 분할',
    'PDF 변환',
    'HWPX 호환성',
    '입사지원서 작성',
    '무료 문서 편집',
    'PAPERLY',
    'edit PDF online',
    'sign PDF',
    'merge PDF',
  ],
  authors: [{ name: 'PAPERLY' }],
  openGraph: {
    type: 'website',
    locale: 'ko_KR',
    siteName: 'PAPERLY',
    title: 'PAPERLY — LESS PAPERWORK, MORE LIFE.',
    description:
      '편집·서명·변환·검증을 하나의 흐름으로. 파일은 서버로 전송되지 않고 브라우저 안에서만 처리됩니다.',
  },
  twitter: {
    card: 'summary',
    title: 'PAPERLY — LESS PAPERWORK, MORE LIFE.',
    description: '편집·서명·변환·검증을 하나의 흐름으로. 파일은 브라우저 안에서만 처리됩니다.',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light',
  themeColor: '#0c0c0c',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ko" className="bg-background">
      {/* 보안 헤더는 Cloudflare Pages의 public/_headers에서 보냅니다. */}
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <ToastProvider>{children}</ToastProvider>
        <RegisterServiceWorker />
      </body>
    </html>
  )
}
