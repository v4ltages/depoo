import { CircleAlert, CircleCheck } from '@keyline-icons/react'
import { cn } from 'cn'
import type { ReactNode } from 'react'

/** Error or success message. Renders nothing without content. */
export function Alert({
  variant = 'destructive',
  className,
  children,
}: {
  variant?: 'destructive' | 'success'
  className?: string
  children?: ReactNode
}) {
  if (!children) return null
  const error = variant === 'destructive'
  const Icon = error ? CircleAlert : CircleCheck
  return (
    <div
      role={error ? 'alert' : 'status'}
      className={cn(
        'flex items-start gap-2 rounded border px-4 py-3 text-sm',
        error
          ? 'border-destructive/30 bg-destructive/10 text-destructive'
          : 'border-border bg-card text-foreground',
        className,
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </div>
  )
}
