import { Button } from '#/components/ui/button'
import { useForm, revalidateLogic } from '@tanstack/react-form'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { TextField } from '#/components/form/fields'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import { loginSchema } from '#/lib/schemas/auth'
import type { LoginInput } from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import PageMeta from '#/components/PageMeta'
import { AuthShell } from '#/components/BrandHero'

export const Route = createFileRoute('/login')({
  component: LoginPage,
})

const loginServerFn = createServerFn({ method: 'POST' })
  .validator(loginSchema)
  .handler(async ({ data }) => {
    const { loginFn } = await import('#/lib/auth')
    return loginFn(data)
  })

function LoginPage() {
  const { registrationOpen, mailEnabled } = Route.useRouteContext()
  const router = useRouter()
  const { t } = useTranslation()
  const [serverError, setServerError] = useState('')

  const form = useForm({
    defaultValues: { email: '', password: '' } satisfies LoginInput,
    validators: { onSubmit: loginSchema, onDynamic: loginSchema },
    validationLogic: revalidateLogic(),
    onSubmit: async ({ value }) => {
      setServerError('')
      try {
        await loginServerFn({ data: value })
        router.navigate({ to: '/' })
      } catch (err) {
        setServerError(serverErrorMessage(err, t) ?? t('auth.login.error'))
      }
    },
  })

  return (
    <AuthShell>
      <PageMeta title={t('auth.login.title')} description={t('meta.login')} />
      <div>
        <div className="mb-8">
          <div>
            <h1 className="text-3xl">{t('auth.login.title')}</h1>
            <p className="mt-2 text-muted-foreground">
              {t('auth.login.subtitle')}
            </p>
          </div>
        </div>

        <FormErrorBanner message={serverError} />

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
          <form.Field
            name="password"
            children={(field) => (
              <TextField
                field={field}
                label={t('auth.login.password')}
                id="password"
                name="password"
                type="password"
                required
                autoComplete="current-password"
                placeholder={t('placeholders.password')}
              />
            )}
          />
          {mailEnabled && (
            <p className="text-sm">
              <Link
                to="/forgot-password"
                className="inline-flex min-h-9 items-center text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                {t('auth.login.forgot')}
              </Link>
            </p>
          )}
          <form.Subscribe
            selector={(state) => ({
              disabled: !state.canSubmit,
              isSubmitting: state.isSubmitting,
            })}
          >
            {({ disabled, isSubmitting }) => (
              <Button
                type="submit"
                disabled={disabled}
                loading={isSubmitting}
                className="h-11 w-full sm:h-11"
              >
                {isSubmitting
                  ? t('auth.login.submitting')
                  : t('auth.login.submit')}
              </Button>
            )}
          </form.Subscribe>
        </form>

        {registrationOpen && (
          <p className="mt-8 text-sm text-muted-foreground">
            {t('auth.login.noAccount')}{' '}
            <Link
              to="/register"
              className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4 hover:text-brand"
            >
              {t('auth.login.createOne')}
            </Link>
          </p>
        )}
      </div>
    </AuthShell>
  )
}
