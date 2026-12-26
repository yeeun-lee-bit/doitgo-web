'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  CloudOff,
  FilePenLine,
  Files,
  House,
  Languages,
  Layers,
  Settings,
} from 'lucide-react'
import { Modal } from '@/components/doitgo/modal'
import { Mascot } from '@/components/doitgo/mascot'
import { mainNav, settingsNav, toolNav, type NavItem } from '@/lib/nav'
import { cn } from '@/lib/utils'
import { getLocale, setLocale, tr } from '@/lib/i18n'

function isActive(pathname: string, href: string): boolean {
  if (href === '/app') return pathname === '/app'
  if (href === '/editor') return pathname.startsWith('/editor')
  return pathname === href || pathname.startsWith(`${href}/`)
}

function currentSection(pathname: string): { label: string; description: string } {
  const tool = toolNav.find((item) => isActive(pathname, item.href))
  if (tool) return { label: tool.label, description: tool.description }
  if (pathname === settingsNav.href) return { label: settingsNav.label, description: settingsNav.description }
  const main = mainNav.find((item) => isActive(pathname, item.href))
  if (main) return { label: main.label, description: main.description }
  return { label: '작업 홈', description: '문서를 열고 작업을 시작합니다' }
}

/** 넓은 화면의 옆 메뉴 묶음 */
const SIDEBAR: { title: string; hrefs: string[] }[] = [
  { title: 'PDF', hrefs: ['/editor', '/app/signature', '/app/organize', '/app/batch'] },
  { title: '한글·Office', hrefs: ['/app/hwp', '/app/sheet', '/app/convert'] },
  { title: '작성·제출', hrefs: ['/app/format', '/app/apply', '/app/validate'] },
]

function SidebarItem({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = isActive(pathname, item.href)
  const Icon = item.icon
  return (
    <li>
      <Link
        href={item.href}
        aria-current={active ? 'page' : undefined}
        title={tr(item.description)}
        className={cn(
          'flex h-9 items-center gap-2.5 rounded-[4px] px-3 text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
          active ? 'bg-foreground font-semibold text-background' : 'text-foreground/80 hover:bg-sidebar-accent hover:text-foreground',
        )}
      >
        <Icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
        {tr(item.label)}
      </Link>
    </li>
  )
}

function SidebarLinks({ pathname }: { pathname: string }) {
  return (
    <>
      <ul className="space-y-0.5">{mainNav.map((item) => <SidebarItem key={item.href} item={item} pathname={pathname} />)}</ul>
      {SIDEBAR.map((group) => (
        <div key={group.title} className="mt-6">
          <p className="px-3 pb-1.5 text-[13px] font-semibold text-muted-foreground">{tr(group.title)}</p>
          <ul className="space-y-0.5">{group.hrefs.map((href) => <SidebarItem key={href} item={toolNav.find((item) => item.href === href)!} pathname={pathname} />)}</ul>
        </div>
      ))}
    </>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [toolsOpen, setToolsOpen] = useState(false)
  const toolsActive = toolNav.some((item) => isActive(pathname, item.href))
  const section = currentSection(pathname)
  const locale = getLocale()

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-[3px] focus:bg-foreground focus:px-3 focus:py-2 focus:text-sm focus:text-background"
      >
        {tr('본문으로 건너뛰기')}
      </a>

      <aside aria-label={tr('작업 공간')} className="fixed inset-y-0 left-0 z-40 hidden w-[232px] flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-14 items-center px-5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            aria-label={tr('DOITGO 홈페이지')}
          >
            <Mascot className="size-6" />
            <span className="text-[18px] font-extrabold leading-none tracking-[-0.05em]">doitgo.</span>
          </Link>
        </div>

        <nav aria-label={tr('주 메뉴')} className="scroll-slim flex-1 overflow-y-auto px-3 pb-4 pt-3">
          <SidebarLinks pathname={pathname} />
        </nav>

        <div className="border-t border-sidebar-border px-3 py-3">
          <Link
            href={settingsNav.href}
            aria-current={pathname === settingsNav.href ? 'page' : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-[4px] px-3 py-2 text-[14px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
              pathname === settingsNav.href
                ? 'bg-foreground font-semibold text-background'
                : 'text-foreground/80 hover:bg-sidebar-accent hover:text-foreground',
            )}
          >
            <Settings aria-hidden="true" className="size-4 shrink-0" />
            {tr('설정 및 개인정보')}
          </Link>
          <p className="mt-2 flex items-start gap-2 px-3 pb-1 text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
            <CloudOff aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
            <span>{tr('파일은 서버로 전송되지 않습니다. 모든 작업은 이 브라우저 안에서 실행됩니다.')}</span>
          </p>
        </div>
      </aside>

      <div className="lg:pl-[232px]">
        <header data-chrome className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-background px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              className="inline-flex min-h-11 items-center rounded-[3px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 lg:hidden"
              aria-label={tr('DOITGO 홈페이지')}
            >
              <span className="text-[17px] font-extrabold leading-none tracking-[-0.05em]">doitgo.</span>
            </Link>
            <nav aria-label={tr('현재 위치')} className="hidden items-center gap-1.5 text-[14px] lg:flex">
              <span className="text-muted-foreground">{tr('작업 공간')}</span>
              <ChevronRight aria-hidden="true" className="size-3.5 text-muted-foreground" />
              <span className="font-semibold text-foreground">{tr(section.label)}</span>
              <span className="ml-2 hidden truncate text-xs text-muted-foreground xl:inline">
                {tr(section.description)}
              </span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setLocale(locale === 'ko' ? 'en' : 'ko')}
              aria-label={tr('언어: {0}. {1}(으)로 바꾸기', [locale === 'ko' ? '한국어' : 'EN', locale === 'ko' ? 'English' : '한국어'])}
              className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <Languages aria-hidden="true" className="size-3.5" />
              {locale === 'ko' ? '한국어' : 'EN'}
            </button>
            <Link
              href="/editor"
              className="inline-flex h-8 items-center gap-1.5 rounded-[3px] bg-foreground px-3 max-lg:h-11 text-[13px] font-semibold text-background transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <FilePenLine aria-hidden="true" className="size-3.5" />
              {tr('PDF 편집')}
            </Link>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-[1760px] px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-16 lg:pt-8"
        >
          {children}
        </main>
      </div>

      <nav
        data-chrome
        aria-label={tr('모바일 메뉴')}
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="grid h-16 grid-cols-4">
          <li>
            <Link
              href="/app"
              aria-current={pathname === '/app' ? 'page' : undefined}
              className={cn(
                'flex h-full flex-col items-center justify-center gap-1 whitespace-nowrap text-[12px] max-[359px]:tracking-tight',
                pathname === '/app' ? 'font-semibold text-foreground' : 'text-muted-foreground',
              )}
            >
              <House aria-hidden="true" className="size-5" />
              {tr('작업 홈')}
            </Link>
          </li>
          <li>
            <Link
              href="/app/documents"
              aria-current={pathname.startsWith('/app/documents') ? 'page' : undefined}
              className={cn(
                'flex h-full flex-col items-center justify-center gap-1 whitespace-nowrap text-[12px] max-[359px]:tracking-tight',
                pathname.startsWith('/app/documents') ? 'font-semibold text-foreground' : 'text-muted-foreground',
              )}
            >
              <Files aria-hidden="true" className="size-5" />
              {tr('내 문서')}
            </Link>
          </li>
          <li>
            <button
              type="button"
              onClick={() => setToolsOpen(true)}
              aria-haspopup="dialog"
              className={cn(
                'flex h-full w-full flex-col items-center justify-center gap-1 whitespace-nowrap text-[12px] max-[359px]:tracking-tight',
                toolsActive ? 'font-semibold text-foreground' : 'text-muted-foreground',
              )}
            >
              <Layers aria-hidden="true" className="size-5" />
              {tr('도구')}
            </button>
          </li>
          <li>
            <Link
              href="/app/settings"
              aria-current={pathname === '/app/settings' ? 'page' : undefined}
              className={cn(
                'flex h-full flex-col items-center justify-center gap-1 whitespace-nowrap text-[12px] max-[359px]:tracking-tight',
                pathname === '/app/settings' ? 'font-semibold text-foreground' : 'text-muted-foreground',
              )}
            >
              <Settings aria-hidden="true" className="size-5" />
              {tr('설정')}
            </Link>
          </li>
        </ul>
      </nav>

      <Modal
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        title={tr('도구')}
        description={tr('문서 작업 도구를 선택하세요. 모든 도구는 이 브라우저 안에서 실행됩니다.')}
        variant="sheet"
        size="lg"
      >
        <ul className="divide-y divide-border border-y border-border">
          {toolNav.map((item) => {
            const Icon = item.icon
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={() => setToolsOpen(false)}
                  className="flex items-center gap-3 px-1 py-3.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-[3px] border border-border bg-background">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium">{tr(item.label)}</span>
                    <span className="mt-0.5 block text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
                      {tr(item.description)}
                    </span>
                  </span>
                  <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            )
          })}
        </ul>
      </Modal>
    </div>
  )
}
