import type { Metadata } from 'next'
import Link from 'next/link'
import { Wordmark } from '@/components/doitgo/wordmark'
import './globals.css'

export const metadata: Metadata = { title: '찾을 수 없는 페이지 · DOITGO', robots: { index: false } }

const link = 'inline-flex h-12 items-center rounded-[3px] border border-foreground px-5 text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40'

export default function NotFound() {
  return (
    <html lang="ko" className="bg-background">
      <body className="min-h-dvh bg-background font-sans text-foreground antialiased">
        <header className="border-b border-border"><div className="page-shell flex h-16 items-center"><Wordmark className="text-[19px]" /></div></header>
        <main className="page-shell py-20">
          <h1 className="text-[28px] font-extrabold tracking-[-0.04em]">페이지를 찾을 수 없습니다</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">주소가 바뀌었거나 잘못 입력되었습니다. 저장한 문서는 그대로 남아 있습니다.</p>
          <p lang="en" className="mt-1 text-[15px] leading-relaxed text-muted-foreground">This page could not be found. Your saved documents are still here.</p>
          <div className="mt-8 flex flex-wrap gap-2">
            <Link href="/app" className={`${link} bg-foreground text-background`}>작업 공간 · Workspace</Link>
            <Link href="/" className={link}>홈 · Home</Link>
          </div>
        </main>
      </body>
    </html>
  )
}
