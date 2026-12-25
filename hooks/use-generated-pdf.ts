'use client'

import { useEffect, useRef, useState } from 'react'
import { tr } from '@/lib/i18n'

export function useGeneratedPdf(
  build: () => Promise<Uint8Array>,
  deps: React.DependencyList,
  delay = 320,
) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(true)
  const buildRef = useRef(build)
  buildRef.current = build

  useEffect(() => {
    let cancelled = false
    setGenerating(true)
    const timer = setTimeout(async () => {
      try {
        const result = await buildRef.current()
        if (cancelled) return
        setBytes(result)
        setError(null)
        setGenerating(false)
      } catch (cause) {
        if (cancelled) return
        setError(
          cause instanceof Error && cause.message
            ? cause.message
            : tr("미리보기를 만들 수 없습니다."),
        )
        setGenerating(false)
      }
    }, delay)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, delay])

  return { bytes, error, generating }
}
