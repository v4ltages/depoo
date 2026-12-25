import { Menu } from '@base-ui/react/menu'
import { Check, ChevronDown, Language } from '@keyline-icons/react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../lib/auth-context'
import { changeLang, normalizeLang } from '../lib/i18n'
import type { Lang } from '../lib/i18n'
import { updateSettings } from '../lib/settings'
import { buttonVariants } from './ui/button'
import { menuItemClass, menuPopupClass } from './ui/menu'

/** Each language in its own name, so anyone can find theirs. */
const LANGUAGES: Array<{ value: Lang; label: string }> = [
  { value: 'et', label: 'Eesti' },
  { value: 'en', label: 'English' },
]

export default function LanguageMenu() {
  const { i18n, t } = useTranslation()
  const user = useAuth()
  const current = normalizeLang(i18n.language) ?? 'en'
  const label = `${t('common.language')}: ${current.toUpperCase()}`

  const change = (language: Lang) => {
    changeLang(i18n, language)
    // Emails follow the app. If this fails, signing in sets it again.
    if (user) updateSettings({ data: { language } }).catch(() => {})
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label={label}
        title={label}
        className={buttonVariants({ variant: 'ghost', className: 'px-2.5' })}
      >
        <Language aria-hidden="true" className="size-4" />
        {current.toUpperCase()}
        <ChevronDown aria-hidden="true" className="size-3.5" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className={`${menuPopupClass} w-40`}>
            <Menu.RadioGroup value={current} onValueChange={change}>
              {LANGUAGES.map(({ value, label: name }) => (
                <Menu.RadioItem
                  key={value}
                  value={value}
                  closeOnClick
                  lang={value}
                  className={menuItemClass}
                >
                  {name}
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
