import { cn } from 'cn'
import type { ReactNode } from 'react'

export const segmentedGroupClass =
  'flex h-11 rounded border border-input bg-muted p-0.5 sm:h-9'
export const segmentClass =
  'inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-medium whitespace-nowrap transition-colors'

/** Pick one of a few views or filters. */
export function Segmented<T extends string>({
  label,
  value,
  onValueChange,
  options,
  className,
}: {
  label: string
  value: T
  onValueChange: (value: T) => void
  options: ReadonlyArray<{
    value: T
    label: string
    icon?: ReactNode
    count?: number
  }>
  className?: string
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(segmentedGroupClass, className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onValueChange(option.value)}
          className={cn(
            segmentClass,
            'outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5',
            option.value === value
              ? 'bg-card text-foreground shadow-sm'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {option.icon}
          {option.label}
          {option.count !== undefined && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {option.count}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}
