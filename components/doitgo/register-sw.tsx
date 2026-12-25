'use client'

import { useEffect } from 'react'
import { DATA_RELEASE } from '@/lib/constants'
import { ensureSnapshot } from '@/lib/db'

export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV === 'production') {
      navigator.serviceWorker?.register('/sw.js').catch(() => {})
    }
    // 새 판을 처음 열 때, 문서를 바꾸기 전에 지금 상태를 복사해 둡니다.
    ensureSnapshot(DATA_RELEASE).catch((error) => console.warn('[DOITGO] snapshot skipped', error))
  }, [])
  return null
}
