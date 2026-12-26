'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { findTools, TOOL_CATEGORIES, type Tool, type ToolCategory } from '@/lib/tools'
import { localized } from '@/lib/site/config'
import { cn } from '@/lib/utils'
import { tr, type Locale } from '@/lib/i18n'

function ToolLink({ tool, locale }: { tool: Tool; locale: Locale }) {
  const Icon = tool.icon
  return (
    <Link
      href={tool.href}
      className="group flex h-full items-start gap-3.5 border-t border-border py-4 transition-colors hover:border-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} />
      <span className="min-w-0">
        <span className="block text-[16px] font-semibold tracking-[-0.02em] group-hover:underline group-hover:underline-offset-4">{tr(tool.label, undefined, locale)}</span>
        <span className="mt-1 block text-pretty text-[14px] leading-relaxed text-muted-foreground">{tr(tool.description, undefined, locale)}</span>
      </span>
    </Link>
  )
}

export function ToolFinder({ locale }: { locale: Locale }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<ToolCategory | 'all'>('all')
  const input = useRef<HTMLInputElement>(null)
  const t = (text: string, args?: unknown[]) => tr(text, args, locale)

  // '/' 키로 검색 칸에 바로 갑니다.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.key !== '/' || event.ctrlKey || event.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return
      event.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  const found = findTools(query, category, locale)
  const grid = 'grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3 min-[1680px]:grid-cols-4'
  const options = [{ id: 'all' as const, label: '전체' }, ...TOOL_CATEGORIES]

  return (
    <div className="grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-14 xl:grid-cols-[20rem_minmax(0,1fr)] xl:gap-20">
      <div className="lg:sticky lg:top-24 lg:self-start">
        <h2 id="tools-title" className="text-balance text-[28px] font-bold leading-[1.15] tracking-[-0.04em] sm:text-[36px]">{t('무엇을 하려고 하세요?')}</h2>
        <div className="relative mt-6">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            ref={input}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === 'Escape') setQuery('') }}
            aria-label={t('기능 검색')}
            placeholder={t('예: 병합, 엑셀, 서명')}
            className="h-12 w-full rounded-[4px] border border-foreground bg-background pl-10 pr-11 text-[16px] outline-none placeholder:text-muted-foreground focus-visible:ring-4 focus-visible:ring-ring/20 [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button type="button" aria-label={t('검색어 지우기')} onClick={() => { setQuery(''); input.current?.focus() }} className="absolute right-0.5 top-0.5 flex size-11 items-center justify-center rounded-[3px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : (
            <kbd aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 hidden h-6 min-w-6 -translate-y-1/2 items-center justify-center rounded-[3px] border border-border font-sans text-[12px] text-muted-foreground lg:flex">/</kbd>
          )}
        </div>
        <div role="group" aria-label={t('기능 분류')} className="mt-4 flex flex-wrap gap-2 lg:mt-6 lg:flex-col lg:gap-0">
          {options.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={category === item.id}
              onClick={() => setCategory(item.id)}
              className={cn(
                'inline-flex h-11 items-center justify-between gap-3 rounded-[4px] border px-3.5 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 lg:h-10 lg:border-transparent lg:px-3',
                category === item.id ? 'border-foreground bg-foreground font-semibold text-background' : 'border-border text-foreground hover:bg-muted lg:text-muted-foreground lg:hover:text-foreground',
              )}
            >
              {t(item.label)}
              <span className={cn('text-[13px] tabular-nums max-lg:hidden', category === item.id ? 'text-background/70' : 'text-muted-foreground')}>{findTools('', item.id, locale).length}</span>
            </button>
          ))}
        </div>
        <p role="status" className="sr-only">{query ? t('기능 {0}개를 찾았습니다', [found.length]) : ''}</p>
      </div>

      <div data-tool-results className="min-w-0">
        {found.length === 0 ? (
          <div className="border-t border-foreground py-10">
            <p className="text-[17px] font-semibold">{t('‘{0}’에 맞는 기능이 없습니다', [query.trim()])}</p>
            <p className="mt-2 max-w-prose text-pretty text-[15px] leading-relaxed text-muted-foreground">{t('다른 낱말로 찾거나, 아래 지원 범위에서 아직 없는 기능인지 확인해 주세요.')}</p>
            <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-medium">
              <a href="#scope" className="tap underline underline-offset-4">{t('지원 범위 보기')}</a>
              <Link href={localized('/contact', locale)} className="tap underline underline-offset-4">{t('필요한 기능 알려 주기')}</Link>
            </div>
          </div>
        ) : query || category !== 'all' ? (
          <ul className={cn(grid, 'border-b border-border')}>{found.map((tool) => <li key={tool.id}><ToolLink tool={tool} locale={locale} /></li>)}</ul>
        ) : (
          <div className="grid gap-10">
            {TOOL_CATEGORIES.map((group) => (
              <section key={group.id} aria-labelledby={`tools-${group.id}`}>
                <h3 id={`tools-${group.id}`} className="mb-3 text-[15px] font-semibold text-muted-foreground">{t(group.label)}</h3>
                <ul className={grid}>{found.filter((tool) => tool.category === group.id).map((tool) => <li key={tool.id}><ToolLink tool={tool} locale={locale} /></li>)}</ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
