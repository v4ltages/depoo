import { useRouteContext } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '#/lib/auth-context'
import { serverErrorMessage } from '#/lib/zod-issues'
import { Button } from './ui/button'

const resend = createServerFn({ method: 'POST' }).handler(async () => {
  const { resendConfirmation } = await import('#/lib/account-email.server')
  await resendConfirmation()
  return { success: true }
})

/** Until the address is confirmed: why it matters, and a new link. */
export default function ConfirmEmailNotice() {
  const { t } = useTranslation()
  const { mailEnabled } = useRouteContext({ from: '__root__' })
  const user = useAuth()
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [error, setError] = useState('')
  if (!mailEnabled || !user || user.emailVerifiedAt) return null

  const send = async () => {
    setError('')
    setState('busy')
    try {
      await resend()
      setState('sent')
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('validation.serverError'))
      setState('idle')
    }
  }

  const { email } = user
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-lg border border-border bg-card px-4 py-3 text-sm">
      <p role="status" className="min-w-0 flex-1 basis-64 wrap-anywhere">
        {state === 'sent'
          ? t('account.confirmEmail.sent', { email })
          : t('account.confirmEmail.text', { email })}
        {error && (
          <span role="alert" className="mt-1 block text-destructive">
            {error}
          </span>
        )}
      </p>
      {state !== 'sent' && (
        <Button
          variant="outline"
          loading={state === 'busy'}
          onClick={() => void send()}
        >
          {t('account.confirmEmail.submit')}
        </Button>
      )}
    </div>
  )
}
