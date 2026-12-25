import type { LucideIcon } from 'lucide-react'

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description?: string
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-[4px] border border-dashed border-border bg-muted/30 px-6 py-12 text-center ${className ?? ''}`}
    >
      <span
        aria-hidden="true"
        className="flex size-10 items-center justify-center rounded-full border border-border bg-background text-muted-foreground"
      >
        <Icon className="size-4" />
      </span>
      <p className="mt-4 text-balance text-[15px] font-semibold text-foreground">{title}</p>
      {description ? (
        <p className="mt-1.5 max-w-sm text-pretty text-[13px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  )
}
