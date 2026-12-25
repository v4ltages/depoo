import { revalidateLogic, useForm } from '@tanstack/react-form'
import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AuthShell } from '#/components/BrandHero'
import PageMeta from '#/components/PageMeta'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import { TextField } from '#/components/form/fields'
import { Button, buttonVariants } from '#/components/ui/button'
import { forgotPasswordSchema } from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'

const requestReset = createServerFn({ method: 'POST' })
  .validator(forgotPasswordSchema)
  .handler(async ({ data }) => {
    const { requestPasswordReset } = await import('#/lib/account-email.server')
    await requestPasswordReset(data)
    return { success: true }
  })

export const Route = createFileRoute('/forgot-password')({
  beforeLoad: ({ context }) => {
    // Without email there is no link to send.
    if (!context.mailEnabled) throw redirect({ to: '/login' })
  },
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState('')

  const form = useForm({
    defaultValues: { email: '' },
    validators: {
      onSubmit: forgotPasswordSchema,
      onDynamic: forgotPasswordSchema,
    },
    validationLogic: revalidateLogic(),
    onSubmit: async ({ value }) => {
      setError('')
      try {
        await requestReset({ data: value })
        setSentTo(value.email.trim())
      } catch (err) {
        setError(serverErrorMessage(err, t) ?? t('validation.serverError'))
      }
    },
  })

  return (
    <AuthShell>
      <PageMeta title={t('auth.forgot.title')} description={t('meta.forgot')} />
      {sentTo ? (
        <div role="status">
          <h1 className="text-3xl">{t('auth.forgot.sentTitle')}</h1>
          <p className="mt-2 wrap-anywhere text-muted-foreground">
            {t('auth.forgot.sent', { email: sentTo })}
          </p>
          <p className="mt-4 text-sm text-muted-foreground">
            {t('auth.forgot.spam')}
          </p>
          <Link
            to="/login"
            className={buttonVariants({
              variant: 'outline',
              className: 'mt-6',
            })}
          >
            {t('auth.forgot.back')}
          </Link>
        </div>
      ) : (
        <>
          <h1 className="text-3xl">{t('auth.forgot.title')}</h1>
          <p className="mt-2 mb-8 text-muted-foreground">
            {t('auth.forgot.subtitle')}
          </p>
          <FormErrorBanner message={error} />
          <form
            onSubmit={(event) => {
              event.preventDefault()
              void form.handleSubmit()
            }}
            className="space-y-4"
          >
            <form.Field
              name="email"
              children={(field) => (
                <TextField
                  field={field}
                  label={t('auth.login.email')}
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder={t('placeholders.email')}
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
                    ? t('auth.forgot.submitting')
                    : t('auth.forgot.submit')}
                </Button>
              )}
            />
          </form>
          <p className="mt-8 text-sm">
            <Link
              to="/login"
              className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4 hover:text-brand"
            >
              {t('auth.forgot.back')}
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  )
}
