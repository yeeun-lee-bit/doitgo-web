'use client'

import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

export function BlobImage({
  blob,
  alt,
  className,
}: {
  blob: Blob
  alt: string
  className?: string
}) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    const nextUrl = URL.createObjectURL(blob)
    setUrl(nextUrl)
    return () => URL.revokeObjectURL(nextUrl)
  }, [blob])

  if (!url) {
    return <span aria-hidden="true" className={cn('block animate-pulse bg-muted/60', className)} />
  }

  return <img src={url} alt={alt} className={className} />
}
