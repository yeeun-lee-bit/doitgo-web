'use client'

import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

type ModalProps = {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: React.ReactNode
  footer?: React.ReactNode
  /** sheet: bottom sheet on mobile, centered dialog on larger screens */
  variant?: 'center' | 'sheet'
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizeClass = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-2xl',
} as const

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  variant = 'center',
  size = 'md',
  className,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
      // showModal은 첫 버튼으로 포커스를 옮기므로, 입력을 요청한 칸이 있으면 되돌립니다.
      const field = dialog.querySelector<HTMLTextAreaElement>('[data-focus-request]')
      if (field) {
        delete field.dataset.focusRequest
        field.focus()
      }
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const handleCancel = (event: Event) => {
      event.preventDefault()
      onClose()
    }
    const handleClick = (event: MouseEvent) => {
      if (event.target === dialog) onClose()
    }
    dialog.addEventListener('cancel', handleCancel)
    dialog.addEventListener('click', handleClick)
    return () => {
      dialog.removeEventListener('cancel', handleCancel)
      dialog.removeEventListener('click', handleClick)
    }
  }, [onClose])

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      className={cn(
        'z-[100] w-full max-w-none border border-border bg-background p-0 text-foreground backdrop:bg-foreground/45 backdrop:backdrop-blur-[2px]',
        variant === 'sheet'
          ? 'm-0 mt-auto max-h-[88dvh] rounded-t-[6px] border-x-0 border-b-0 sm:m-auto sm:max-h-[85dvh] sm:rounded-[4px] sm:border'
          : 'm-auto max-h-[88dvh] rounded-[4px]',
        sizeClass[size],
        'sheet-shadow',
        className,
      )}
    >
      
      {open ? (
        <div className="flex max-h-[inherit] flex-col">
          
          <div className="flex items-start justify-between gap-4 px-5 pb-3 pt-5">
            
            <div className="min-w-0">
              
              <h2 className="text-pretty text-base font-semibold tracking-[-0.01em]">{title}</h2>
              {description ? (
                <p className="mt-1 text-pretty text-[13px] leading-relaxed text-muted-foreground">
                  
                  {description}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={tr("닫기")}
              className="-mr-1 -mt-1 inline-flex size-8 shrink-0 items-center justify-center rounded-[3px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              
              <X aria-hidden="true" className="size-4" />
            </button>
          </div>
          <div className="scroll-slim min-h-0 flex-1 overflow-y-auto px-5 pb-5">{children}</div>
          {footer ? (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-5 py-3">
              
              {footer}
            </div>
          ) : null}
        </div>
      ) : null}
    </dialog>
  )
}
