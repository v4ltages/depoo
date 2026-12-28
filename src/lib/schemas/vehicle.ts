import { COUNTRY_CODES } from '#/lib/countries'
import { z } from 'zod'

import { normalizeMoney } from '#/lib/money'
import { PAYMENT_PERIODS, STORED_KINDS, VEHICLE_TYPES } from '#/lib/deadlines'
import type {
  PaymentPeriod,
  Policy,
  StoredDeadline,
  StoredKind,
  VehicleType,
} from '#/lib/deadlines'

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MONEY_PATTERN = /^\d{1,8}(\.\d{1,2})?$/

export type { PaymentPeriod }

const requiredText = z.string().trim().min(1, { error: 'validation.required' })

export const optionalDate = z
  .string()
  .trim()
  .refine((value) => value === '' || isCalendarDate(value), {
    error: 'validation.invalidDate',
  })
  // Catches a two-digit year, which date fields read as 0027 or 1927.
  .refine((value) => value === '' || (value >= '1950' && value < '2100'), {
    error: 'validation.implausibleYear',
  })

export const optionalMoney = z
  .string()
  .overwrite(normalizeMoney)
  .refine((value) => value === '' || MONEY_PATTERN.test(value), {
    error: 'validation.invalidMoney',
  })

const optionalYear = z
  .string()
  .trim()
  .refine(
    (value) =>
      value === '' ||
      (/^\d{4}$/.test(value) && Number(value) >= 1900 && Number(value) <= 2099),
    { error: 'validation.invalidYear' },
  )

export const optionalOdometer = z
  .string()
  .trim()
  .refine((value) => value === '' || /^\d{1,9}$/.test(value), {
    error: 'validation.invalidOdometer',
  })

/** A mileage something is due at: 0 would always be overdue. */
export const optionalDueKm = optionalOdometer.refine(
  (value) => value === '' || Number(value) > 0,
  { error: 'validation.invalidNumber' },
)

const paymentPeriod = z
  .string()
  .trim()
  .refine((value) => (PAYMENT_PERIODS as readonly string[]).includes(value), {
    error: 'validation.invalidPeriod',
  })

const country = z
  .string()
  .trim()
  .refine(
    (value) => value !== '' && COUNTRY_CODES.includes(value.toUpperCase()),
    { error: 'validation.invalidCountry' },
  )

const optionalPositiveInt = z
  .string()
  .trim()
  .refine((value) => value === '' || /^[1-9]\d{0,8}$/.test(value), {
    error: 'validation.invalidNumber',
  })

const vehicleType = z
  .string()
  .refine((value) => (VEHICLE_TYPES as readonly string[]).includes(value), {
    error: 'validation.required',
  })

/** One row of the deadline list in the form. Empty rows are dropped. */
const deadlineRow = z.object({
  kind: z
    .string()
    .refine((value) => (STORED_KINDS as readonly string[]).includes(value), {
      error: 'validation.required',
    }),
  label: z.string().trim(),
  dueDate: optionalDate,
  dueKm: optionalDueKm,
})

const vehicleShape = {
  name: requiredText,
  licensePlate: requiredText,
  country,
  vehicleType,
  year: optionalYear,
  odometerKm: optionalOdometer,
  leasingAmount: optionalMoney,
  leasingAmountPeriod: paymentPeriod,
  leasingEnd: optionalDate,
  residualValue: optionalMoney,
  serviceIntervalKm: optionalPositiveInt,
  serviceIntervalMonths: optionalPositiveInt,
  kaskoAmount: optionalMoney,
  kaskoPeriod: paymentPeriod,
  kaskoExpiry: optionalDate,
  trafficAmount: optionalMoney,
  trafficPeriod: paymentPeriod,
  trafficExpiry: optionalDate,
  deadlines: z.array(deadlineRow),
  notes: z.string().trim(),
}

export interface VehiclePayload {
  vehicle: {
    name: string
    licensePlate: string
    country: string
    vehicleType: VehicleType
    year: number | null
    odometerKm: number | null
    leasingAmount: string | null
    leasingAmountPeriod: PaymentPeriod
    leasingEnd: string | null
    residualValue: string | null
    serviceIntervalKm: number | null
    serviceIntervalMonths: number | null
    notes: string | null
  }
  policies: Policy[]
  deadlines: StoredDeadline[]
}

export const vehicleIdSchema = z.uuid({ error: 'validation.invalidId' })

function isCalendarDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false
  return z.iso.date().safeParse(value).success
}

function collapseSpaces(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toUpperCase()
}

function hasValue(row: { dueDate: string; dueKm: string }): boolean {
  return row.dueDate !== '' || row.dueKm !== ''
}

function withVehicleChecks<TSchema extends z.ZodObject<z.ZodRawShape>>(
  schema: TSchema,
) {
  return schema.superRefine((value, ctx) => {
    const rows = (value as { deadlines: Array<z.infer<typeof deadlineRow>> })
      .deadlines
    const seen = new Set<string>()
    rows.forEach((row, index) => {
      if (!hasValue(row)) {
        // A named deadline would otherwise be dropped without a word.
        if (row.kind === 'custom' && row.label !== '')
          ctx.addIssue({
            code: 'custom',
            path: ['deadlines', index, 'dueDate'],
            message: 'validation.deadlineNeedsDue',
          })
        return
      }
      if (row.kind === 'custom' && row.label === '') {
        ctx.addIssue({
          code: 'custom',
          path: ['deadlines', index, 'label'],
          message: 'validation.required',
        })
      }
      if (row.kind !== 'custom') {
        if (seen.has(row.kind)) {
          ctx.addIssue({
            code: 'custom',
            path: ['deadlines', index, 'kind'],
            message: 'validation.duplicateDeadline',
          })
        }
        seen.add(row.kind)
      }
    })
  })
}

function toPaymentPeriod(value: string): PaymentPeriod {
  return (PAYMENT_PERIODS as readonly string[]).includes(value)
    ? (value as PaymentPeriod)
    : 'year'
}

function intOrNull(value: string): number | null {
  return value === '' ? null : Number(value)
}

function toPayload(value: z.infer<z.ZodObject<typeof vehicleShape>>) {
  const policies: Policy[] = []
  if (value.kaskoAmount !== '' || value.kaskoExpiry !== '')
    policies.push({
      kind: 'kasko',
      amount: value.kaskoAmount || null,
      period: toPaymentPeriod(value.kaskoPeriod),
      expiresOn: value.kaskoExpiry || null,
    })
  if (value.trafficAmount !== '' || value.trafficExpiry !== '')
    policies.push({
      kind: 'traffic',
      amount: value.trafficAmount || null,
      period: toPaymentPeriod(value.trafficPeriod),
      expiresOn: value.trafficExpiry || null,
    })
  const deadlines: StoredDeadline[] = value.deadlines
    .filter(hasValue)
    .map((row) => ({
      kind: row.kind as StoredKind,
      label: row.kind === 'custom' ? row.label : null,
      dueDate: row.dueDate || null,
      dueKm: intOrNull(row.dueKm),
    }))
  return {
    vehicle: {
      name: value.name,
      licensePlate: collapseSpaces(value.licensePlate),
      country: value.country.toUpperCase(),
      vehicleType: value.vehicleType as VehicleType,
      year: intOrNull(value.year),
      odometerKm: intOrNull(value.odometerKm),
      leasingAmount: value.leasingAmount || null,
      leasingAmountPeriod: toPaymentPeriod(value.leasingAmountPeriod),
      leasingEnd: value.leasingEnd || null,
      residualValue: value.residualValue || null,
      serviceIntervalKm: intOrNull(value.serviceIntervalKm),
      serviceIntervalMonths: intOrNull(value.serviceIntervalMonths),
      notes: value.notes || null,
    },
    policies,
    deadlines,
  } satisfies VehiclePayload
}

export const vehicleFormSchema = withVehicleChecks(
  z.object(vehicleShape),
).transform(toPayload)

export const updateVehicleSchema = withVehicleChecks(
  z.object({ id: vehicleIdSchema, ...vehicleShape }),
).transform((value) => ({ id: value.id, ...toPayload(value) }))

export type VehicleFormInput = z.input<typeof vehicleFormSchema>
export type DeadlineRowInput = z.input<typeof deadlineRow>
