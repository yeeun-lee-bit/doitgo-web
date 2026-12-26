import Link from 'next/link'
import { cn } from '@/lib/utils'

export function Wordmark({
  className,
  href = '/',
  showSlogan = false,
}: {
  className?: string
  href?: string | null
  showSlogan?: boolean
}) {
  const content = (
    <>
      <span className="block text-[1em] font-extrabold leading-none tracking-[-0.05em]">
        doitgo.
      </span>
      {showSlogan ? (
        <span className="mt-[0.45em] block font-mono text-[0.42em] tracking-[0.16em] text-muted-foreground">
          Do it. On the go.
        </span>
      ) : null}
    </>
  )

  if (!href) {
    return <span className={cn('inline-block select-none', className)}>{content}</span>
  }

  return (
    <Link
      href={href}
      aria-label="DOITGO"
      className={cn(
        'inline-block rounded-[3px] select-none max-lg:inline-flex max-lg:min-h-11 max-lg:flex-col max-lg:justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
        className,
      )}
    >
      {content}
    </Link>
  )
}
