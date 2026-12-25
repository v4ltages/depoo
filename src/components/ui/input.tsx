import { ChevronDown, Search } from '@keyline-icons/react'
import { cn } from 'cn'
import type { ComponentProps } from 'react'

/** Shared look of text fields, selects and textareas. */
const control =
  'w-full min-w-0 rounded border border-input bg-card px-3 text-base text-foreground transition-colors placeholder:text-faint focus:border-foreground focus:ring-1 focus:ring-foreground focus:outline-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive sm:text-sm'

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(control, 'h-11 sm:h-9', className)} {...props} />
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return (
    <textarea className={cn(control, 'min-h-20 py-2', className)} {...props} />
  )
}

/** Native select (best picker on phones) with our own chevron. */
export function Select({
  className,
  children,
  ...props
}: ComponentProps<'select'>) {
  return (
    <div className={cn('relative', className)}>
      <select
        className={cn(
          control,
          'h-11 cursor-pointer appearance-none truncate pr-8 sm:h-9',
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}

export function SearchInput({
  label,
  className,
  onValueChange,
  ...props
}: Omit<ComponentProps<'input'>, 'type' | 'onChange'> & {
  /** Placeholder and accessible name. */
  label: string
  onValueChange: (value: string) => void
}) {
  return (
    <div className={cn('relative w-full sm:w-72', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint"
      />
      <Input
        type="search"
        enterKeyHint="search"
        autoCapitalize="off"
        autoCorrect="off"
        aria-label={label}
        placeholder={label}
        className="pl-9"
        onChange={(event) => onValueChange(event.target.value)}
        {...props}
      />
    </div>
  )
}

export function Checkbox({
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="checkbox"
      className={cn(
        'size-4 shrink-0 cursor-pointer accent-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        className,
      )}
      {...props}
    />
  )
}

export const labelClass = 'mb-1.5 block text-sm font-medium text-foreground'

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null
  return (
    <p id={id} className="mt-1 text-sm text-destructive" role="alert">
      {message}
    </p>
  )
}
