import { Menu } from '@base-ui/react/menu'
import { Check, Monitor, Moon, Sun } from '@keyline-icons/react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { ensureSystemThemeListener, setTheme, useTheme } from '../lib/theme'
import type { Theme } from '../lib/theme'
import { buttonVariants } from './ui/button'
import { menuItemClass, menuPopupClass } from './ui/menu'

const THEMES: Array<{ value: Theme; Icon: typeof Sun }> = [
  { value: 'auto', Icon: Monitor },
  { value: 'light', Icon: Sun },
  { value: 'dark', Icon: Moon },
]

/** Follow the device, or always light or dark. */
export default function ThemeMenu() {
  const { t } = useTranslation()
  const theme = useTheme()
  const { Icon } = THEMES.find((item) => item.value === theme) ?? THEMES[0]
  const label = `${t('common.theme.label')}: ${t(`common.theme.${theme}`)}`

  useEffect(() => {
    ensureSystemThemeListener()
  }, [])

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label}
        title={label}
        className={buttonVariants({ variant: 'ghost', className: 'px-2.5' })}
      >
        <Icon aria-hidden="true" className="size-4" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className={`${menuPopupClass} w-52`}>
            <Menu.RadioGroup
              value={theme}
              onValueChange={(value: Theme) => setTheme(value)}
            >
              {THEMES.map(({ value, Icon: ItemIcon }) => (
                <Menu.RadioItem
                  key={value}
                  value={value}
                  closeOnClick
                  className={menuItemClass}
                >
                  <ItemIcon
                    aria-hidden="true"
                    className="size-4 text-muted-foreground"
                  />
                  {t(`common.theme.${value}`)}
                  <Menu.RadioItemIndicator className="ml-auto">
                    <Check aria-hidden="true" className="size-4" />
                  </Menu.RadioItemIndicator>
                </Menu.RadioItem>
              ))}
            </Menu.RadioGroup>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
