'use client'

import { Button } from '@/components/ui/button'
import type { Draft } from '@/lib/db'
import { formatRelative } from '@/lib/format'
import { tr } from '@/lib/i18n'

export function DraftList({ drafts, onOpen, onDiscard, disabled }: { drafts: Draft[]; onOpen: (draft: Draft) => void; onDiscard: (draft: Draft) => void; disabled?: boolean }) {
  if (drafts.length === 0) return null
  return (
    <section aria-label={tr("저장하지 않은 편집")} className="mb-5 rounded-[4px] border border-foreground p-4">
      <p className="text-[13px] font-semibold">{tr("저장하지 않고 닫힌 편집이 있습니다")}</p>
      <ul className="mt-2 divide-y divide-border">
        {drafts.map((draft) => (
          <li key={draft.id} className="flex flex-wrap items-center gap-2 py-2 text-[13px]">
            <span className="min-w-0 flex-1 truncate">{draft.name}<span className="ml-2 font-mono text-[10px] text-muted-foreground">{formatRelative(draft.updatedAt)}</span></span>
            <Button type="button" size="sm" disabled={disabled} onClick={() => onOpen(draft)}>{tr("이어서 편집")}</Button>
            <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onDiscard(draft)}>{tr("버리기")}</Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
