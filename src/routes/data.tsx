import { Download } from '@keyline-icons/react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { useTranslation } from 'react-i18next'
import { db } from '#/db/index'
import { vehicles } from '#/db/schema'
import { TRANSFER_KINDS } from '#/lib/transfer/fields'
import ImportFleet from '#/components/ImportFleet'
import PageMeta from '#/components/PageMeta'
import { buttonVariants } from '#/components/ui/button'

const getKnownVehicles = createServerFn({ method: 'GET' }).handler(async () => {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  const userId = session.data.userId
  if (!userId) return null
  return db
    .select({
      name: vehicles.name,
      licensePlate: vehicles.licensePlate,
      country: vehicles.country,
    })
    .from(vehicles)
    .where(eq(vehicles.userId, userId))
})

export const Route = createFileRoute('/data')({
  loader: async () => {
    const known = await getKnownVehicles()
    if (!known) throw redirect({ to: '/login' })
    return known
  },
  component: DataPage,
})

function DataPage() {
  const { t } = useTranslation()
  const known = Route.useLoaderData()

  return (
    <main className="page-wrap px-4 pt-8 pb-12">
      <PageMeta
        title={t('transfer.title')}
        description={t('transfer.description')}
      />
      <div className="mx-auto max-w-4xl">
        <h1 className="text-3xl sm:text-4xl">{t('transfer.title')}</h1>
        <p className="mt-2 text-muted-foreground">
          {t('transfer.description')}
        </p>

        <section aria-labelledby="import-title" className="mt-8">
          <h2 id="import-title" className="text-xl">
            {t('transfer.import.title')}
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {t('transfer.import.description')}
          </p>
          <ImportFleet known={known} />
        </section>

        <section
          aria-labelledby="export-title"
          className="mt-12 border-t border-border pt-8"
        >
          <h2 id="export-title" className="text-xl">
            {t('transfer.export.title')}
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {t('transfer.export.description')}
          </p>
          {known.length === 0 ? (
            <p className="text-sm">{t('transfer.export.empty')}</p>
          ) : (
            <>
              <SpreadsheetLinks href="/api/export?format=" />
              <h3 className="mt-6 text-base">{t('transfer.export.csv')}</h3>
              <ul className="mt-2 flex flex-wrap gap-2">
                {TRANSFER_KINDS.map((kind) => (
                  <li key={kind}>
                    <a
                      href={`/api/export?format=csv&kind=${kind}`}
                      download
                      className={buttonVariants({ variant: 'outline' })}
                    >
                      <Download aria-hidden="true" className="size-4" />
                      {t(`transfer.kinds.${kind}`)}
                      <span className="sr-only"> (CSV)</span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>

        <section
          aria-labelledby="everything-title"
          className="mt-12 border-t border-border pt-8"
        >
          <h2 id="everything-title" className="text-xl">
            {t('transfer.everything.title')}
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {t('transfer.everything.description')}
          </p>
          <SpreadsheetLinks href="/api/export?everything&format=" zipped />
        </section>
      </div>
    </main>
  )
}

/** The same download with an Excel or an OpenDocument spreadsheet. */
function SpreadsheetLinks({
  href,
  zipped = false,
}: {
  href: string
  zipped?: boolean
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {(
        [
          ['xlsx', 'Excel'],
          ['ods', 'OpenDocument'],
        ] as const
      ).map(([format, name]) => (
        <li key={format}>
          <a
            href={href + format}
            download
            className={buttonVariants({ variant: 'outline' })}
          >
            <Download aria-hidden="true" className="size-4" />
            {name} ({zipped ? '.zip' : `.${format}`})
          </a>
        </li>
      ))}
    </ul>
  )
}
