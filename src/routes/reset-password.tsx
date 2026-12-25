import { revalidateLogic, useForm } from '@tanstack/react-form'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'
import { AuthShell } from '#/components/BrandHero'
import LinkExpired from '#/components/LinkExpired'
import PageMeta from '#/components/PageMeta'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import { TextField } from '#/components/form/fields'
import { Button } from '#/components/ui/button'
import {
  linkSchema,
  newPasswordFormSchema,
  resetPasswordSchema,
} from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'

/** The account behind the link, or null when the link no longer works. */
const checkLink = createServerFn({ method: 'POST' })
  .validator(linkSchema)
  .handler(async ({ data }) => {
    const { findByToken } = await import('#/lib/email-links.server')
    const user = await findByToken('reset', data.token)
    return user && { email: user.email }
  })

const savePassword = createServerFn({ method: 'POST' })
  .validator(resetPasswordSchema)
  .handler(async ({ data }) => {
    const { resetPassword } = await import('#/lib/account-email.server')
    await resetPassword(data)
    return { success: true }
  })

export const Route = createFileRoute('/reset-password')({
  validateSearch: z.object({ token: z.string().max(200).catch('') }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: ({ deps }) => checkLink({ data: deps }),
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  const account = Route.useLoaderData()
  const { token } = Route.useSearch()
  const router = useRouter()
  const { t } = useTranslation()
  const [error, setError] = useState('')

  const form = useForm({
    defaultValues: { newPassword: '', repeatPassword: '' },
    validators: {
      onSubmit: newPasswordFormSchema,
      onDynamic: newPasswordFormSchema,
    },
    validationLogic: revalidateLogic(),
    onSubmit: async ({ value }) => {
      setError('')
      try {
        await savePassword({ data: { token, newPassword: value.newPassword } })
        // Replaces the used link, so Back does not return to it.
        await router.navigate({ to: '/', replace: true })
      } catch (err) {
        setError(serverErrorMessage(err, t) ?? t('validation.serverError'))
      }
    },
  })

  if (!account)
    return <LinkExpired to="/forgot-password" label={t('auth.reset.again')} />

  return (
    <AuthShell>
      <PageMeta title={t('auth.reset.title')} description={t('meta.reset')} />
      <h1 className="text-3xl">{t('auth.reset.title')}</h1>
      <p className="mt-2 mb-8 text-muted-foreground">
        {t('auth.reset.subtitle')}
      </p>
      <FormErrorBanner message={error} />
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
        className="space-y-4"
      >
        {/* Tells password managers whose password this is. */}
        <input
          type="email"
          name="username"
          autoComplete="username"
          value={account.email}
          readOnly
          hidden
        />
        <form.Field
          name="newPassword"
          children={(field) => (
            <TextField
              field={field}
              label={t('account.password.new')}
              hint={t('auth.register.passwordHint')}
              id="newPassword"
              name="newPassword"
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
            />
          )}
        />
        <form.Field
          name="repeatPassword"
          children={(field) => (
            <TextField
              field={field}
              label={t('account.password.repeat')}
              id="repeatPassword"
              name="repeatPassword"
              type="password"
              required
              autoComplete="new-password"
            />
          )}
        />
        <form.Subscribe
          selector={(state) => state.isSubmitting}
          children={(isSubmitting) => (
            <Button
              type="submit"
              loading={isSubmitting}
              className="h-11 w-full sm:h-11"
            >
              {isSubmitting
                ? t('auth.reset.submitting')
                : t('auth.reset.submit')}
            </Button>
          )}
        />
      </form>
    </AuthShell>
  )
}
