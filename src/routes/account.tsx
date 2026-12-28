import { revalidateLogic, useForm } from '@tanstack/react-form'
import {
  Link,
  createFileRoute,
  redirect,
  useRouter,
} from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import AccountDetails from '#/components/AccountDetails'
import ChangeEmail from '#/components/ChangeEmail'
import ConfirmDialog from '#/components/ConfirmDialog'
import ConfirmEmailNotice from '#/components/ConfirmEmailNotice'
import DeadlineReminders from '#/components/DeadlineReminders'
import PageMeta from '#/components/PageMeta'
import SignedInDevices from '#/components/SignedInDevices'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import { TextField } from '#/components/form/fields'
import { Button } from '#/components/ui/button'
import { useAuth } from '#/lib/auth-context'
import {
  changePasswordFormSchema,
  changePasswordSchema,
  deleteAccountSchema,
} from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'

const changePassword = createServerFn({ method: 'POST' })
  .validator(changePasswordSchema)
  .handler(async ({ data }) => {
    const { changePassword: change } = await import('#/lib/account.server')
    await change(data)
    return { success: true }
  })

const getDevices = createServerFn({ method: 'GET' }).handler(async () => {
  const { listDevices } = await import('#/lib/devices.server')
  return listDevices()
})

const deleteAccount = createServerFn({ method: 'POST' })
  .validator(deleteAccountSchema)
  .handler(async ({ data }) => {
    const { deleteAccount: remove } = await import('#/lib/account.server')
    await remove(data)
    return { success: true }
  })

export const Route = createFileRoute('/account')({
  beforeLoad: ({ context }) => {
    if (!context.user) throw redirect({ to: '/login' })
  },
  loader: () => getDevices(),
  component: AccountPage,
})

function AccountPage() {
  const { t } = useTranslation()
  const user = useAuth()
  const { mailEnabled } = Route.useRouteContext()
  const devices = Route.useLoaderData()

  return (
    <main className="page-wrap px-4 pt-8 pb-12">
      <PageMeta title={t('account.title')} description={t('meta.account')} />
      <div className="mx-auto max-w-4xl">
        <h1 className="text-3xl sm:text-4xl">{t('account.title')}</h1>
        <p className="mt-2 mb-6 wrap-anywhere text-muted-foreground">
          {user?.email}
        </p>
        <ConfirmEmailNotice />

        {user && mailEnabled && (
          <section
            aria-labelledby="reminders-title"
            className="mt-8 border-b border-border pb-8"
          >
            <h2 id="reminders-title" className="text-xl">
              {t('account.reminders.title')}
            </h2>
            <p className="mt-1 mb-4 text-sm text-muted-foreground">
              {t('account.reminders.description')}
            </p>
            <DeadlineReminders current={user.deadlineNoticeDays} />
          </section>
        )}

        {user && (
          <>
            <section
              aria-labelledby="details-title"
              className="mt-8 border-b border-border pb-8"
            >
              <h2 id="details-title" className="mb-4 text-xl">
                {t('account.details.title')}
              </h2>
              <AccountDetails user={user} />
            </section>

            <section
              aria-labelledby="email-title"
              className="mt-8 border-b border-border pb-8"
            >
              <h2 id="email-title" className="text-xl">
                {t('account.email.title')}
              </h2>
              <p className="mt-1 mb-4 text-sm text-muted-foreground">
                {t('account.email.description')}
              </p>
              <ChangeEmail current={user.email} />
            </section>
          </>
        )}

        <section aria-labelledby="password-title" className="mt-8">
          <h2 id="password-title" className="text-xl">
            {t('account.password.title')}
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {t('account.password.description')}
          </p>
          <ChangePassword email={user?.email ?? ''} />
        </section>

        <section
          aria-labelledby="devices-title"
          className="mt-8 border-t border-border pt-8"
        >
          <h2 id="devices-title" className="text-xl">
            {t('account.devices.title')}
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {t('account.devices.description')}
          </p>
          <SignedInDevices devices={devices} />
        </section>

        <section
          aria-labelledby="delete-title"
          className="mt-12 border-t border-border pt-8"
        >
          <h2 id="delete-title" className="text-xl">
            {t('account.delete.title')}
          </h2>
          <p className="mt-1 mb-4 text-sm text-muted-foreground">
            {t('account.delete.description')}{' '}
            <Link to="/data" className="font-semibold underline">
              {t('account.delete.exportFirst')}
            </Link>
          </p>
          <DeleteAccount />
        </section>
      </div>
    </main>
  )
}

function ChangePassword({ email }: { email: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const form = useForm({
    defaultValues: { currentPassword: '', newPassword: '', repeatPassword: '' },
    validators: {
      onSubmit: changePasswordFormSchema,
      onDynamic: changePasswordFormSchema,
    },
    validationLogic: revalidateLogic(),
    onSubmit: async ({ value, formApi }) => {
      setError('')
      setSaved(false)
      try {
        await changePassword({
          data: {
            currentPassword: value.currentPassword,
            newPassword: value.newPassword,
          },
        })
        formApi.reset()
        setSaved(true)
        // The other devices are gone from the list.
        await router.invalidate()
      } catch (err) {
        setError(serverErrorMessage(err, t) ?? t('validation.serverError'))
      }
    },
  })

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
      className="max-w-sm space-y-4"
    >
      <FormErrorBanner message={error} />
      {/* Tells password managers whose password this is. */}
      <input
        type="email"
        name="username"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />
      <form.Field
        name="currentPassword"
        children={(field) => (
          <TextField
            field={field}
            label={t('account.password.current')}
            id="currentPassword"
            name="currentPassword"
            type="password"
            required
            autoComplete="current-password"
          />
        )}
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
          <Button type="submit" loading={isSubmitting}>
            {t('account.password.submit')}
          </Button>
        )}
      />
      <p role="status" className="text-sm">
        {saved && t('account.password.saved')}
      </p>
    </form>
  )
}

function DeleteAccount() {
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)

  const form = useForm({
    defaultValues: { password: '' },
    validators: {
      onSubmit: deleteAccountSchema,
      onDynamic: deleteAccountSchema,
    },
    validationLogic: revalidateLogic(),
    onSubmit: () => {
      setError('')
      setConfirming(true)
    },
  })

  const remove = async () => {
    setConfirming(false)
    try {
      await deleteAccount({ data: form.state.values })
      // A full reload, so nothing of the account stays in memory.
      window.location.href = '/login'
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('validation.serverError'))
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
      className="max-w-sm space-y-4"
    >
      <FormErrorBanner message={error} />
      <form.Field
        name="password"
        children={(field) => (
          <TextField
            field={field}
            label={t('account.delete.password')}
            id="deletePassword"
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        )}
      />
      <Button type="submit" variant="destructive">
        {t('account.delete.submit')}
      </Button>
      {confirming && (
        <ConfirmDialog
          title={t('account.delete.confirmTitle')}
          message={t('account.delete.confirmMessage')}
          confirmLabel={t('account.delete.submit')}
          onConfirm={() => void remove()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </form>
  )
}
