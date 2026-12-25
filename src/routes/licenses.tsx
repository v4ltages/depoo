import { createFileRoute } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import PageMeta from '#/components/PageMeta'
import { Badge } from '#/components/ui/badge'
import { SectionTitle } from '#/components/ui/section'
import { devLicenses, runtimeLicenses } from '#/lib/oss-licenses'
import type { OssLicense } from '#/lib/oss-licenses'
import { SOURCE_URL } from '#/lib/source'

export const Route = createFileRoute('/licenses')({
  component: LicensesPage,
})

function LicenseSection({
  title,
  items,
}: {
  title: string
  items: OssLicense[]
}) {
  return (
    <section className="mb-10">
      <SectionTitle>{title}</SectionTitle>
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {items.map((item) => (
          <li
            key={item.name}
            className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-3 text-sm"
          >
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-link underline underline-offset-4 hover:text-foreground"
            >
              {item.name}
            </a>
            <span className="text-muted-foreground">v{item.version}</span>
            <Badge variant="quiet" className="ml-auto">
              {item.license}
            </Badge>
          </li>
        ))}
      </ul>
    </section>
  )
}

function LicensesPage() {
  const { t } = useTranslation()

  return (
    <main className="page-wrap px-4 pt-8 pb-12">
      <PageMeta title={t('licenses.title')} description={t('licenses.intro')} />
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl sm:text-4xl">{t('licenses.title')}</h1>
        <p className="mt-2 text-muted-foreground">{t('licenses.intro')}</p>

        <div className="mt-6 rounded-lg border border-border bg-card px-4 py-3 text-sm">
          <p>{t('footer.copyright', { year: new Date().getFullYear() })}</p>
          <p className="mt-1 flex flex-wrap gap-x-4">
            {[
              { href: SOURCE_URL, label: t('footer.sourceCode') },
              { href: '/LICENSE', label: t('footer.readLicense') },
              { href: '/BRANDING.md', label: t('footer.logoLicense') },
            ].map(({ href, label }) => (
              <a
                key={href}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center text-link underline underline-offset-4 hover:text-foreground sm:min-h-9"
              >
                {label}
              </a>
            ))}
          </p>
        </div>

        <blockquote className="mt-6 border-l-2 border-border pl-4 text-sm text-foreground">
          {t('licenses.thankYou')}
        </blockquote>

        <div className="mt-8">
          <LicenseSection
            title={t('licenses.runtime')}
            items={runtimeLicenses}
          />
          <LicenseSection title={t('licenses.devTools')} items={devLicenses} />
        </div>

        <p className="mt-8 text-xs text-muted-foreground">
          {t('licenses.note')}
        </p>
        {/* Made by the build, so there is none while developing. */}
        {import.meta.env.PROD && (
          <a
            href="/third-party-licenses.md"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex min-h-11 items-center text-sm text-link underline underline-offset-4 hover:text-foreground sm:min-h-9"
          >
            {t('licenses.fullTexts')}
          </a>
        )}
      </div>
    </main>
  )
}
