import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { cn } from 'cn'
import type { ReactNode } from 'react'

export const backdropClass = 'animate-fade-in fixed inset-0 z-50 bg-overlay'
export const viewportClass =
  'fixed inset-0 z-50 flex items-center justify-center p-4'
export const popupClass =
  'animate-modal-in w-full rounded-lg border border-border bg-card text-foreground shadow-xl outline-none'

/**
 * Modal shown for as long as it is mounted. Handles focus, Escape, outside
 * clicks and scroll lock. `sheet` docks it to the bottom edge.
 */
export function Dialog({
  label,
  onClose,
  sheet = false,
  className,
  children,
}: {
  label: string
  onClose: () => void
  sheet?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className={backdropClass} />
        <DialogPrimitive.Viewport
          className={cn(viewportClass, sheet && 'items-end p-0')}
        >
          <DialogPrimitive.Popup
            aria-label={label}
            className={cn(
              popupClass,
              sheet && 'rounded-b-none border-x-0 border-b-0',
              className,
            )}
          >
            {children}
          </DialogPrimitive.Popup>
        </DialogPrimitive.Viewport>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
