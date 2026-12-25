import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import PageMeta from './components/PageMeta'
import { Button, buttonVariants } from './components/ui/button'
import { routeTree } from './routeTree.gen'

function NotFound() {
  const { t } = useTranslation()
  return (
    <main className="page-wrap flex min-h-[50vh] items-center justify-center px-4">
      <PageMeta title={t('common.notFound')} description={t('meta.notFound')} />
      <div className="text-center">
        <h1 className="text-3xl font-bold">{t('common.notFound')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t('common.notFoundDesc')}
        </p>
        <a href="/" className={buttonVariants({ className: 'mt-6' })}>
          {t('common.backToFleet')}
        </a>
      </div>
    </main>
  )
}

/** Something broke while loading or drawing a page. */
function ErrorPage() {
  const { t } = useTranslation()
  return (
    <main className="page-wrap flex min-h-[50vh] items-center justify-center px-4">
      <PageMeta
        title={t('common.errorTitle')}
        description={t('common.errorDesc')}
      />
      <div role="alert" className="text-center">
        <h1 className="text-3xl font-bold">{t('common.errorTitle')}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t('common.errorDesc')}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button onClick={() => window.location.reload()}>
            {t('common.tryAgain')}
          </Button>
          <a href="/" className={buttonVariants({ variant: 'outline' })}>
            {t('common.backToFleet')}
          </a>
        </div>
      </div>
    </main>
  )
}

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: ErrorPage,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
