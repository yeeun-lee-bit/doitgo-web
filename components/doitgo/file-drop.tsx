'use client'

import { useId, useState } from 'react'
import { Upload } from 'lucide-react'
import { cn } from '@/lib/utils'

type FileDropProps = {
  onFiles: (files: File[]) => void
  accept?: string
  multiple?: boolean
  title: string
  hint?: string
  disabled?: boolean
  compact?: boolean
  className?: string
}

export function FileDrop({
  onFiles,
  accept,
  multiple = false,
  title,
  hint,
  disabled = false,
  compact = false,
  className,
}: FileDropProps) {
  const inputId = useId()
  const [dragging, setDragging] = useState(false)

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0 || disabled) return
    const files = Array.from(list)
    onFiles(multiple ? files : files.slice(0, 1))
  }

  return (
    <label
      htmlFor={inputId}
      onDragOver={(event) => {
        if (disabled) return
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(event) => {
        event.preventDefault()
        setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        handleFiles(event.dataTransfer.files)
      }}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center rounded-[4px] border border-dashed text-center transition-colors focus-within:ring-2 focus-within:ring-ring/40',
        compact ? 'gap-1.5 px-4 py-5' : 'gap-3 px-6 py-12 sm:py-16',
        dragging
          ? 'border-foreground bg-muted'
          : 'border-input bg-muted/40 hover:border-foreground/40 hover:bg-muted/70',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      <input
        id={inputId}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="sr-only"
        onChange={(event) => {
          handleFiles(event.target.files)
          event.target.value = ''
        }}
      />
      <span
        aria-hidden="true"
        className={cn(
          'flex items-center justify-center rounded-full border border-border bg-background text-foreground',
          compact ? 'size-8' : 'size-10',
        )}
      >
        <Upload className={compact ? 'size-3.5' : 'size-4'} />
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            'block font-medium text-foreground',
            compact ? 'text-[14px]' : 'text-[15px]',
          )}
        >
          {title}
        </span>
        {hint ? (
          <span className="mt-1 block text-pretty text-[13px] leading-relaxed max-lg:text-[14px] text-muted-foreground">
            {hint}
          </span>
        ) : null}
      </span>
    </label>
  )
}
