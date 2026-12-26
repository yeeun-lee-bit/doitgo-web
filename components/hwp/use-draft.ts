'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { deleteDraft, listDrafts, putDraft, type Draft } from '@/lib/db'

const WAIT = 1500

/**
 * 저장하지 않은 편집을 주기적으로 남겨 두었다가, 창이 갑자기 닫히면 다음에 되살립니다.
 * 문서함의 문서는 건드리지 않습니다.
 */
export function useDraft(tool: Draft['tool']) {
  const [recoverable, setRecoverable] = useState<Draft[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<(() => Promise<void>) | null>(null)
  const writing = useRef<Promise<void> | null>(null)

  const refresh = useCallback(async () => setRecoverable(await listDrafts(tool).catch(() => [])), [tool])

  useEffect(() => {
    void refresh()
    // 탭을 숨기거나 닫기 직전에 밀린 초안을 바로 씁니다.
    const flush = () => {
      if (document.visibilityState === 'hidden') void pending.current?.()
    }
    document.addEventListener('visibilitychange', flush)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      window.removeEventListener('pagehide', flush)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [refresh])

  const schedule = useCallback((make: () => Omit<Draft, 'tool' | 'updatedAt'> | null) => {
    if (timer.current) clearTimeout(timer.current)
    const write = async () => {
      if (pending.current !== write) return
      pending.current = null
      if (timer.current) clearTimeout(timer.current)
      const draft = make()
      if (!draft) return
      writing.current = putDraft({ ...draft, tool, updatedAt: Date.now() }).catch((error) => console.warn('[DOITGO] draft skipped', error))
      await writing.current
    }
    pending.current = write
    timer.current = setTimeout(() => void write(), WAIT)
  }, [tool])

  const discard = useCallback(async (id: string) => {
    pending.current = null
    if (timer.current) clearTimeout(timer.current)
    // 쓰는 중이던 초안이 지운 뒤에 다시 생기지 않게 끝나기를 기다립니다.
    await writing.current
    await deleteDraft(id).catch(() => {})
    await refresh()
  }, [refresh])

  return { recoverable, schedule, discard, refresh }
}
