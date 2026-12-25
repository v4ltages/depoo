import { cn } from 'cn'
import type { ReactNode } from 'react'
import BayIcon from '../BayIcon'

/** Dashed panel: what goes here, and one action. */
export function EmptyState({
  title,
  description,
  action,
  icon = <BayIcon state="open" className="size-12" />,
  className,
}: {
  title: string
  description?: string
  action?: ReactNode
  /** Pass null for "no results" messages. */
  icon?: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center rounded-lg border border-dashed border-input px-4 py-10 text-center',
        className,
      )}
    >
      {icon && (
        <div aria-hidden="true" className="mb-4 flex gap-3 text-faint">
          {icon}
        </div>
      )}
      <p
        className={
          icon
            ? 'font-display text-lg font-bold'
            : 'text-sm text-muted-foreground'
        }
      >
        {title}
      </p>
      {description && (
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          {description}
        </p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
