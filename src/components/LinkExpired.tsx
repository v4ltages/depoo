import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { AuthShell } from './BrandHero'
import PageMeta from './PageMeta'
import { buttonVariants } from './ui/button'

/** For a link from an email that is too old, already used or incomplete. */
export default function LinkExpired({
  to,
  label,
}: {
  to: '/forgot-password' | '/login'
  label: string
}) {
  const { t } = useTranslation()
  return (
    <AuthShell>
      <PageMeta
        title={t('auth.expired.title')}
        description={t('auth.expired.description')}
      />
      <h1 className="text-3xl">{t('auth.expired.title')}</h1>
      <p className="mt-2 text-muted-foreground">
        {t('auth.expired.description')}
      </p>
      <Link to={to} className={buttonVariants({ className: 'mt-6' })}>
        {label}
      </Link>
    </AuthShell>
  )
}
