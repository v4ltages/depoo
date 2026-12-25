import { ISSUE_SEVERITIES, ISSUE_STATUSES } from '#/lib/issue-types'
import {
  optionalDate,
  optionalOdometer,
  vehicleIdSchema,
} from '#/lib/schemas/vehicle'
import { z } from 'zod'

const MAX_TITLE_LENGTH = 200
const MAX_DESCRIPTION_LENGTH = 2000
const MAX_LINKS = 50

const issueIdSchema = z.uuid({ error: 'validation.invalidId' })

const linkIds = z
  .array(z.uuid({ error: 'validation.invalidId' }))
  .max(MAX_LINKS, { error: 'validation.too_big' })
  .default([])

const issueShape = {
  title: z
    .string()
    .trim()
    .min(1, { error: 'validation.required' })
    .max(MAX_TITLE_LENGTH, { error: 'validation.too_big' }),
  description: z
    .string()
    .trim()
    .max(MAX_DESCRIPTION_LENGTH, { error: 'validation.too_big' }),
  status: z.enum(ISSUE_STATUSES, { error: 'validation.invalid' }),
  severity: z.enum(ISSUE_SEVERITIES, { error: 'validation.invalid' }),
  reportedOn: optionalDate,
  resolvedOn: optionalDate,
  odometerKm: optionalOdometer,
  updateVehicleOdometer: z.boolean().default(true),
  documentIds: linkIds,
  recordIds: linkIds,
}

interface IssuePayload {
  title: string
  description: string | null
  status: (typeof ISSUE_STATUSES)[number]
  severity: (typeof ISSUE_SEVERITIES)[number]
  reportedOn: string | null
  resolvedOn: string | null
  odometerKm: number | null
  updateVehicleOdometer: boolean
  documentIds: string[]
  recordIds: string[]
}

function toIssuePayload(value: Record<string, unknown>): IssuePayload {
  const ids = (key: string) =>
    Array.isArray(value[key]) ? [...new Set(value[key] as string[])] : []
  const odometer = String(value.odometerKm ?? '')
  const status = (value.status ?? 'open') as IssuePayload['status']
  return {
    title: String(value.title ?? '').trim(),
    description: String(value.description ?? '').trim() || null,
    status,
    severity: (value.severity ?? 'medium') as IssuePayload['severity'],
    reportedOn: (value.reportedOn as string) || null,
    resolvedOn:
      status === 'resolved' ? (value.resolvedOn as string) || null : null,
    odometerKm: odometer ? Number(odometer) : null,
    updateVehicleOdometer: value.updateVehicleOdometer !== false,
    documentIds: ids('documentIds'),
    recordIds: ids('recordIds'),
  }
}

function withIssueChecks<TSchema extends z.ZodObject<z.ZodRawShape>>(
  schema: TSchema,
) {
  return schema.superRefine((value, ctx) => {
    const fields = value as Record<string, string>
    if (fields.status === 'resolved' && !fields.resolvedOn) {
      ctx.addIssue({
        code: 'custom',
        path: ['resolvedOn'],
        message: 'validation.required',
      })
    }
    if (
      fields.resolvedOn &&
      fields.reportedOn &&
      fields.resolvedOn < fields.reportedOn
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['resolvedOn'],
        message: 'validation.resolvedBeforeReported',
      })
    }
  })
}

export const createIssueSchema = withIssueChecks(
  z.object({ vehicleId: vehicleIdSchema, ...issueShape }),
).transform((value) => ({
  vehicleId: value.vehicleId,
  ...toIssuePayload(value),
}))

export const updateIssueSchema = withIssueChecks(
  z.object({ id: issueIdSchema, ...issueShape }),
).transform((value) => ({ id: value.id, ...toIssuePayload(value) }))

export const issueIdInputSchema = z.object({ id: issueIdSchema })

/** An issue from a spreadsheet, tied to its vehicle by registration. */
export const importIssueSchema = withIssueChecks(
  z.object({ plate: z.string().trim().min(1), ...issueShape }),
).transform((value) => ({ plate: value.plate, ...toIssuePayload(value) }))
export type ImportIssue = z.input<typeof importIssueSchema>
