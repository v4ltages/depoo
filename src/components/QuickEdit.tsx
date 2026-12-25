import { useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useDistanceUnit } from '#/lib/auth-context'
import {
  distanceInputToKm,
  formatDistance,
  kmToDistanceInput,
  useLocale,
} from '#/lib/dates'
import { KM_KINDS, deadlineName } from '#/lib/deadlines'
import type { Deadline, StoredKind } from '#/lib/deadlines'
import { mileageJump } from '#/lib/mileage'
import { quickDeadlineSchema, quickOdometerSchema } from '#/lib/schemas/quick'
import { fieldErrorMessage, serverErrorMessage } from '#/lib/zod-issues'
import ConfirmDialog from './ConfirmDialog'
import { Field } from './form/fields'
import { Alert } from './ui/alert'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { Input } from './ui/input'

const updateOdometer = createServerFn({ method: 'POST' })
  .validator(quickOdometerSchema)
  .handler(async ({ data }) => {
    const { requireUserId } = await import('#/lib/documents')
    const { saveOdometer } = await import('#/lib/vehicle-quick')
    await saveOdometer(await requireUserId(), data)
  })

const updateDeadline = createServerFn({ method: 'POST' })
  .validator(quickDeadlineSchema)
  .handler(async ({ data }) => {
    const { requireUserId } = await import('#/lib/documents')
    const { saveDeadline } = await import('#/lib/vehicle-quick')
    await saveDeadline(await requireUserId(), data)
  })

/** Runs a save, then reloads the page data and closes the dialog. */
function useQuickSave(onClose: () => void) {
  const { t } = useTranslation()
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const run = async (save: () => Promise<unknown>) => {
    setSaving(true)
    setError('')
    try {
      await save()
      await router.invalidate()
      onClose()
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('vehicleForm.saveError'))
      setSaving(false)
    }
  }
  return { saving, error, run }
}

function QuickDialog({
  title,
  error,
  saving,
  onSubmit,
  onClose,
  extra,
  children,
}: {
  title: string
  error: string
  saving: boolean
  onSubmit: () => void
  onClose: () => void
  /** Left of the buttons. */
  extra?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  return (
    <Dialog label={title} onClose={onClose} className="max-w-sm p-5">
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!saving) onSubmit()
        }}
      >
        <h2 className="mb-4 text-lg">{title}</h2>
        <Alert className="mb-4">{error}</Alert>
        <div className="space-y-4">{children}</div>
        <div className="mt-5 flex justify-end gap-2">
          {extra && <div className="mr-auto">{extra}</div>}
          <Button variant="outline" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" loading={saving}>
            {t('common.save')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export function OdometerDialog({
  vehicleId,
  odometerKm,
  onClose,
}: {
  vehicleId: string
  odometerKm: number | null
  onClose: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const { saving, error, run } = useQuickSave(onClose)
  const [value, setValue] = useState(kmToDistanceInput(odometerKm, unit))
  const [fieldError, setFieldError] = useState<string>()
  const [confirming, setConfirming] = useState<'lower' | 'higher' | null>(null)

  const input = {
    vehicleId,
    odometerKm: distanceInputToKm(value, unit, odometerKm) ?? '',
  }
  const save = () => void run(() => updateOdometer({ data: input }))
  const submit = () => {
    const parsed = quickOdometerSchema.safeParse(input)
    if (!parsed.success) {
      setFieldError(fieldErrorMessage(parsed.error.issues, t))
      return
    }
    // Usually a typo, but can be a correction.
    const jump = mileageJump(odometerKm, parsed.data.odometerKm)
    if (jump) setConfirming(jump)
    else save()
  }

  return (
    <>
      <QuickDialog
        title={t('vehicleDetail.updateOdometer')}
        error={error}
        saving={saving}
        onSubmit={submit}
        onClose={onClose}
      >
        <Field
          id="quick-odometer"
          label={t('vehicle.fields.odometerKm', { unit })}
          error={fieldError}
        >
          <Input
            id="quick-odometer"
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={value}
            onChange={(event) => {
              setValue(event.target.value)
              setFieldError(undefined)
            }}
            onFocus={(event) => event.target.select()}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby={fieldError ? 'quick-odometer-error' : undefined}
          />
        </Field>
      </QuickDialog>
      {confirming && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t(
            confirming === 'lower'
              ? 'vehicleDetail.confirmLowerOdometer'
              : 'vehicleDetail.confirmHigherOdometer',
            {
              value: formatDistance(Number(input.odometerKm), locale, unit),
              distance: formatDistance(odometerKm, locale, unit),
            },
          )}
          confirmLabel={t('common.save')}
          destructive={false}
          onConfirm={() => {
            setConfirming(null)
            save()
          }}
          onCancel={() => setConfirming(null)}
        />
      )}
    </>
  )
}

export function DeadlineDialog({
  vehicleId,
  deadline,
  onClose,
}: {
  vehicleId: string
  deadline: Deadline
  onClose: () => void
}) {
  const { t } = useTranslation()
  const unit = useDistanceUnit()
  const { saving, error, run } = useQuickSave(onClose)
  const [date, setDate] = useState(deadline.date?.slice(0, 10) ?? '')
  const [km, setKm] = useState(kmToDistanceInput(deadline.km, unit))
  const [errors, setErrors] = useState<Record<string, string | undefined>>({})
  const [removing, setRemoving] = useState(false)
  const isSet = deadline.date !== null || deadline.km !== null
  const byKm = KM_KINDS.has(deadline.kind as StoredKind)

  const submit = () => {
    const input = {
      vehicleId,
      id: deadline.id,
      kind: deadline.kind,
      dueDate: date,
      dueKm: byKm ? (distanceInputToKm(km, unit, deadline.km) ?? '') : '',
    }
    const parsed = quickDeadlineSchema.safeParse(input)
    if (!parsed.success) {
      const [issue] = parsed.error.issues
      setErrors({ [String(issue.path[0])]: fieldErrorMessage([issue], t) })
      return
    }
    void run(() => updateDeadline({ data: input }))
  }

  return (
    <>
      <QuickDialog
        title={deadlineName(deadline, t)}
        error={error}
        saving={saving}
        onSubmit={submit}
        onClose={onClose}
        extra={
          isSet && (
            <Button
              variant="ghost"
              onClick={() => setRemoving(true)}
              className="text-destructive"
            >
              {t('common.remove')}
            </Button>
          )
        }
      >
        <Field
          id="quick-date"
          label={t('vehicleForm.dueDate')}
          error={errors.dueDate}
        >
          <Input
            id="quick-date"
            type="date"
            value={date}
            onChange={(event) => {
              setDate(event.target.value)
              setErrors({})
            }}
            aria-invalid={errors.dueDate ? true : undefined}
            aria-describedby={errors.dueDate ? 'quick-date-error' : undefined}
          />
        </Field>
        {byKm && (
          <Field
            id="quick-km"
            label={t('vehicleForm.dueKm', { unit })}
            error={errors.dueKm}
          >
            <Input
              id="quick-km"
              type="number"
              inputMode="numeric"
              min={0}
              value={km}
              onChange={(event) => {
                setKm(event.target.value)
                setErrors({})
              }}
              aria-invalid={errors.dueKm ? true : undefined}
              aria-describedby={errors.dueKm ? 'quick-km-error' : undefined}
            />
          </Field>
        )}
      </QuickDialog>
      {removing && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('vehicleDetail.confirmRemoveDeadline', {
            name: deadlineName(deadline, t),
          })}
          confirmLabel={t('common.remove')}
          onConfirm={() => {
            setRemoving(false)
            void run(() =>
              updateDeadline({
                data: {
                  vehicleId,
                  id: deadline.id,
                  kind: deadline.kind,
                  dueDate: '',
                  dueKm: '',
                  remove: true,
                },
              }),
            )
          }}
          onCancel={() => setRemoving(false)}
        />
      )}
    </>
  )
}
