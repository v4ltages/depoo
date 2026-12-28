import { Link, useRouteContext } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { SOURCE_URL } from '#/lib/source'
import BayIcon from './BayIcon'

const LEGEND = ['ok', 'soon', 'overdue', 'issue', 'service'] as const

const footerLinkClass =
  'inline-flex min-h-11 items-center underline-offset-4 hover:text-foreground hover:underline sm:min-h-9'

/**
 * Sign-in and sign-up layout: a dark brand panel that explains the bay
 * states, next to the form. The panel forces dark tokens with `.dark`.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <main className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="dark relative hidden flex-col items-center justify-center overflow-hidden bg-background px-12 py-14 text-foreground lg:flex">
        <div className="w-full max-w-md">
          <p className="font-display text-4xl leading-[1.1] font-extrabold tracking-tight">
            {t('common.tagline')}
          </p>
          <ul className="mt-10 space-y-4">
            {LEGEND.map((state) => (
              <li key={state} className="flex items-center gap-4">
                <BayIcon state={state} className="size-8 text-foreground" />
                <span>
                  <span className="block font-semibold">
                    {t(`dashboard.board.${state}`)}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {t(`auth.brand.${state}`)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-10 border-t border-border pt-6 text-base text-muted-foreground">
            {t('auth.brand.footer')}
          </p>
        </div>
      </section>
      <div className="flex flex-col items-center px-4 pt-10 pb-4 sm:pt-16">
        <div className="w-full max-w-sm lg:my-auto">
          <div className="mb-8 lg:hidden">
            <p className="text-sm text-muted-foreground">
              {t('common.tagline')}
            </p>
          </div>
          {children}
        </div>
        <AuthFooter />
      </div>
    </main>
  )
}

/** Links for people who are not signed in, and so have no account menu. */
function AuthFooter() {
  const { t } = useTranslation()
  const { privacyUrl } = useRouteContext({ from: '__root__' })
  return (
    <footer className="mt-auto flex flex-wrap justify-center gap-x-6 pt-10 text-sm text-muted-foreground lg:mt-0">
      {privacyUrl && (
        <a
          href={privacyUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={footerLinkClass}
        >
          {t('nav.privacy')}
        </a>
      )}
      <a
        href={SOURCE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={footerLinkClass}
      >
        {t('footer.sourceCode')}
      </a>
      <Link to="/licenses" className={footerLinkClass}>
        {t('footer.openSource')}
      </Link>
    </footer>
  )
}
