import { revalidateLogic, useForm } from '@tanstack/react-form'
import { useRouteContext, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import ConfirmDialog from '#/components/ConfirmDialog'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import { TextField } from '#/components/form/fields'
import { Button } from '#/components/ui/button'
import { changeEmailSchema } from '#/lib/schemas/auth'
import type { ChangeEmailInput } from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'

const changeEmail = createServerFn({ method: 'POST' })
  .validator(changeEmailSchema)
  .handler(async ({ data }) => {
    const { changeEmail: change } = await import('#/lib/account.server')
    await change(data)
    return { success: true }
  })

/** Moves the account to another address, which is also the one to sign in with. */
export default function ChangeEmail({ current }: { current: string }) {
  const { t } = useTranslation()
  const router = useRouter()
  const { mailEnabled } = useRouteContext({ from: '__root__' })
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<ChangeEmailInput | null>(null)

  const form = useForm({
    defaultValues: { email: '', password: '' },
    validators: { onSubmit: changeEmailSchema, onDynamic: changeEmailSchema },
    validationLogic: revalidateLogic(),
    onSubmit: ({ value }) => {
      setError('')
      const next = changeEmailSchema.parse(value)
      const changed = next.email !== current
      setStatus(changed ? '' : t('vehicleForm.noChanges'))
      if (changed) setPending(next)
    },
  })

  const save = async (next: ChangeEmailInput) => {
    setPending(null)
    try {
      await changeEmail({ data: next })
      form.reset()
      await router.invalidate()
      const { email } = next
      setStatus(
        mailEnabled
          ? t('account.email.savedConfirm', { email })
          : t('account.email.saved', { email }),
      )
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
        name="email"
        children={(field) => (
          <TextField
            field={field}
            label={t('account.email.new')}
            id="newEmail"
            name="email"
            type="email"
            required
            autoComplete="email"
          />
        )}
      />
      <form.Field
        name="password"
        children={(field) => (
          <TextField
            field={field}
            label={t('account.password.current')}
            id="emailPassword"
            name="password"
            type="password"
            required
            autoComplete="current-password"
          />
        )}
      />
      <Button type="submit">{t('account.email.submit')}</Button>
      <p role="status" className="text-sm wrap-anywhere">
        {status}
      </p>
      {pending && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('account.email.confirm', { email: pending.email })}
          confirmLabel={t('account.email.submit')}
          destructive={false}
          onConfirm={() => void save(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </form>
  )
}
