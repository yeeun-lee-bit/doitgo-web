'use client'

import { useEffect, useState } from 'react'
import { loadTextMetrics, type FontWeight, type TextMetrics } from '@/lib/pdf/fonts'

/** PDF에 들어갈 글꼴의 실제 너비를 불러옵니다. 불러오기 전에는 null입니다. */
export function useTextMetrics(weight: FontWeight, text: string): TextMetrics | null {
  const [metrics, setMetrics] = useState<TextMetrics | null>(null)

  useEffect(() => {
    let cancelled = false
    loadTextMetrics(weight, text)
      .then((next) => {
        if (!cancelled) setMetrics(next)
      })
      .catch(() => {
        // 글꼴을 받지 못하면 브라우저 줄바꿈으로 보여 주고, 저장할 때 오류를 안내합니다.
      })
    return () => {
      cancelled = true
    }
  }, [weight, text])

  return metrics
}
