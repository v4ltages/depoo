import { revalidateLogic, useForm } from '@tanstack/react-form'
import { useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import ConfirmDialog from '#/components/ConfirmDialog'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import { TextField } from '#/components/form/fields'
import { Button } from '#/components/ui/button'
import type { AuthUser } from '#/lib/auth-context'
import { accountDetailsSchema } from '#/lib/schemas/auth'
import type { AccountDetails as Details } from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'

const saveDetails = createServerFn({ method: 'POST' })
  .validator(accountDetailsSchema)
  .handler(async ({ data }) => {
    const { updateDetails } = await import('#/lib/account.server')
    await updateDetails(data)
    return { success: true }
  })

/** The name of the person or company, and a company's VAT number. */
export default function AccountDetails({ user }: { user: AuthUser }) {
  const { t } = useTranslation()
  const router = useRouter()
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState<{
    details: Details
    changes: string
  } | null>(null)

  const current: Details = {
    accountType: user.accountType,
    companyName: user.companyName ?? '',
    vatNumber: user.vatNumber ?? '',
    firstName: user.firstName ?? '',
    lastName: user.lastName ?? '',
  }
  const fields =
    user.accountType === 'company'
      ? ([
          ['companyName', t('auth.register.companyName'), 'organization'],
          ['vatNumber', t('account.company.vatNumber'), 'off'],
        ] as const)
      : ([
          ['firstName', t('auth.register.firstName'), 'given-name'],
          ['lastName', t('auth.register.lastName'), 'family-name'],
        ] as const)

  const form = useForm({
    defaultValues: current,
    validators: {
      onSubmit: accountDetailsSchema,
      onDynamic: accountDetailsSchema,
    },
    validationLogic: revalidateLogic(),
    onSubmit: ({ value }) => {
      setError('')
      const details = accountDetailsSchema.parse(value)
      const changes = fields
        .filter(([key]) => details[key] !== current[key])
        .map(
          ([key, label]) =>
            `${label}: ${current[key] || '–'} → ${details[key] || '–'}`,
        )
        .join('\n')
      setStatus(changes ? '' : t('vehicleForm.noChanges'))
      if (changes) setPending({ details, changes })
    },
  })

  const save = async (details: Details) => {
    setPending(null)
    try {
      await saveDetails({ data: details })
      form.reset(details)
      await router.invalidate()
      setStatus(t('account.details.saved'))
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
      {fields.map(([key, label, autoComplete]) => (
        <form.Field
          key={key}
          name={key}
          children={(field) => (
            <TextField
              field={field}
              label={label}
              id={key}
              name={key}
              type="text"
              autoComplete={autoComplete}
              {...(key === 'vatNumber'
                ? {
                    hint: t('account.company.vatHint'),
                    autoCapitalize: 'characters',
                    spellCheck: false,
                  }
                : { required: true })}
            />
          )}
        />
      ))}
      <Button type="submit">{t('common.save')}</Button>
      <p role="status" className="text-sm">
        {status}
      </p>
      {pending && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('vehicleForm.confirmSave', { fields: pending.changes })}
          confirmLabel={t('common.save')}
          destructive={false}
          onConfirm={() => void save(pending.details)}
          onCancel={() => setPending(null)}
        />
      )}
    </form>
  )
}
