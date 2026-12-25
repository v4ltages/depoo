import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { LoaderCircle } from '@keyline-icons/react'
import { cva } from 'class-variance-authority'
import type { VariantProps } from 'class-variance-authority'
import { cn } from 'cn'
import type { ComponentProps } from 'react'

const variants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded border text-sm font-semibold whitespace-nowrap no-underline transition outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background active:translate-y-px disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          'border-transparent bg-primary text-primary-foreground hover:bg-primary/85',
        outline:
          'border-input bg-card font-medium text-foreground hover:bg-muted aria-expanded:bg-muted',
        ghost:
          'border-transparent font-medium text-muted-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground',
        destructive:
          'border-transparent bg-destructive text-destructive-foreground hover:bg-destructive/90',
        'destructive-outline':
          'border-destructive/30 bg-card font-medium text-destructive hover:bg-destructive/10',
      },
      size: {
        default: 'h-11 px-3.5 sm:h-9',
        lg: 'h-11 px-4 sm:h-10',
        icon: 'size-11 sm:size-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

/** Button classes for a router `<Link>`; `className` overrides win. */
function buttonVariants(props?: Parameters<typeof variants>[0]) {
  return cn(variants(props))
}

/** Every button. Sizes are 44 px tall on phones. */
function Button({
  className,
  variant,
  size,
  loading = false,
  disabled,
  children,
  ...props
}: Omit<ComponentProps<typeof ButtonPrimitive>, 'className'> &
  VariantProps<typeof variants> & {
    className?: string
    /** Disables the button and swaps its icon for a spinner. */
    loading?: boolean
  }) {
  return (
    <ButtonPrimitive
      data-slot="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        buttonVariants({ variant, size }),
        loading && '[&>svg:not([data-spinner])]:hidden',
        className,
      )}
      {...props}
    >
      {loading && (
        <LoaderCircle
          data-spinner=""
          aria-hidden="true"
          className="size-4 animate-spin"
        />
      )}
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
