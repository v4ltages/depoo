import {
  Banknote,
  Calendar,
  Info,
  Plus,
  Shield,
  StickyNote,
  Wrench,
  X,
} from '@keyline-icons/react'
import { revalidateLogic, useForm, useStore } from '@tanstack/react-form'
import { useBlocker } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import BayIcon from '#/components/BayIcon'
import type { BayState } from '#/components/BayIcon'
import PageMeta from './PageMeta'
import LicensePlate from '#/components/LicensePlate'
import { bayStateTone } from '#/components/VehicleTable'
import { SelectField, TextAreaField, TextField } from '#/components/form/fields'
import { FormErrorBanner } from '#/components/form/FormErrorBanner'
import ConfirmDialog from '#/components/ConfirmDialog'
import { Button, buttonVariants } from '#/components/ui/button'
import { FieldError, Input } from '#/components/ui/input'
import { SectionTitle } from '#/components/ui/section'
import { useDistanceUnit } from '#/lib/auth-context'
import { getCountryName, getCountryOptions } from '#/lib/countries'
import {
  distanceInputToKm,
  formatDate,
  formatDistance,
  formatMoney,
  kmToDistanceInput,
  useLocale,
} from '#/lib/dates'
import { mileageJump } from '#/lib/mileage'
import { moneyToInput, normalizeMoney } from '#/lib/money'
import type { DistanceUnit } from '#/lib/auth-context'
import {
  KM_KINDS,
  OPTIONAL_KINDS,
  STORED_KINDS,
  SUGGESTED_KINDS,
  VEHICLE_TYPES,
  computeNextService,
  deadlineInfo,
  deadlineName,
  deadlinesOf,
  relativeDeadline,
} from '#/lib/deadlines'
import type {
  DeadlineInfo,
  DeadlineSource,
  Deadline,
  LastService,
  Policy,
  StoredDeadline,
  StoredKind,
  VehicleType,
} from '#/lib/deadlines'
import { vehicleFormSchema } from '#/lib/schemas/vehicle'
import type { DeadlineRowInput, VehicleFormInput } from '#/lib/schemas/vehicle'
import { fieldErrorMessage, serverErrorMessage } from '#/lib/zod-issues'

/* Mapping between stored data and form values ----------------------- */

function emptyRow(kind: StoredKind): DeadlineRowInput {
  return { kind, label: '', dueDate: '', dueKm: '' }
}

export function emptyVehicleForm(
  country = '',
  type: VehicleType = 'car',
): VehicleFormInput {
  return {
    name: '',
    licensePlate: '',
    country,
    vehicleType: type,
    year: '',
    odometerKm: '',
    leasingAmount: '',
    leasingAmountPeriod: 'month',
    leasingEnd: '',
    residualValue: '',
    serviceIntervalKm: '',
    serviceIntervalMonths: '',
    kaskoAmount: '',
    kaskoPeriod: 'year',
    kaskoExpiry: '',
    trafficAmount: '',
    trafficPeriod: 'year',
    trafficExpiry: '',
    deadlines: SUGGESTED_KINDS[type].map(emptyRow),
    notes: '',
  }
}

interface StoredVehicle {
  name: string
  licensePlate: string
  country: string
  vehicleType: string
  year: number | null
  odometerKm: number | null
  leasingAmount: string | null
  leasingAmountPeriod: string
  leasingEnd: string | null
  residualValue: string | null
  serviceIntervalKm: number | null
  serviceIntervalMonths: number | null
  notes: string | null
  deadlines: StoredDeadline[]
  policies: Policy[]
}

const day = (value: string | null) => (value ? value.slice(0, 10) : '')

export function vehicleToForm(
  vehicle: StoredVehicle,
  unit: DistanceUnit,
  locale: string,
): VehicleFormInput {
  const kasko = vehicle.policies.find((policy) => policy.kind === 'kasko')
  const traffic = vehicle.policies.find((policy) => policy.kind === 'traffic')
  const order = (kind: string) => STORED_KINDS.indexOf(kind as StoredKind)
  return {
    name: vehicle.name,
    licensePlate: vehicle.licensePlate,
    country: vehicle.country,
    vehicleType: vehicle.vehicleType,
    year: vehicle.year?.toString() ?? '',
    odometerKm: kmToDistanceInput(vehicle.odometerKm, unit),
    leasingAmount: moneyToInput(vehicle.leasingAmount, locale),
    leasingAmountPeriod: vehicle.leasingAmountPeriod,
    leasingEnd: day(vehicle.leasingEnd),
    residualValue: moneyToInput(vehicle.residualValue, locale),
    serviceIntervalKm: kmToDistanceInput(vehicle.serviceIntervalKm, unit),
    serviceIntervalMonths: vehicle.serviceIntervalMonths?.toString() ?? '',
    kaskoAmount: moneyToInput(kasko?.amount, locale),
    kaskoPeriod: kasko?.period ?? 'year',
    kaskoExpiry: day(kasko?.expiresOn ?? null),
    trafficAmount: moneyToInput(traffic?.amount, locale),
    trafficPeriod: traffic?.period ?? 'year',
    trafficExpiry: day(traffic?.expiresOn ?? null),
    deadlines: [...vehicle.deadlines]
      .sort((a, b) => order(a.kind) - order(b.kind))
      .map((row) => ({
        kind: row.kind,
        label: row.label ?? '',
        dueDate: day(row.dueDate),
        dueKm: kmToDistanceInput(row.dueKm, unit),
      })),
    notes: vehicle.notes ?? '',
  }
}

/** Form values with distances converted from the user's unit to km. */
export function formToSubmit(
  value: VehicleFormInput,
  unit: DistanceUnit,
  /** The vehicle as stored, so untouched distances keep their exact km. */
  stored?: Pick<
    StoredVehicle,
    'odometerKm' | 'serviceIntervalKm' | 'deadlines'
  >,
): VehicleFormInput {
  const km = (input: string, original?: number | null) =>
    distanceInputToKm(input, unit, original) ?? ''
  const dueKm = (row: DeadlineRowInput) =>
    stored?.deadlines.find(
      (item) =>
        item.kind === row.kind &&
        item.dueKm !== null &&
        kmToDistanceInput(item.dueKm, unit) === row.dueKm.trim(),
    )?.dueKm
  return {
    ...value,
    odometerKm: km(value.odometerKm, stored?.odometerKm),
    serviceIntervalKm: km(value.serviceIntervalKm, stored?.serviceIntervalKm),
    deadlines: value.deadlines.map((row) => ({
      ...row,
      dueKm: km(row.dueKm, dueKm(row)),
    })),
  }
}

function toKm(input: string, unit: DistanceUnit): number | null {
  const km = distanceInputToKm(input, unit)
  return km === null || Number.isNaN(Number(km)) ? null : Number(km)
}

interface FormHistory {
  lastService: LastService | null
  kmPerDay: number | null
  odometerKm: number | null
}

/** Live deadline source from the form, for the header and previews. */
function formToSource(
  value: VehicleFormInput,
  unit: DistanceUnit,
  history: FormHistory | undefined,
): DeadlineSource {
  const policies: Policy[] = []
  for (const kind of ['kasko', 'traffic'] as const) {
    const expiresOn = value[`${kind}Expiry`]
    if (expiresOn)
      policies.push({ kind, amount: null, period: 'year', expiresOn })
  }
  return {
    odometerKm: toKm(value.odometerKm, unit),
    leasingEnd: value.leasingEnd || null,
    serviceIntervalKm: toKm(value.serviceIntervalKm, unit),
    serviceIntervalMonths: value.serviceIntervalMonths
      ? Number(value.serviceIntervalMonths)
      : null,
    deadlines: value.deadlines.map((row) => ({
      kind: row.kind as StoredKind,
      label: row.label,
      dueDate: row.dueDate || null,
      dueKm: toKm(row.dueKm, unit),
    })),
    policies,
    lastService: history?.lastService ?? null,
    kmPerDay: history?.kmPerDay ?? null,
  }
}

function toBayState(info: DeadlineInfo | null, empty: BayState): BayState {
  if (!info) return empty
  return info.status === 'overdue'
    ? 'overdue'
    : info.status === 'soon'
      ? 'soon'
      : 'ok'
}

/* Pieces ------------------------------------------------------------- */

type FieldName = keyof VehicleFormInput

/** Label of every field, for the change summary. */
const FIELD_LABELS: Record<FieldName, string> = {
  name: 'vehicle.fields.name',
  licensePlate: 'vehicle.fields.licensePlate',
  country: 'vehicle.fields.country',
  vehicleType: 'vehicleForm.fields.type',
  year: 'vehicle.fields.year',
  odometerKm: 'vehicleForm.fields.mileage',
  leasingAmount: 'vehicle.sections.leasing',
  leasingAmountPeriod: 'vehicle.sections.leasing',
  leasingEnd: 'vehicle.sections.leasing',
  residualValue: 'vehicle.sections.leasing',
  serviceIntervalKm: 'vehicleForm.service.title',
  serviceIntervalMonths: 'vehicleForm.service.title',
  kaskoAmount: 'deadlines.kinds.kasko',
  kaskoPeriod: 'deadlines.kinds.kasko',
  kaskoExpiry: 'deadlines.kinds.kasko',
  trafficAmount: 'deadlines.kinds.traffic',
  trafficPeriod: 'deadlines.kinds.traffic',
  trafficExpiry: 'deadlines.kinds.traffic',
  deadlines: 'vehicleDetail.deadlines',
  notes: 'vehicle.sections.notes',
}

/** Inputs inside the ledger look like text once filled. */
const quietInput = (empty: boolean) =>
  `px-2.5 tabular-nums ${
    empty
      ? 'bg-background text-muted-foreground'
      : 'border-transparent bg-transparent hover:border-input'
  }`

/** Fields behind "Add more details": useful, but not on day one. */
const EXTRA_FIELDS: FieldName[] = [
  'serviceIntervalKm',
  'serviceIntervalMonths',
  'kaskoAmount',
  'kaskoExpiry',
  'leasingAmount',
  'leasingEnd',
  'residualValue',
  'notes',
]

/** Compared as amounts: 450,00 and 450.00 are the same. */
const MONEY_FIELDS = [
  'leasingAmount',
  'residualValue',
  'kaskoAmount',
  'trafficAmount',
] as const
const isMoneyField = (key: FieldName): key is (typeof MONEY_FIELDS)[number] =>
  (MONEY_FIELDS as readonly string[]).includes(key)

/** Deadline rows that will be saved: empty suggestions are not a change. */
const filledDeadlines = (rows: DeadlineRowInput[]) =>
  JSON.stringify(rows.filter((row) => row.label || row.dueDate || row.dueKm))

const EMPTY = '–'

/** What will change, one "Mileage: 412,000 km → 41,200 km" line per value. */
function describeChanges(
  before: VehicleFormInput,
  after: VehicleFormInput,
  unit: DistanceUnit,
  locale: string,
  lang: string,
  t: (key: string, options?: Record<string, unknown>) => string,
): string[] {
  const lines: string[] = []
  const add = (label: string, from: string, to: string) => {
    if (from !== to) lines.push(`${label}: ${from || EMPTY} → ${to || EMPTY}`)
  }
  const both = (label: string, read: (form: VehicleFormInput) => string) =>
    add(label, read(before), read(after))
  const date = (value: string) => (value ? formatDate(value, locale) : '')
  const distance = (value: string) =>
    value ? `${Number(value).toLocaleString(locale)} ${unit}` : ''
  const money = (value: string, period?: string) => {
    if (!value) return ''
    const suffix =
      period === 'month'
        ? t('vehicleDetail.perMonth')
        : period === 'quarter'
          ? t('vehicleDetail.perQuarter')
          : period === 'year'
            ? t('vehicleDetail.perYear')
            : ''
    return `${formatMoney(normalizeMoney(value), locale)} ${suffix}`.trim()
  }

  both(t('vehicle.fields.name'), (form) => form.name)
  both(t('vehicle.fields.licensePlate'), (form) => form.licensePlate)
  both(t('vehicle.fields.country'), (form) =>
    getCountryName(form.country, lang),
  )
  both(t('vehicleForm.fields.type'), (form) =>
    t(`vehicleForm.types.${form.vehicleType}`),
  )
  both(t('vehicle.fields.year'), (form) => form.year)
  both(t('vehicleForm.fields.mileage'), (form) => distance(form.odometerKm))

  const dues = (form: VehicleFormInput) => {
    const map = new Map<string, string>()
    for (const row of form.deadlines) {
      const due = [date(row.dueDate), distance(row.dueKm)]
        .filter(Boolean)
        .join(` ${t('vehicleForm.service.or')} `)
      const name = deadlineName(
        { kind: row.kind as StoredKind, label: row.label },
        t,
      )
      if (due) map.set(name, [map.get(name), due].filter(Boolean).join(', '))
    }
    return map
  }
  const [oldDues, newDues] = [dues(before), dues(after)]
  for (const name of new Set([...oldDues.keys(), ...newDues.keys()]))
    add(name, oldDues.get(name) ?? '', newDues.get(name) ?? '')

  both(t('vehicleForm.service.title'), (form) =>
    [
      distance(form.serviceIntervalKm),
      form.serviceIntervalMonths &&
        t('vehicleForm.service.interval', {
          count: Number(form.serviceIntervalMonths),
        }),
    ]
      .filter(Boolean)
      .join(', '),
  )
  for (const kind of ['kasko', 'traffic'] as const) {
    const label = t(`deadlines.kinds.${kind}`)
    both(label, (form) => money(form[`${kind}Amount`], form[`${kind}Period`]))
    both(label, (form) => date(form[`${kind}Expiry`]))
  }
  both(t('vehicle.sections.leasing'), (form) =>
    money(form.leasingAmount, form.leasingAmountPeriod),
  )
  both(t('deadlines.kinds.leasingEnd'), (form) => date(form.leasingEnd))
  both(t('vehicleDetail.residualValue'), (form) => money(form.residualValue))
  if (before.notes !== after.notes) lines.push(t('vehicle.sections.notes'))
  return lines
}

/* Form --------------------------------------------------------------- */

interface VehicleFormProps {
  mode: 'new' | 'edit'
  defaultValues: VehicleFormInput
  /** Title while the name field is empty. */
  fallbackName: string
  /** Page description, for search results and shared links. */
  description: string
  /** Service and usage history (edit only), for the service estimate. */
  history?: FormHistory
  /** Link above the header, e.g. back to the vehicle. */
  back?: ReactNode
  /** Renders the cancel link with the given class. */
  renderCancel: (className: string) => ReactNode
  /** Saves; throw to show an error. */
  onSave: (value: VehicleFormInput) => Promise<void>
  /** Field id to scroll to and focus on load (e.g. "deadline-tachograph"). */
  focus?: string
}

/**
 * Create and edit vehicle form. Mirrors the vehicle page: the same header and
 * two columns, with deadlines as a live ledger (see docs/DESIGN.md, "Forms").
 */
export default function VehicleForm({
  mode,
  defaultValues,
  fallbackName,
  description,
  history,
  back,
  renderCancel,
  onSave,
  focus,
}: VehicleFormProps) {
  const { t, i18n } = useTranslation()
  const unit = useDistanceUnit()
  const locale = useLocale()
  const [serverError, setServerError] = useState('')
  const [confirmingSave, setConfirmingSave] = useState(false)
  const [saving, setSaving] = useState(false)
  // Open when there is something to see, or a link points into it.
  const [showExtra, setShowExtra] = useState(() =>
    EXTRA_FIELDS.some((key) => defaultValues[key] !== '' || key === focus),
  )
  const countryOptions = getCountryOptions(i18n.language)
  // Set once a save starts, so leaving after saving is not blocked.
  const savingRef = useRef(false)

  const save = async (value: VehicleFormInput) => {
    setServerError('')
    setSaving(true)
    savingRef.current = true
    try {
      await onSave(value)
    } catch (err) {
      savingRef.current = false
      setServerError(serverErrorMessage(err, t) ?? t('vehicleForm.saveError'))
      if (err instanceof Error && err.message === 'validation.duplicatePlate')
        document.getElementById('licensePlate')?.focus()
    } finally {
      setSaving(false)
    }
  }

  const form = useForm({
    defaultValues,
    validators: {
      onSubmit: vehicleFormSchema,
      onDynamic: vehicleFormSchema,
    },
    validationLogic: revalidateLogic(),
    // Save stays clickable: a click leads to the first field to fix.
    canSubmitWhenInvalid: true,
    onSubmitInvalid: ({ formApi }) => {
      const meta = formApi.state.fieldMeta
      if (EXTRA_FIELDS.some((key) => meta[key]?.errors.length))
        setShowExtra(true)
      setTimeout(() => {
        const el = document.querySelector<HTMLElement>(
          '#vehicle-form [aria-invalid="true"]',
        )
        el?.scrollIntoView({ block: 'center' })
        el?.focus({ preventScroll: true })
      }, 50)
    },
    // Runs once the form is valid. Edits are confirmed before they are saved.
    onSubmit: async ({ value }) => {
      if (mode === 'edit') setConfirmingSave(true)
      else await save(value)
    },
  })

  const values = useStore(form.store, (state) => state.values)
  const fieldMeta = useStore(form.store, (state) => state.fieldMeta)
  const changed = (Object.keys(FIELD_LABELS) as FieldName[]).filter((key) =>
    key === 'deadlines'
      ? filledDeadlines(values.deadlines) !==
        filledDeadlines(defaultValues.deadlines)
      : isMoneyField(key)
        ? normalizeMoney(values[key]) !== normalizeMoney(defaultValues[key])
        : values[key] !== defaultValues[key],
  )
  // One entry per label: the three kasko fields are one "Kasko" change.
  const changedLabels = [...new Set(changed.map((key) => FIELD_LABELS[key]))]
  const dirty = changed.length > 0
  const errorCount = Object.values(fieldMeta).filter(
    (meta) => (meta?.errors.length ?? 0) > 0,
  ).length

  const blocker = useBlocker({
    shouldBlockFn: () => dirty && !savingRef.current,
    enableBeforeUnload: () => dirty && !savingRef.current,
    withResolver: true,
  })

  const changeLines = confirmingSave
    ? describeChanges(defaultValues, values, unit, locale, i18n.language, t)
    : []
  const jump = mileageJump(
    toKm(defaultValues.odometerKm, unit),
    toKm(values.odometerKm, unit),
  )

  const source = formToSource(values, unit, history)
  const odometer = source.odometerKm
  const distance = (km: number) => formatDistance(km, locale, unit)
  const presentKinds = new Set(values.deadlines.map((row) => row.kind))
  const vehicleType = (
    (VEHICLE_TYPES as readonly string[]).includes(values.vehicleType)
      ? values.vehicleType
      : 'car'
  ) as VehicleType
  const suggestions = [
    ...SUGGESTED_KINDS[vehicleType],
    ...(OPTIONAL_KINDS[vehicleType] ?? []),
  ].filter((kind) => !presentKinds.has(kind))
  const addable = STORED_KINDS.filter(
    (kind) => kind === 'custom' || !presentKinds.has(kind),
  )

  const addDeadline = (kind: StoredKind) => {
    const index = form.state.values.deadlines.length
    form.pushFieldValue('deadlines', emptyRow(kind))
    // Focus the new row once it has rendered.
    setTimeout(() => {
      document
        .getElementById(
          kind === 'custom' ? `deadline-label-${index}` : `deadline-${kind}`,
        )
        ?.focus()
    }, 0)
  }

  // Deep link (e.g. "Set interval" on the vehicle page): add the row if missing.
  useEffect(() => {
    if (!focus) return
    const kind = focus.startsWith('deadline-') ? focus.slice(9) : null
    if (
      kind &&
      (STORED_KINDS as readonly string[]).includes(kind) &&
      !form.state.values.deadlines.some((row) => row.kind === kind)
    ) {
      form.pushFieldValue('deadlines', emptyRow(kind as StoredKind))
    }
    const timer = setTimeout(() => {
      const el = document.getElementById(focus)
      el?.scrollIntoView({ block: 'center' })
      el?.focus({ preventScroll: true })
    }, 50)
    return () => clearTimeout(timer)
  }, [focus, form])

  // New vehicle: picking a type adds that type's suggested deadlines.
  const changeType = (next: string) => {
    if (mode !== 'new' || !(VEHICLE_TYPES as readonly string[]).includes(next))
      return
    const current = form.state.values.deadlines
    for (const kind of SUGGESTED_KINDS[next as VehicleType]) {
      if (!current.some((row) => row.kind === kind))
        form.pushFieldValue('deadlines', emptyRow(kind))
    }
  }

  const periodOptions = (
    <>
      <option value="year">{t('vehicle.insurance.periodYear')}</option>
      <option value="quarter">{t('vehicle.insurance.periodQuarter')}</option>
      <option value="month">{t('vehicle.insurance.periodMonth')}</option>
    </>
  )

  const fixedService = presentKinds.has('service')
  const nextService = fixedService ? null : computeNextService(source)
  const nextServiceInfo = nextService
    ? deadlineInfo(nextService, odometer)
    : null
  const deadlineList = deadlinesOf(source)
  const headerState = toBayState(
    deadlineList[0] ? deadlineInfo(deadlineList[0], odometer) : null,
    'open',
  )

  const rowError = (index: number) =>
    fieldErrorMessage(
      [
        ...(fieldMeta[`deadlines[${index}].label`]?.errors ?? []),
        ...(fieldMeta[`deadlines[${index}].kind`]?.errors ?? []),
        ...(fieldMeta[`deadlines[${index}].dueDate`]?.errors ?? []),
        ...(fieldMeta[`deadlines[${index}].dueKm`]?.errors ?? []),
      ],
      t,
    )

  const policyFields = (kind: Policy['kind']) => (
    <fieldset className="min-w-0" aria-describedby={`${kind}-about`}>
      <SectionTitle as="legend" icon={<Shield aria-hidden="true" />}>
        {t(`deadlines.kinds.${kind}`)}
      </SectionTitle>
      <p
        id={`${kind}-about`}
        className="-mt-1 mb-3 text-sm text-muted-foreground"
      >
        {t(`vehicleForm.hints.${kind}`)}
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-end gap-3 sm:grid-cols-[minmax(0,1fr)_7.5rem_minmax(0,1fr)]">
        <form.Field
          name={`${kind}Amount`}
          children={(field) => (
            <TextField
              field={field}
              label={t('vehicleForm.insurance.amount')}
              id={`${kind}Amount`}
              name={`${kind}Amount`}
              type="text"
              inputMode="decimal"
              placeholder={t('placeholders.money')}
            />
          )}
        />
        <form.Field
          name={`${kind}Period`}
          children={(field) => (
            <SelectField
              field={field}
              label={t('vehicle.insurance.paymentPeriod')}
              id={`${kind}Period`}
              name={`${kind}Period`}
            >
              {periodOptions}
            </SelectField>
          )}
        />
        <form.Field
          name={`${kind}Expiry`}
          children={(field) => (
            <TextField
              field={field}
              label={t('vehicleForm.insurance.expiry')}
              className="col-span-2 sm:col-span-1"
              id={`${kind}Expiry`}
              name={`${kind}Expiry`}
              type="date"
            />
          )}
        />
      </div>
    </fieldset>
  )

  const actions = (
    <form.Subscribe
      selector={(state) => ({
        isSubmitting: state.isSubmitting || saving,
      })}
    >
      {({ isSubmitting }) => (
        <>
          {renderCancel(buttonVariants({ variant: 'outline', size: 'lg' }))}
          <Button
            type="submit"
            form="vehicle-form"
            size="lg"
            loading={isSubmitting}
            disabled={mode === 'edit' && !dirty}
            className="flex-1 sm:flex-none"
          >
            {isSubmitting
              ? t('vehicleForm.saving')
              : mode === 'new'
                ? t('vehicleForm.saveVehicle')
                : t('vehicleForm.saveChanges')}
          </Button>
        </>
      )}
    </form.Subscribe>
  )

  return (
    <main className="page-wrap px-4 pt-8 pb-12">
      <PageMeta
        title={
          mode === 'new'
            ? t('vehicleForm.newVehicle')
            : `${t('vehicleForm.editing')}: ${fallbackName}`
        }
        description={description}
      />
      {back && <div className="mb-6">{back}</div>}

      <header className="mb-10 flex min-w-0 items-center gap-4 sm:gap-5">
        <BayIcon
          state={headerState}
          className={`size-14 sm:size-16 ${headerState === 'open' ? 'text-faint' : 'text-foreground'}`}
          title={t(`dashboard.board.${headerState}`)}
        />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted-foreground">
            {mode === 'new'
              ? t('vehicleForm.newVehicle')
              : t('vehicleForm.editing')}
          </p>
          <h1
            className={`truncate text-3xl sm:text-4xl ${values.name.trim() ? '' : 'text-muted-foreground'}`}
          >
            {values.name.trim() || fallbackName}
          </h1>
          <div className="mt-2 flex min-h-8 flex-wrap items-center gap-3">
            {values.licensePlate.trim() && (
              <LicensePlate
                value={values.licensePlate.trim()}
                country={values.country}
                size="lg"
              />
            )}
            {/* Only dates are known here, so no "Ready": there may be issues. */}
            {(headerState === 'overdue' || headerState === 'soon') && (
              <span
                className={`text-sm font-semibold ${bayStateTone[headerState]}`}
              >
                {t(`dashboard.board.${headerState}`)}
              </span>
            )}
          </div>
        </div>
      </header>

      <FormErrorBanner message={serverError} />

      <form
        id="vehicle-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <div className="grid gap-x-10 gap-y-10 lg:grid-cols-2">
          <div className="min-w-0 space-y-10">
            {/* Basic info */}
            <fieldset className="min-w-0">
              <SectionTitle as="legend" icon={<Info aria-hidden="true" />}>
                {t('vehicle.sections.basicInfo')}
              </SectionTitle>
              <div className="grid gap-4 sm:grid-cols-2">
                <form.Field
                  name="name"
                  children={(field) => (
                    <TextField
                      field={field}
                      label={t('vehicle.fields.nameRequired')}
                      className="sm:col-span-2"
                      id="name"
                      name="name"
                      required
                      autoFocus={mode === 'new'}
                      placeholder={t('vehicleForm.placeholders.name')}
                    />
                  )}
                />
                <form.Field
                  name="licensePlate"
                  children={(field) => (
                    <TextField
                      field={field}
                      label={t('vehicle.fields.licensePlateRequired')}
                      id="licensePlate"
                      name="licensePlate"
                      required
                      autoCapitalize="characters"
                      placeholder={t('vehicleForm.placeholders.plate')}
                    />
                  )}
                />
                <form.Field
                  name="vehicleType"
                  listeners={{ onChange: ({ value }) => changeType(value) }}
                  children={(field) => (
                    <SelectField
                      field={field}
                      label={t('vehicleForm.fields.type')}
                      id="vehicleType"
                      name="vehicleType"
                    >
                      {VEHICLE_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {t(`vehicleForm.types.${type}`)}
                        </option>
                      ))}
                    </SelectField>
                  )}
                />
                <form.Field
                  name="country"
                  children={(field) => (
                    <SelectField
                      field={field}
                      label={t('vehicle.fields.countryRequired')}
                      id="country"
                      name="country"
                      required
                    >
                      {defaultValues.country === '' && (
                        <option value="" disabled>
                          {t('vehicleForm.countries.select')}
                        </option>
                      )}
                      <optgroup label={t('vehicleForm.countries.eu')}>
                        {countryOptions.eu.map(({ code, name }) => (
                          <option
                            key={code}
                            value={code}
                            suppressHydrationWarning
                          >
                            {name} ({code})
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label={t('vehicleForm.countries.other')}>
                        {countryOptions.other.map(({ code, name }) => (
                          <option
                            key={code}
                            value={code}
                            suppressHydrationWarning
                          >
                            {name} ({code})
                          </option>
                        ))}
                      </optgroup>
                    </SelectField>
                  )}
                />
                <form.Field
                  name="year"
                  children={(field) => (
                    <TextField
                      field={field}
                      label={t('vehicle.fields.year')}
                      id="year"
                      name="year"
                      type="number"
                      inputMode="numeric"
                      min={1900}
                      max={2099}
                      placeholder={t('vehicleForm.placeholders.year')}
                    />
                  )}
                />
                <form.Field
                  name="odometerKm"
                  children={(field) => (
                    <TextField
                      field={field}
                      label={t('vehicle.fields.odometerKm', { unit })}
                      hint={t('vehicleForm.hints.mileage')}
                      id="odometerKm"
                      name="odometerKm"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      placeholder={t('placeholders.odometer')}
                    />
                  )}
                />
              </div>
            </fieldset>
          </div>
          <div className="min-w-0 space-y-10">
            {/* Deadlines */}
            <fieldset className="min-w-0">
              <SectionTitle as="legend" icon={<Calendar aria-hidden="true" />}>
                {t('vehicleDetail.deadlines')}
              </SectionTitle>
              <form.Field name="deadlines" mode="array">
                {(arrayField) => (
                  <div className="divide-y divide-border rounded-lg border border-border bg-card">
                    {arrayField.state.value.length === 0 && (
                      <p className="px-4 py-3 text-sm text-muted-foreground">
                        {t('vehicleForm.noDeadlines')}
                      </p>
                    )}
                    {arrayField.state.value.map((row, index) => {
                      const kind = row.kind as StoredKind
                      const empty = row.dueDate === '' && row.dueKm === ''
                      const due: Pick<Deadline, 'date' | 'km'> = {
                        date: row.dueDate || null,
                        km: toKm(row.dueKm, unit),
                      }
                      const info = empty ? null : deadlineInfo(due, odometer)
                      const state = toBayState(info, 'open')
                      const dateId =
                        kind === 'custom'
                          ? `deadline-date-${index}`
                          : `deadline-${kind}`
                      const error = rowError(index)
                      return (
                        <div
                          key={`${kind}-${index}`}
                          className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 px-4 py-2.5"
                        >
                          <BayIcon
                            state={state}
                            className={`size-5 ${info ? 'text-foreground' : 'text-faint'}`}
                          />
                          {kind === 'custom' ? (
                            <form.Field name={`deadlines[${index}].label`}>
                              {(field) => (
                                <Input
                                  id={`deadline-label-${index}`}
                                  aria-label={t('vehicleForm.customName')}
                                  placeholder={t('vehicleForm.customName')}
                                  value={field.state.value}
                                  onChange={(event) =>
                                    field.handleChange(event.target.value)
                                  }
                                  onBlur={field.handleBlur}
                                  aria-invalid={
                                    field.state.meta.errors.length > 0 ||
                                    undefined
                                  }
                                />
                              )}
                            </form.Field>
                          ) : (
                            <label
                              htmlFor={dateId}
                              className={`text-sm font-medium ${info ? 'text-foreground' : 'text-muted-foreground'}`}
                            >
                              {deadlineName({ kind }, t)}
                            </label>
                          )}
                          <span
                            className={`text-right text-sm font-semibold whitespace-nowrap tabular-nums ${bayStateTone[state]}`}
                          >
                            {info
                              ? relativeDeadline(info, t, distance, true)
                              : ''}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => arrayField.removeValue(index)}
                            aria-label={t('vehicleForm.removeDeadline', {
                              label:
                                deadlineName({ kind, label: row.label }, t) ||
                                t('vehicleForm.customName'),
                            })}
                            className="-mr-2"
                          >
                            <X aria-hidden="true" />
                          </Button>

                          <div
                            className={`col-span-4 grid items-center gap-2 sm:col-start-2 sm:col-end-4 ${
                              KM_KINDS.has(kind)
                                ? 'grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]'
                                : 'sm:grid-cols-[minmax(0,13rem)]'
                            }`}
                          >
                            <form.Field name={`deadlines[${index}].dueDate`}>
                              {(field) => (
                                <Input
                                  id={dateId}
                                  type="date"
                                  aria-label={t('vehicleForm.dueDate')}
                                  value={field.state.value}
                                  onChange={(event) =>
                                    field.handleChange(event.target.value)
                                  }
                                  onBlur={field.handleBlur}
                                  aria-invalid={
                                    field.state.meta.errors.length > 0 ||
                                    undefined
                                  }
                                  className={quietInput(
                                    field.state.value === '',
                                  )}
                                />
                              )}
                            </form.Field>
                            {KM_KINDS.has(kind) && (
                              <>
                                <span className="text-xs text-muted-foreground">
                                  {t('vehicleForm.orAt')}
                                </span>
                                <form.Field name={`deadlines[${index}].dueKm`}>
                                  {(field) => (
                                    <div className="relative">
                                      <Input
                                        id={`deadline-km-${index}`}
                                        type="number"
                                        inputMode="numeric"
                                        min={0}
                                        aria-label={t('vehicleForm.dueKm', {
                                          unit,
                                        })}
                                        placeholder={t('placeholders.odometer')}
                                        value={field.state.value}
                                        onChange={(event) =>
                                          field.handleChange(event.target.value)
                                        }
                                        onBlur={field.handleBlur}
                                        aria-invalid={
                                          field.state.meta.errors.length > 0 ||
                                          undefined
                                        }
                                        className={`${quietInput(field.state.value === '')} pr-10`}
                                      />
                                      <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground">
                                        {unit}
                                      </span>
                                    </div>
                                  )}
                                </form.Field>
                              </>
                            )}
                          </div>

                          <div className="col-span-4 empty:hidden sm:col-start-2">
                            <FieldError message={error} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </form.Field>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                {suggestions.map((kind) => (
                  <Button
                    key={kind}
                    variant="outline"
                    onClick={() => addDeadline(kind)}
                    className="rounded-full border-dashed"
                  >
                    <Plus aria-hidden="true" />
                    {deadlineName({ kind }, t)}
                  </Button>
                ))}
                <label className="relative inline-flex">
                  <span className="sr-only">
                    {t('vehicleForm.addDeadline')}
                  </span>
                  <select
                    value=""
                    onChange={(event) => {
                      if (event.target.value)
                        addDeadline(event.target.value as StoredKind)
                    }}
                    className={buttonVariants({
                      variant: 'outline',
                      className: 'appearance-none rounded-full pl-9',
                    })}
                  >
                    <option value="">{t('vehicleForm.addDeadline')}</option>
                    {addable.map((kind) => (
                      <option key={kind} value={kind}>
                        {kind === 'custom'
                          ? t('vehicleForm.customOption')
                          : deadlineName({ kind }, t)}
                      </option>
                    ))}
                  </select>
                  <Plus
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
                  />
                </label>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {t('vehicleForm.deadlinesHint')}
              </p>
            </fieldset>
            {policyFields('traffic')}
          </div>
        </div>

        {showExtra ? (
          <div className="mt-10 grid gap-x-10 gap-y-10 border-t border-border pt-10 lg:grid-cols-2">
            <div className="min-w-0 space-y-10">
              {/* Service plan */}
              <fieldset className="min-w-0">
                <SectionTitle as="legend" icon={<Wrench aria-hidden="true" />}>
                  {t('vehicleForm.service.title')}
                </SectionTitle>
                <div className="grid gap-4 sm:grid-cols-2">
                  <form.Field
                    name="serviceIntervalKm"
                    children={(field) => (
                      <TextField
                        field={field}
                        label={t('vehicleForm.service.everyKm', { unit })}
                        id="serviceIntervalKm"
                        name="serviceIntervalKm"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        placeholder={t('vehicleForm.service.kmPlaceholder')}
                      />
                    )}
                  />
                  <form.Field
                    name="serviceIntervalMonths"
                    children={(field) => (
                      <TextField
                        field={field}
                        label={t('vehicleForm.service.everyMonths')}
                        id="serviceIntervalMonths"
                        name="serviceIntervalMonths"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        placeholder="12"
                      />
                    )}
                  />
                </div>
                <ServiceSummary
                  history={history}
                  hasPlan={
                    !!values.serviceIntervalKm || !!values.serviceIntervalMonths
                  }
                  fixed={fixedService}
                  next={nextService}
                  info={nextServiceInfo}
                  distance={distance}
                />
              </fieldset>
              <fieldset className="min-w-0">
                <SectionTitle
                  as="legend"
                  icon={<StickyNote aria-hidden="true" />}
                >
                  {t('vehicle.sections.notes')}
                </SectionTitle>
                <form.Field
                  name="notes"
                  children={(field) => (
                    <TextAreaField
                      field={field}
                      label={t('vehicle.sections.notes')}
                      className="[&>label]:sr-only"
                      id="notes"
                      name="notes"
                      rows={4}
                      placeholder={t('vehicle.notes_placeholder')}
                    />
                  )}
                />
              </fieldset>
            </div>
            <div className="min-w-0 space-y-10">
              {policyFields('kasko')}
              {/* Leasing */}
              <fieldset className="min-w-0">
                <SectionTitle
                  as="legend"
                  icon={<Banknote aria-hidden="true" />}
                >
                  {t('vehicle.sections.leasing')}
                </SectionTitle>
                <div className="space-y-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-end gap-3">
                    <form.Field
                      name="leasingAmount"
                      children={(field) => (
                        <TextField
                          field={field}
                          label={t('vehicle.leasing.amount')}
                          id="leasingAmount"
                          name="leasingAmount"
                          type="text"
                          inputMode="decimal"
                          placeholder={t('placeholders.money')}
                        />
                      )}
                    />
                    <form.Field
                      name="leasingAmountPeriod"
                      children={(field) => (
                        <SelectField
                          field={field}
                          label={t('vehicle.insurance.paymentPeriod')}
                          id="leasingAmountPeriod"
                          name="leasingAmountPeriod"
                        >
                          {periodOptions}
                        </SelectField>
                      )}
                    />
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <form.Field
                      name="leasingEnd"
                      children={(field) => (
                        <TextField
                          field={field}
                          label={t('vehicle.leasing.endDate')}
                          id="leasingEnd"
                          name="leasingEnd"
                          type="date"
                        />
                      )}
                    />
                    <form.Field
                      name="residualValue"
                      children={(field) => (
                        <TextField
                          field={field}
                          label={t('vehicle.leasing.residualValue')}
                          hint={t('vehicleForm.hints.residualValue')}
                          id="residualValue"
                          name="residualValue"
                          type="text"
                          inputMode="decimal"
                          placeholder={t('placeholders.money')}
                        />
                      )}
                    />
                  </div>
                </div>
              </fieldset>
            </div>
          </div>
        ) : (
          <div className="mt-10 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border pt-6">
            <Button variant="outline" onClick={() => setShowExtra(true)}>
              <Plus aria-hidden="true" />
              {t('vehicleForm.moreDetails')}
            </Button>
            <span className="text-sm text-muted-foreground">
              {t('vehicleForm.moreHint')}
            </span>
          </div>
        )}

        {/* Save bar: counts changes; the save dialog lists them. */}
        <div className="sticky bottom-0 z-20 mt-10 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border bg-background py-4">
          <div
            className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
            aria-live="polite"
          >
            {errorCount > 0 ? (
              <span className="text-sm font-semibold text-destructive">
                {t('vehicleForm.errors', { count: errorCount })}
              </span>
            ) : mode === 'edit' && dirty ? (
              <span className="text-sm font-semibold text-foreground">
                {t('vehicleForm.changes', { count: changedLabels.length })}
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">
                {mode === 'edit'
                  ? t('vehicleForm.noChanges')
                  : t('vehicleForm.requiredHint')}
              </span>
            )}
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            {actions}
          </div>
        </div>
      </form>

      {confirmingSave && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={`${jump ? `${t(`vehicleForm.mileage.${jump}`)}\n\n` : ''}${t(
            'vehicleForm.confirmSave',
            {
              fields: (changeLines.length > 0
                ? changeLines
                : changedLabels.map((label) => t(label))
              ).join('\n'),
            },
          )}`}
          confirmLabel={t('vehicleForm.saveChanges')}
          destructive={false}
          onConfirm={() => {
            setConfirmingSave(false)
            void save(form.state.values)
          }}
          onCancel={() => setConfirmingSave(false)}
        />
      )}

      {blocker.status === 'blocked' && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('vehicleForm.leave')}
          confirmLabel={t('vehicleForm.leaveAction')}
          onConfirm={blocker.proceed}
          onCancel={blocker.reset}
        />
      )}
    </main>
  )
}

/** What the service plan works out: last service, next due, estimate. */
function ServiceSummary({
  history,
  hasPlan,
  fixed,
  next,
  info,
  distance,
}: {
  history?: FormHistory
  hasPlan: boolean
  fixed: boolean
  next: Deadline | null
  info: DeadlineInfo | null
  distance: (km: number) => string
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const last = history?.lastService ?? null

  const row = (label: string, value: ReactNode) => (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums sm:text-right">{value}</dd>
    </div>
  )

  return (
    <div className="mt-4 space-y-2 rounded-lg border border-border bg-card px-4 py-3 text-sm">
      <dl className="space-y-2">
        {row(
          t('vehicleForm.service.last'),
          last
            ? [
                last.date ? formatDate(last.date, locale) : null,
                last.km !== null ? distance(last.km) : null,
              ]
                .filter(Boolean)
                .join(' · ')
            : t('vehicleForm.service.noneLogged'),
        )}
        {!fixed &&
          hasPlan &&
          next &&
          row(
            t('vehicleForm.service.next'),
            <>
              {[
                next.km !== null
                  ? t('vehicleForm.service.atKm', {
                      distance: distance(next.km),
                    })
                  : null,
                next.date
                  ? t('vehicleForm.service.byDate', {
                      date: formatDate(next.date, locale),
                    })
                  : null,
              ]
                .filter(Boolean)
                .join(` ${t('vehicleForm.service.or')} `)}
              {info && (
                <span
                  className={`ml-2 font-semibold whitespace-nowrap ${info.status === 'ok' ? 'text-muted-foreground' : 'text-destructive'}`}
                >
                  {relativeDeadline(info, t, distance, true)}
                </span>
              )}
            </>,
          )}
        {!fixed &&
          hasPlan &&
          next?.estimatedDate &&
          history?.kmPerDay &&
          row(
            t('vehicleForm.service.estimate'),
            <>
              ≈ {formatDate(next.estimatedDate, locale)}
              <span className="ml-2 font-normal text-muted-foreground">
                {t('vehicleForm.service.usage', {
                  distance: distance(Math.round(history.kmPerDay)),
                })}
              </span>
            </>,
          )}
      </dl>
      {fixed && (
        <p className="text-muted-foreground">
          {t('vehicleForm.service.fixed')}
        </p>
      )}
      {!fixed && hasPlan && !next && (
        <p className="text-muted-foreground">
          {t('vehicleForm.service.needsLast')}
        </p>
      )}
      {!fixed && !hasPlan && (
        <p className="text-muted-foreground">{t('vehicleForm.service.hint')}</p>
      )}
    </div>
  )
}
