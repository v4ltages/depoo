import { useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import ConfirmDialog from '#/components/ConfirmDialog'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { formatDate, toIsoDate, useLocale } from '#/lib/dates'
import type { SignedInDevice } from '#/lib/devices.server'
import { deviceIdSchema } from '#/lib/schemas/auth'
import { serverErrorMessage } from '#/lib/zod-issues'

const signOutDevice = createServerFn({ method: 'POST' })
  .validator(deviceIdSchema)
  .handler(async ({ data }) => {
    const { signOutDevice: signOut } = await import('#/lib/devices.server')
    await signOut(data)
    return { success: true }
  })

const signOutEverywhere = createServerFn({ method: 'POST' }).handler(
  async () => {
    const { signOutEverywhere: signOut } = await import('#/lib/devices.server')
    await signOut()
    return { success: true }
  },
)

/** Where the account is signed in, to sign out one device or all of them. */
export default function SignedInDevices({
  devices,
}: {
  devices: SignedInDevice[]
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const router = useRouter()
  const [pending, setPending] = useState<SignedInDevice | 'all' | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const nameOf = (device: SignedInDevice) =>
    device.name ?? t('account.devices.unknown')

  const signOut = async (target: SignedInDevice | 'all') => {
    setPending(null)
    setError('')
    setStatus('')
    try {
      if (target === 'all') {
        await signOutEverywhere()
        // A full reload, so nothing of the account stays in memory.
        window.location.href = '/login'
        return
      }
      await signOutDevice({ data: target.id })
      await router.invalidate()
      setStatus(t('account.devices.signedOut', { device: nameOf(target) }))
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('validation.serverError'))
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <FormErrorBanner message={error} />
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {devices.map((device) => (
          <li
            key={device.id}
            className="flex min-h-14 items-center gap-3 px-4 py-2 text-sm"
          >
            <div className="min-w-0 flex-1">
              <p className="font-medium wrap-anywhere">{nameOf(device)}</p>
              {!device.current && device.lastUsedAt && (
                <p
                  className="text-muted-foreground"
                  // The server can be in another time zone.
                  suppressHydrationWarning
                >
                  {t('account.devices.lastUsed', {
                    date: formatDate(
                      toIsoDate(new Date(device.lastUsedAt)),
                      locale,
                    ),
                  })}
                </p>
              )}
            </div>
            {device.current ? (
              <Badge variant="quiet">{t('account.devices.current')}</Badge>
            ) : (
              <Button
                variant="outline"
                aria-label={t('account.devices.signOutDevice', {
                  device: nameOf(device),
                })}
                onClick={() => setPending(device)}
              >
                {t('account.devices.signOut')}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button variant="outline" onClick={() => setPending('all')}>
        {t('account.devices.everywhere')}
      </Button>
      <p role="status" className="text-sm">
        {status}
      </p>
      {pending && (
        <ConfirmDialog
          title={
            pending === 'all'
              ? t('account.devices.confirmAll')
              : t('account.devices.confirmOne', { device: nameOf(pending) })
          }
          message={t(
            pending === 'all'
              ? 'account.devices.confirmAllText'
              : 'account.devices.confirmOneText',
          )}
          confirmLabel={t('account.devices.signOut')}
          onConfirm={() => void signOut(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  )
}
