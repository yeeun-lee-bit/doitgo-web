'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { TOOL_CATEGORIES, TOOLS } from '@/lib/tools'
import { cn } from '@/lib/utils'
import { tr, type Locale } from '@/lib/i18n'

/** 넓은 화면의 '모든 기능' 펼침 메뉴 */
export function ToolsMenu({ locale }: { locale: Locale }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const t = (text: string) => tr(text, undefined, locale)

  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    const key = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <div ref={root}>
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="tools-menu"
        onClick={() => setOpen((value) => !value)}
        className={cn('inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-[4px] px-3 text-[15px] font-semibold transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40', open && 'bg-muted')}
      >
        {t('모든 기능')}
        <ChevronDown aria-hidden="true" className={cn('size-4 transition-transform', open && 'rotate-180')} />
      </button>
      {open ? (
        <div id="tools-menu" className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-foreground bg-background">
          <div className="page-shell grid grid-cols-5 gap-x-8 py-8">
            {TOOL_CATEGORIES.map((group) => (
              <div key={group.id}>
                <p className="border-b border-foreground pb-2.5 text-[14px] font-semibold">{t(group.label)}</p>
                <ul className="mt-1.5">
                  {TOOLS.filter((tool) => tool.category === group.id).map((tool) => {
                    const Icon = tool.icon
                    return (
                      <li key={tool.id}>
                        <Link href={tool.href} onClick={() => setOpen(false)} className="-mx-2 flex min-h-10 items-center gap-2.5 rounded-[3px] px-2 py-1.5 text-[15px] leading-snug transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
                          <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                          {t(tool.label)}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  )
}
