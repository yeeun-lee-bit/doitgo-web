'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

type Tab = { id: string; name: string }
// 이 창에서 연 문서 목록. 편집 내용은 문서별로 자동 저장되므로 탭을 오가도 사라지지 않습니다.
const KEY = 'doitgo.editor.tabs'

function read(): Tab[] {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as Tab[]
    return Array.isArray(value) ? value.filter((tab) => typeof tab?.id === 'string') : []
  } catch {
    return []
  }
}

function write(tabs: Tab[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(tabs))
  } catch {
    // 저장하지 못해도 현재 문서 편집에는 영향이 없습니다.
  }
}

export function EditorTabs({ current }: { current: Tab }) {
  const router = useRouter()
  const [tabs, setTabs] = useState<Tab[]>([current])

  useEffect(() => {
    const saved = read()
    const next = saved.some((tab) => tab.id === current.id) ? saved.map((tab) => (tab.id === current.id ? current : tab)) : [...saved, current].slice(-8)
    write(next)
    setTabs(next)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current.id, current.name])

  const close = (id: string) => {
    const index = tabs.findIndex((tab) => tab.id === id)
    const next = tabs.filter((tab) => tab.id !== id)
    write(next)
    setTabs(next)
    if (id === current.id) {
      const target = next[Math.min(index, next.length - 1)]
      router.push(target ? `/editor?doc=${target.id}` : '/app/documents')
    }
  }

  if (tabs.length < 2) return null
  return (
    <nav aria-label={tr("열린 문서")} className="scroll-slim flex h-9 shrink-0 items-stretch overflow-x-auto border-b border-border bg-muted/40">
      {tabs.map((tab) => (
        <div key={tab.id} className={cn('group flex max-w-56 shrink-0 items-center border-r border-border', tab.id === current.id ? 'bg-background' : 'text-muted-foreground')}>
          <Link href={`/editor?doc=${tab.id}`} aria-current={tab.id === current.id ? 'page' : undefined} className="truncate py-2 pl-3 pr-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/40">
            {tab.name}
          </Link>
          <button type="button" aria-label={tr("{0} 탭 닫기", [tab.name])} onClick={() => close(tab.id)} className="mr-1 inline-flex size-6 shrink-0 items-center justify-center rounded-[2px] hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
            <X aria-hidden="true" className="size-3" />
          </button>
        </div>
      ))}
      <Link href="/editor" aria-label={tr("다른 PDF 열기")} className="inline-flex w-9 shrink-0 items-center justify-center text-muted-foreground hover:bg-background hover:text-foreground">
        <Plus aria-hidden="true" className="size-3.5" />
      </Link>
    </nav>
  )
}
