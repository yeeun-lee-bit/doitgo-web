import { Check, Info, Minus, TriangleAlert, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { tr } from '@/lib/i18n'

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'info' | 'unsupported'

export const STATUS_LABEL: Record<CheckStatus, string> = {
  pass: tr("통과"),
  warn: tr("확인 필요"),
  fail: tr("수정 필요"),
  info: tr("안내"),
  unsupported: tr("미지원"),
}

export function StatusMark({
  status,
  showLabel = false,
  className,
}: {
  status: CheckStatus
  showLabel?: boolean
  className?: string
}) {
  const base =
    'inline-flex shrink-0 items-center justify-center rounded-full leading-none'
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      
      {status === 'pass' ? (
        <span className={cn(base, 'size-4 bg-foreground text-background')} aria-hidden="true">
          
          <Check className="size-2.5" strokeWidth={3} />
        </span>
      ) : null}
      {status === 'fail' ? (
        <span className={cn(base, 'size-4 bg-foreground text-background')} aria-hidden="true">
          
          <X className="size-2.5" strokeWidth={3} />
        </span>
      ) : null}
      {status === 'warn' ? (
        <span
          className={cn(base, 'size-4 border border-foreground bg-background text-foreground')}
          aria-hidden="true"
        >
          
          <TriangleAlert className="size-2.5" strokeWidth={2.2} />
        </span>
      ) : null}
      {status === 'info' ? (
        <span className={cn(base, 'size-4 bg-muted text-muted-foreground')} aria-hidden="true">
          
          <Info className="size-2.5" strokeWidth={2.2} />
        </span>
      ) : null}
      {status === 'unsupported' ? (
        <span
          className={cn(
            base,
            'size-4 border border-dashed border-muted-foreground text-muted-foreground',
          )}
          aria-hidden="true"
        >
          
          <Minus className="size-2.5" strokeWidth={2.5} />
        </span>
      ) : null}
      {showLabel ? (
        <span className="text-xs font-medium text-foreground">{STATUS_LABEL[status]}</span>
      ) : (
        <span className="sr-only">{STATUS_LABEL[status]}</span>
      )}
    </span>
  )
}
