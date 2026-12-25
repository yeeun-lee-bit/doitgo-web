'use client'

import { useCallback, useEffect, useRef } from 'react'
import { saveDraftValue } from '@/lib/draft-store'

/**
 * 작성 중인 내용을 이 브라우저에 임시 저장합니다.
 * 입력이 멈추면 저장하고, 새로고침·탭 전환·화면 이동 직전에도 남은 내용을 저장합니다.
 */
export function useDraftAutosave<T>(key: string, value: T, ready: boolean, onError?: () => void) {
  const pendingRef = useRef<{ key: string; value: T } | null>(null)
  const firstRef = useRef(true)
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError

  const flush = useCallback((leaving: boolean) => {
    const pending = pendingRef.current
    if (!pending) return
    pendingRef.current = null
    saveDraftValue(pending.key, pending.value, leaving).catch(() => onErrorRef.current?.())
  }, [])

  useEffect(() => {
    if (!ready) return
    // 불러온 직후의 값은 이미 저장되어 있으므로 다시 쓰지 않습니다.
    if (firstRef.current) {
      firstRef.current = false
      return
    }
    pendingRef.current = { key, value }
    const timer = setTimeout(() => flush(false), 400)
    return () => clearTimeout(timer)
  }, [key, value, ready, flush])

  useEffect(() => {
    const whenLeaving = () => flush(true)
    const whenHidden = () => {
      if (document.visibilityState === 'hidden') flush(true)
    }
    window.addEventListener('pagehide', whenLeaving)
    document.addEventListener('visibilitychange', whenHidden)
    return () => {
      flush(false)
      window.removeEventListener('pagehide', whenLeaving)
      document.removeEventListener('visibilitychange', whenHidden)
    }
  }, [flush])
}
