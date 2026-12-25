'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Menu, X } from 'lucide-react'

/** 좁은 화면의 머리 메뉴. 옆으로 미는 줄은 뒤쪽 항목이 잘려 보여서 펼침 목록으로 둡니다. */
export function SiteMenu({ links, label }: { links: { href: string; label: string }[]; label: string }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      button.current?.focus()
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])
  return (
    <div className="lg:hidden">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="site-menu"
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex size-11 items-center justify-center rounded-[3px] border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        {open ? <X aria-hidden="true" className="size-5" /> : <Menu aria-hidden="true" className="size-5" />}
      </button>
      {open ? (
        <>
          <div aria-hidden="true" className="fixed inset-x-0 bottom-0 top-16 h-dvh bg-foreground/30" onClick={() => setOpen(false)} />
          <nav id="site-menu" aria-label={label} className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain border-b border-border bg-background">
            <ul className="page-shell divide-y divide-border py-2">
              {links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} onClick={() => setOpen(false)} className="flex min-h-12 items-center text-[16px] font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">{link.label}</Link>
                </li>
              ))}
            </ul>
          </nav>
        </>
      ) : null}
    </div>
  )
}
