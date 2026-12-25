import { Link, useLocation, useRouteContext } from '@tanstack/react-router'
import { useAuth } from '../lib/auth-context'
import { useTranslation } from 'react-i18next'
import { buttonVariants } from './ui/button'
import ThemeMenu from './ThemeMenu'
import AccountMenu from './AccountMenu'
import LanguageMenu from './LanguageMenu'

const navLink =
  'relative inline-flex h-16 items-center px-1 text-sm font-medium text-muted-foreground no-underline transition-colors hover:text-foreground data-[status=active]:text-foreground data-[status=active]:after:absolute data-[status=active]:after:inset-x-0 data-[status=active]:after:bottom-0 data-[status=active]:after:h-0.5 data-[status=active]:after:bg-brand'

export default function Header() {
  const user = useAuth()
  const { registrationOpen } = useRouteContext({ from: '__root__' })
  const { t } = useTranslation()
  const pathname = useLocation({ select: (location) => location.pathname })
  // Phones have room for one: the page you are not on.
  const onLogin = pathname === '/login'
  const inFleet = pathname === '/' || pathname.startsWith('/vehicles')

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background px-4">
      <nav
        aria-label={t('nav.label')}
        className="page-wrap flex h-16 flex-nowrap items-center gap-2 sm:gap-6"
      >
        <Link
          to="/"
          className="inline-flex shrink-0 items-center no-underline transition-opacity hover:opacity-80"
        >
          <img
            src="/depoo-logo.png"
            alt={t('common.appName')}
            width={111}
            height={28}
            className="h-7 w-auto translate-y-[11%] dark:hidden"
          />
          <img
            src="/depoo-logo-dark.png"
            alt={t('common.appName')}
            width={111}
            height={28}
            className="hidden h-7 w-auto translate-y-[11%] dark:block"
          />
        </Link>

        {user && (
          <div className="hidden items-center gap-5 sm:flex">
            <Link
              to="/"
              data-status={inFleet ? 'active' : undefined}
              aria-current={inFleet ? 'page' : undefined}
              className={navLink}
            >
              {t('nav.fleet')}
            </Link>
          </div>
        )}

        <div className="ml-auto flex items-center gap-1">
          <LanguageMenu />
          {/* Signed out, a phone has no room for it next to the buttons. */}
          <div className={user ? undefined : 'hidden sm:block'}>
            <ThemeMenu />
          </div>
          {user ? (
            <AccountMenu user={user} />
          ) : (
            <div className="flex items-center gap-1 sm:ml-2">
              <Link
                to="/login"
                className={buttonVariants({
                  variant: 'ghost',
                  className:
                    onLogin && registrationOpen ? 'max-sm:hidden' : undefined,
                })}
              >
                {t('nav.sign_in')}
              </Link>
              {registrationOpen && (
                <Link
                  to="/register"
                  className={buttonVariants({
                    className: onLogin ? undefined : 'max-sm:hidden',
                  })}
                >
                  {t('nav.sign_up')}
                </Link>
              )}
            </div>
          )}
        </div>
      </nav>
    </header>
  )
}
