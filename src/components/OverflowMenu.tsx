import { Menu } from '@base-ui/react/menu'
import { MoreVertical } from '@keyline-icons/react'
import type { IconProps } from '@keyline-icons/react'
import { cn } from 'cn'
import type { FunctionComponent } from 'react'
import { buttonVariants } from './ui/button'
import { menuItemClass, menuPopupClass } from './ui/menu'

interface OverflowMenuItem {
  key: string
  label: string
  onClick: () => void
  destructive?: boolean
  Icon?: FunctionComponent<IconProps>
}

export default function OverflowMenu({
  items,
  label,
  variant = 'ghost',
  className,
}: {
  items: OverflowMenuItem[]
  label: string
  /** `outline` next to other buttons, `ghost` on rows and cards. */
  variant?: 'ghost' | 'outline'
  className?: string
}) {
  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label}
        title={label}
        className={cn(buttonVariants({ variant, size: 'icon' }), className)}
      >
        <MoreVertical aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className={cn(menuPopupClass, 'w-44')}>
            {items.map((item) => (
              <Menu.Item
                key={item.key}
                onClick={item.onClick}
                className={cn(
                  menuItemClass,
                  item.destructive &&
                    'text-destructive data-[highlighted]:bg-destructive/10',
                )}
              >
                {item.Icon && (
                  <item.Icon
                    aria-hidden="true"
                    className={cn(
                      'size-4',
                      !item.destructive && 'text-muted-foreground',
                    )}
                  />
                )}
                {item.label}
              </Menu.Item>
            ))}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
