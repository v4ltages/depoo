import { useRouteContext } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import BayIcon from './BayIcon'

const LEGEND = ['ok', 'soon', 'overdue', 'issue', 'service'] as const

/**
 * Sign-in and sign-up layout: a dark brand panel that explains the bay
 * states, next to the form. The panel forces dark tokens with `.dark`.
 */
export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const { privacyUrl } = useRouteContext({ from: '__root__' })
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
      <div className="flex items-start justify-center px-4 py-10 sm:py-16 lg:items-center">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <p className="text-sm text-muted-foreground">
              {t('common.tagline')}
            </p>
          </div>
          {children}
          {privacyUrl && (
            <p className="mt-8 text-sm">
              <a
                href={privacyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground sm:min-h-9"
              >
                {t('nav.privacy')}
              </a>
            </p>
          )}
        </div>
      </div>
    </main>
  )
}
