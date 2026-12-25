'use client'

import { useEffect, useState } from 'react'
import { loadMeasurer, type FontFamily, type TextMeasurer } from '@/lib/pdf/fonts'

/** PDF로 내보낼 때와 같은 글꼴 폭으로 줄을 나누기 위한 측정기 */
export function useMeasurer(text: string, family: FontFamily = 'sans', bold = false): TextMeasurer | null {
  const [measurer, setMeasurer] = useState<TextMeasurer | null>(null)
  useEffect(() => {
    let cancelled = false
    loadMeasurer(text, family, bold ? 'bold' : 'regular').then(
      (value) => {
        if (!cancelled) setMeasurer(value)
      },
      () => {
        // 글꼴을 받지 못하면 브라우저 줄바꿈으로 보여 주고, 저장할 때 오류로 알립니다.
      },
    )
    return () => {
      cancelled = true
    }
  }, [text, family, bold])
  return measurer
}
