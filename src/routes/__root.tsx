import { useMemo } from 'react'
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { createServerFn } from '@tanstack/react-start'
import { I18nextProvider, useTranslation } from 'react-i18next'
import FocusOnNavigate from '../components/FocusOnNavigate'
import { buttonVariants } from '../components/ui/button'
import Header from '../components/Header'
import { AuthProvider } from '../lib/auth-context'
import {
  createLangInstance,
  normalizeLang,
  readCookieLang,
  writeCookieLang,
} from '../lib/i18n'

import appCss from '../styles.css?url'

const THEME_INIT_SCRIPT = `(function(){try{var s=localStorage.getItem('theme');var m=s==='light'||s==='dark'||s==='auto'?s:'auto';var d=window.matchMedia('(prefers-color-scheme:dark)').matches;var v=m==='auto'?(d?'dark':'light'):m;var r=document.documentElement;r.classList.remove('light','dark');r.classList.add(v);if(m==='auto')r.removeAttribute('data-theme');else r.setAttribute('data-theme',m);r.style.colorScheme=v;}catch(e){}})();`

const getRootContext = createServerFn({ method: 'GET' }).handler(async () => {
  const [
    { getCurrentUserFn },
    { resolveLang },
    { isRegistrationOpen },
    { isMailEnabled },
    { pageLinks },
  ] = await Promise.all([
    import('#/lib/auth'),
    import('#/lib/lang.server'),
    import('#/lib/registration.server'),
    import('#/lib/mail.server'),
    import('#/lib/pages.server'),
  ])
  const user = await getCurrentUserFn()
  return {
    user,
    lang: resolveLang(),
    mailEnabled: isMailEnabled(),
    pageLinks: await pageLinks(),
    registrationOpen: isRegistrationOpen(),
  }
})

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      // Titles and descriptions come from `PageMeta` on each page.
      { name: 'application-name', content: 'Depoo' },
      { name: 'color-scheme', content: 'light dark' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      {
        rel: 'icon',
        type: 'image/png',
        sizes: '32x32',
        href: '/favicon-32.png',
      },
      {
        rel: 'icon',
        type: 'image/png',
        sizes: '512x512',
        href: '/icon-512.png',
      },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      { rel: 'manifest', href: '/manifest.webmanifest' },
    ],
  }),
  beforeLoad: async () => {
    const context = await getRootContext()
    if (typeof window !== 'undefined' && !readCookieLang()) {
      try {
        const saved = normalizeLang(localStorage.getItem('lang'))
        if (saved) writeCookieLang(saved)
      } catch {
        // storage unavailable
      }
    }
    return context
  },
  component: RootComponent,
  shellComponent: RootDocument,
})

function RootComponent() {
  const { user, lang } = Route.useRouteContext()
  const i18nInstance = useMemo(() => createLangInstance(lang), [lang])

  return (
    <I18nextProvider i18n={i18nInstance}>
      <AuthProvider user={user}>
        <SkipLink />
        <Header />
        <div id="content" tabIndex={-1} className="outline-none">
          <Outlet />
        </div>
        <FocusOnNavigate />
      </AuthProvider>
    </I18nextProvider>
  )
}

/** First stop for the keyboard: past the header, straight to the page. */
function SkipLink() {
  const { t } = useTranslation()
  return (
    <a
      href="#content"
      className={buttonVariants({
        className:
          'sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:h-11 focus:px-4',
      })}
      onClick={(event) => {
        // Moves focus without putting #content in the address or history.
        event.preventDefault()
        document.getElementById('content')?.focus()
      }}
    >
      {t('common.skipToContent')}
    </a>
  )
}

function RootDocument({ children }: { children: React.ReactNode }) {
  const { lang } = Route.useRouteContext()

  return (
    <html lang={lang} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="antialiased">
        {children}
        <div className="hidden sm:block">
          <TanStackDevtools
            config={{ position: 'bottom-right' }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        </div>
        <Scripts />
      </body>
    </html>
  )
}
