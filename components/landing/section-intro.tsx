export function SectionIntro({
  index,
  label,
  title,
  description,
  tone = 'light',
}: {
  index: string
  label: string
  title: React.ReactNode
  description?: string
  tone?: 'light' | 'dark'
}) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-12">
      <div className="min-w-0">
        <p
          className={`font-mono text-[11px] uppercase tracking-[0.16em] ${
            tone === 'dark' ? 'text-background/50' : 'text-muted-foreground'
          }`}
        >
          {index} / {label}
        </p>
        <h2 className="mt-5 text-balance text-[32px] font-bold leading-[1.08] tracking-[-0.04em] sm:text-[46px]">
          {title}
        </h2>
      </div>
      {description ? (
        <p
          className={`max-w-sm shrink-0 text-pretty text-[15px] leading-relaxed md:pb-1 ${
            tone === 'dark' ? 'text-background/65' : 'text-muted-foreground'
          }`}
        >
          {description}
        </p>
      ) : null}
    </div>
  )
}
