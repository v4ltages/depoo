import { Menu } from '@base-ui/react/menu'
import { ArrowUpDown, Check, KeyRound, LogOut } from '@keyline-icons/react'
import { Link, useRouteContext } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AuthUser, DistanceUnit } from '../lib/auth-context'
import { updateSettings } from '../lib/settings'
import { serverErrorMessage } from '../lib/zod-issues'
import { menuItemClass, menuPopupClass } from './ui/menu'

const logout = createServerFn({ method: 'POST' }).handler(async () => {
  const { logoutFn } = await import('#/lib/auth')
  return logoutFn()
})

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}

const separator = <div role="separator" className="my-1 h-px bg-border" />

/** Who is signed in, the distance unit, licenses and sign out. */
export default function AccountMenu({ user }: { user: AuthUser }) {
  const { t } = useTranslation()
  const { privacyUrl } = useRouteContext({ from: '__root__' })
  const [error, setError] = useState('')

  const changeUnit = async (distanceUnit: DistanceUnit) => {
    setError('')
    try {
      await updateSettings({ data: { distanceUnit } })
      // A full reload, so a half-filled form never mixes km and miles.
      window.location.reload()
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('account.error'))
    }
  }

  const signOut = async () => {
    setError('')
    try {
      await logout()
      window.location.href = '/'
    } catch {
      setError(t('account.signOutError'))
    }
  }

  return (
    <Menu.Root>
      <Menu.Trigger
        // Includes the visible initials, for people who use voice control.
        aria-label={`${t('account.label')}: ${user.name}, ${initials(user.name)}`}
        title={user.name}
        className="ml-2 inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary font-display text-xs font-bold text-primary-foreground transition outline-none hover:bg-primary/85 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background sm:size-9"
      >
        <span aria-hidden="true">{initials(user.name) || '?'}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner align="end" sideOffset={4} className="z-50">
          <Menu.Popup className={`${menuPopupClass} w-60`}>
            <div className="px-3 py-2 text-sm">
              <p className="truncate font-semibold text-foreground">
                {user.name}
              </p>
              <p className="truncate text-muted-foreground">{user.email}</p>
            </div>
            {separator}
            <Menu.RadioGroup
              value={user.distanceUnit}
              onValueChange={(value: DistanceUnit) => void changeUnit(value)}
            >
              <Menu.Group>
                <Menu.GroupLabel className="px-3 pt-1.5 pb-1 text-xs text-muted-foreground">
                  {t('account.distanceUnit')}
                </Menu.GroupLabel>
                {(['km', 'mi'] as const).map((unit) => (
                  <Menu.RadioItem
                    key={unit}
                    value={unit}
                    className={menuItemClass}
                  >
                    {t(`account.${unit}`)}
                    <Menu.RadioItemIndicator className="ml-auto">
                      <Check aria-hidden="true" className="size-4" />
                    </Menu.RadioItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.Group>
            </Menu.RadioGroup>
            {error && (
              <p role="alert" className="px-3 py-1 text-sm text-destructive">
                {error}
              </p>
            )}
            {separator}
            <Menu.LinkItem
              closeOnClick
              render={<Link to="/data" />}
              className={menuItemClass}
            >
              <ArrowUpDown
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              {t('transfer.title')}
            </Menu.LinkItem>
            <Menu.LinkItem
              closeOnClick
              render={<Link to="/account" />}
              className={menuItemClass}
            >
              <KeyRound
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              {t('account.title')}
            </Menu.LinkItem>
            <Menu.LinkItem
              closeOnClick
              render={<Link to="/licenses" />}
              className={menuItemClass}
            >
              {t('footer.openSource')}
            </Menu.LinkItem>
            {privacyUrl && (
              <Menu.LinkItem
                closeOnClick
                href={privacyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={menuItemClass}
              >
                {t('nav.privacy')}
              </Menu.LinkItem>
            )}
            <Menu.Item
              // Stays open to show an error; success leaves the page.
              closeOnClick={false}
              onClick={() => void signOut()}
              className={menuItemClass}
            >
              <LogOut
                aria-hidden="true"
                className="size-4 text-muted-foreground"
              />
              {t('nav.sign_out')}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
