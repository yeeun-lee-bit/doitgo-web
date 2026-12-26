'use client'

import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'
import { CircleAlert, CircleCheck, Info } from 'lucide-react'
import { tr } from '@/lib/i18n'

type ToastTone = 'default' | 'success' | 'error'

type ToastInput = {
  title: string
  description?: string
  tone?: ToastTone
}

type ToastItem = ToastInput & { id: string }

type ToastContextValue = {
  toast: (input: ToastInput) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

function toneIcon(tone: ToastTone) {
  if (tone === 'success') return <CircleCheck aria-hidden="true" className="size-4 shrink-0" />
  if (tone === 'error') return <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
  return <Info aria-hidden="true" className="size-4 shrink-0" />
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const toast = useCallback(
    (input: ToastInput) => {
      const id =
        typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`
      setToasts((prev) => [...prev.slice(-2), { ...input, id }])
      const timer = setTimeout(() => dismiss(id), input.tone === 'error' ? 6000 : 4200)
      timers.current.set(id, timer)
    },
    [dismiss],
  )

  const value = useMemo(() => ({ toast }), [toast])

  return (
    <ToastContext.Provider value={value}>
      
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-0 bottom-24 z-[120] flex flex-col items-center gap-2 px-4 lg:bottom-6"
      >
        
        {toasts.map((item) => (
          <div
            key={item.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-[4px] border border-foreground/10 bg-foreground px-3.5 py-3 text-background shadow-lg duration-200 animate-in fade-in slide-in-from-bottom-2"
          >
            
            <span className="mt-0.5">{toneIcon(item.tone ?? 'default')}</span>
            <div className="min-w-0 flex-1">
              
              <p className="text-[14px] font-medium leading-snug">{item.title}</p>
              {item.description ? (
                <p className="mt-0.5 text-[13px] leading-relaxed max-lg:text-[14px] text-background/65">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label={tr("알림 닫기")}
              className="-mr-1 -mt-0.5 rounded-[3px] px-1.5 py-0.5 text-xs text-background/60 transition-colors hover:bg-background/10 hover:text-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-background/50"
            >
              {tr("닫기")}</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  return (
    context ?? {
      toast: () => {},
    }
  )
}
