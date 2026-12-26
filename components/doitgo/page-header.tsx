export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <header data-chrome className="flex flex-col gap-5 border-b border-border pb-6 md:flex-row md:items-end md:justify-between">
      <div className="min-w-0 max-w-2xl">
        <h1 className="text-balance text-[26px] font-bold leading-[1.15] tracking-[-0.035em] sm:text-[30px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-2 text-pretty text-[15px] leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}
