import { Link, createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { AuthShell } from '#/components/BrandHero'
import LinkExpired from '#/components/LinkExpired'
import PageMeta from '#/components/PageMeta'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import { Button, buttonVariants } from '#/components/ui/button'
import { linkSchema } from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'

/** The address behind the link, or null when the link no longer works. */
const checkLink = createServerFn({ method: 'POST' })
  .validator(linkSchema)
  .handler(async ({ data }) => {
    const { findByToken } = await import('#/lib/email-links.server')
    const user = await findByToken('confirm', data.token)
    return user && { email: user.email }
  })

const confirm = createServerFn({ method: 'POST' })
  .validator(linkSchema)
  .handler(async ({ data }) => {
    const { confirmEmail } = await import('#/lib/account-email.server')
    await confirmEmail(data.token)
    return { success: true }
  })

export const Route = createFileRoute('/confirm-email')({
  validateSearch: z.object({ token: z.string().max(200).catch('') }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: ({ deps }) => checkLink({ data: deps }),
  component: ConfirmEmailPage,
})

/**
 * Asks for a click instead of confirming at once: mail scanners open links
 * too, and would confirm an address nobody has looked at.
 */
function ConfirmEmailPage() {
  const account = Route.useLoaderData()
  const { token } = Route.useSearch()
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  if (!account)
    return <LinkExpired to="/login" label={t('auth.confirm.again')} />

  const submit = async () => {
    setError('')
    setBusy(true)
    try {
      await confirm({ data: { token } })
      setDone(true)
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('validation.serverError'))
    }
    setBusy(false)
  }

  return (
    <AuthShell>
      <PageMeta
        title={t('auth.confirm.title')}
        description={t('meta.confirm')}
      />
      {done ? (
        <div role="status">
          <h1 className="text-3xl">{t('auth.confirm.doneTitle')}</h1>
          <p className="mt-2 text-muted-foreground">{t('auth.confirm.done')}</p>
          <Link to="/" className={buttonVariants({ className: 'mt-6' })}>
            {t('auth.confirm.open')}
          </Link>
        </div>
      ) : (
        <>
          <h1 className="text-3xl">{t('auth.confirm.title')}</h1>
          <p className="mt-2 mb-6 wrap-anywhere text-muted-foreground">
            {t('auth.confirm.description', { email: account.email })}
          </p>
          <FormErrorBanner message={error} />
          <Button loading={busy} onClick={() => void submit()}>
            {t('auth.confirm.submit')}
          </Button>
        </>
      )}
    </AuthShell>
  )
}
