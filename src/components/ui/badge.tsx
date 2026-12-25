import { cva } from 'class-variance-authority'
import type { VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import type { ComponentProps } from 'react'

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2 py-px text-xs font-medium whitespace-nowrap [&_svg:not([class*='size-'])]:size-3",
  {
    variants: {
      variant: {
        neutral: 'border-transparent bg-secondary text-foreground',
        outline: 'border-input text-foreground',
        quiet: 'border-border text-muted-foreground',
        accent: 'border-destructive/40 text-destructive',
        solid: 'border-transparent bg-destructive text-destructive-foreground',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
)

export type BadgeVariant = NonNullable<
  VariantProps<typeof badgeVariants>['variant']
>

export function Badge({
  className,
  variant,
  ...props
}: ComponentProps<'span'> & { variant?: BadgeVariant }) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

/** Number next to a tab or filter label. */
export function CountBadge({
  accent = false,
  children,
}: {
  accent?: boolean
  children: number
}) {
  return (
    <span
      className={cn(
        'inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-px text-xs font-semibold tabular-nums',
        accent
          ? 'bg-destructive text-destructive-foreground'
          : 'bg-secondary text-foreground',
      )}
    >
      {children}
    </span>
  )
}
