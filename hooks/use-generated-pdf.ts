'use client'

import { useEffect, useRef, useState } from 'react'
import { preloadKoreanFonts } from '@/lib/pdf/fonts'
import { preloadPdfjs } from '@/lib/pdf/pdfjs'
import { tr } from '@/lib/i18n'

export function useGeneratedPdf(
  build: () => Promise<Uint8Array>,
  deps: React.DependencyList,
  delay = 320,
  enabled = true,
) {
  const [bytes, setBytes] = useState<Uint8Array | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(true)
  const buildRef = useRef(build)
  buildRef.current = build
  const startedRef = useRef(false)

  useEffect(() => {
    preloadKoreanFonts()
    preloadPdfjs()
  }, [])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    setGenerating(true)
    // 첫 미리보기는 기다리지 않고 바로 만듭니다.
    const wait = startedRef.current ? delay : 0
    const timer = setTimeout(async () => {
      startedRef.current = true
      try {
        const result = await buildRef.current()
        if (cancelled) return
        setBytes(result)
        setError(null)
        setGenerating(false)
      } catch (cause) {
        if (cancelled) return
        // 이전 결과가 남아 있으면 화면과 다른 PDF가 저장될 수 있으므로 비웁니다.
        setBytes(null)
        setError(
          cause instanceof Error && cause.message
            ? cause.message
            : tr("미리보기를 만들 수 없습니다."),
        )
        setGenerating(false)
      }
    }, wait)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, delay, enabled])

  return { bytes, error, generating }
}
