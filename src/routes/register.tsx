import { Button, buttonVariants } from '#/components/ui/button'
import { segmentClass, segmentedGroupClass } from '#/components/ui/segmented'
import { useForm, revalidateLogic } from '@tanstack/react-form'
import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { TextField } from '#/components/form/fields'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import {
  ACCOUNT_TYPES,
  registerFormSchema,
  registerSchema,
} from '#/lib/schemas/auth'
import type { AccountType, RegisterFormInput } from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import PageMeta from '#/components/PageMeta'
import { AuthShell } from '#/components/BrandHero'

export const Route = createFileRoute('/register')({
  component: RegisterRoute,
})

const registerServerFn = createServerFn({ method: 'POST' })
  .validator(registerSchema)
  .handler(async ({ data }) => {
    const { registerFn } = await import('#/lib/auth')
    return registerFn(data)
  })

function RegisterRoute() {
  const { registrationOpen } = Route.useRouteContext()
  return registrationOpen ? <RegisterPage /> : <RegistrationClosed />
}

function RegistrationClosed() {
  const { t } = useTranslation()
  return (
    <AuthShell>
      <PageMeta
        title={t('auth.closed.title')}
        description={t('auth.closed.description')}
      />
      <h1 className="text-3xl">{t('auth.closed.title')}</h1>
      <p className="mt-2 text-muted-foreground">
        {t('auth.closed.description')}
      </p>
      <Link to="/login" className={buttonVariants({ className: 'mt-6' })}>
        {t('nav.sign_in')}
      </Link>
    </AuthShell>
  )
}

function RegisterPage() {
  const router = useRouter()
  const { t } = useTranslation()
  const [serverError, setServerError] = useState('')

  const form = useForm({
    defaultValues: {
      accountType: 'company' as AccountType,
      companyName: '',
      vatNumber: '',
      firstName: '',
      lastName: '',
      email: '',
      password: '',
      confirmPassword: '',
    } satisfies RegisterFormInput,
    validators: {
      onSubmit: registerFormSchema,
      onDynamic: registerFormSchema,
    },
    validationLogic: revalidateLogic(),
    onSubmit: async ({ value }) => {
      setServerError('')
      try {
        await registerServerFn({
          data: {
            accountType: value.accountType,
            companyName: value.companyName,
            vatNumber: value.vatNumber,
            firstName: value.firstName,
            lastName: value.lastName,
            email: value.email,
            password: value.password,
          },
        })
        router.navigate({ to: '/' })
      } catch (err) {
        setServerError(serverErrorMessage(err, t) ?? t('auth.register.error'))
      }
    },
  })

  return (
    <AuthShell>
      <PageMeta
        title={t('auth.register.title')}
        description={t('meta.register')}
      />
      <div>
        <div className="mb-8">
          <div>
            <h1 className="text-3xl">{t('auth.register.title')}</h1>
            <p className="mt-2 text-muted-foreground">
              {t('auth.register.subtitle')}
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
            name="accountType"
            children={(field) => (
              <fieldset>
                <legend className="sr-only">
                  {t('auth.register.accountType')}
                </legend>
                <div className={segmentedGroupClass}>
                  {ACCOUNT_TYPES.map((type) => (
                    <label
                      key={type}
                      className={`${segmentClass} text-muted-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-ring`}
                    >
                      <input
                        type="radio"
                        name="accountType"
                        value={type}
                        checked={field.state.value === type}
                        onChange={() => field.handleChange(type)}
                        className="sr-only"
                      />
                      {t(`auth.register.${type}`)}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
          />
          <form.Subscribe
            selector={(state) => state.values.accountType}
            children={(accountType) =>
              accountType === 'company' ? (
                <>
                  <form.Field
                    name="companyName"
                    children={(field) => (
                      <TextField
                        field={field}
                        label={t('auth.register.companyName')}
                        id="companyName"
                        name="companyName"
                        type="text"
                        required
                        autoComplete="organization"
                        placeholder={t('placeholders.companyName')}
                      />
                    )}
                  />
                  <form.Field
                    name="vatNumber"
                    children={(field) => (
                      <TextField
                        field={field}
                        label={t('auth.register.vatNumber')}
                        hint={t('account.company.vatHint')}
                        id="vatNumber"
                        name="vatNumber"
                        type="text"
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                      />
                    )}
                  />
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <form.Field
                    name="firstName"
                    children={(field) => (
                      <TextField
                        field={field}
                        label={t('auth.register.firstName')}
                        id="firstName"
                        name="firstName"
                        type="text"
                        required
                        autoComplete="given-name"
                        placeholder={t('placeholders.firstName')}
                      />
                    )}
                  />
                  <form.Field
                    name="lastName"
                    children={(field) => (
                      <TextField
                        field={field}
                        label={t('auth.register.lastName')}
                        id="lastName"
                        name="lastName"
                        type="text"
                        required
                        autoComplete="family-name"
                        placeholder={t('placeholders.lastName')}
                      />
                    )}
                  />
                </div>
              )
            }
          />
          <form.Field
            name="email"
            children={(field) => (
              <TextField
                field={field}
                label={t('auth.register.email')}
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
                label={t('auth.register.password')}
                hint={t('auth.register.passwordHint')}
                id="password"
                name="password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
              />
            )}
          />
          <form.Field
            name="confirmPassword"
            children={(field) => (
              <TextField
                field={field}
                label={t('auth.register.confirmPassword')}
                id="confirmPassword"
                name="confirmPassword"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                placeholder={t('placeholders.passwordRepeat')}
              />
            )}
          />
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
                  ? t('auth.register.submitting')
                  : t('auth.register.submit')}
              </Button>
            )}
          </form.Subscribe>
        </form>

        <p className="mt-8 text-sm text-muted-foreground">
          {t('auth.register.hasAccount')}{' '}
          <Link
            to="/login"
            className="font-semibold text-foreground underline decoration-brand decoration-2 underline-offset-4 hover:text-brand"
          >
            {t('auth.register.signIn')}
          </Link>
        </p>
      </div>
    </AuthShell>
  )
}
