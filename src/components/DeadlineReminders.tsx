import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NOTICE_DAYS } from '#/lib/deadlines'
import { updateSettings } from '#/lib/settings'
import { serverErrorMessage } from '#/lib/zod-issues'
import { FormErrorBanner } from './form/FormErrorBanner'
import { Segmented } from './ui/segmented'

const OFF = 'off'
const OPTIONS = [null, ...NOTICE_DAYS]

/** When to email about a deadline: never, or this many days ahead. */
export default function DeadlineReminders({
  current,
}: {
  current: number | null
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const [value, setValue] = useState(current)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const change = async (next: (typeof OPTIONS)[number]) => {
    if (next === value) return
    const before = value
    setValue(next)
    setError('')
    setSaved(false)
    try {
      await updateSettings({ data: { deadlineNoticeDays: next } })
      setSaved(true)
      await router.invalidate()
    } catch (err) {
      setValue(before)
      setError(serverErrorMessage(err, t) ?? t('validation.serverError'))
    }
  }

  return (
    <div className="max-w-md">
      <FormErrorBanner message={error} />
      <Segmented
        label={t('account.reminders.title')}
        value={String(value ?? OFF)}
        onValueChange={(picked) =>
          void change(
            OPTIONS.find((option) => String(option ?? OFF) === picked) ?? null,
          )
        }
        options={OPTIONS.map((days) => ({
          value: String(days ?? OFF),
          label:
            days === null
              ? t('account.reminders.off')
              : t('account.reminders.days', { days }),
        }))}
      />
      <p role="status" className="mt-2 text-sm">
        {saved && t('account.reminders.saved')}
      </p>
    </div>
  )
}
