import {
  optionalDate,
  optionalMoney,
  optionalOdometer,
  vehicleIdSchema,
} from '#/lib/schemas/vehicle'
import { z } from 'zod'

const MAX_DESCRIPTION_LENGTH = 2000
const MAX_DOCUMENT_LINKS = 50

export const recordIdSchema = z.uuid({ error: 'validation.invalidId' })

const recordShape = {
  description: z
    .string()
    .trim()
    .min(1, { error: 'validation.required' })
    .max(MAX_DESCRIPTION_LENGTH, { error: 'validation.too_big' }),
  performedOn: optionalDate,
  odometerKm: optionalOdometer,
  cost: optionalMoney,
  updateVehicleOdometer: z.boolean().default(true),
  isService: z.boolean().default(false),
  documentIds: z
    .array(z.uuid({ error: 'validation.invalidId' }))
    .max(MAX_DOCUMENT_LINKS, { error: 'validation.too_big' })
    .default([]),
}

interface RecordPayload {
  description: string
  performedOn: string | null
  odometerKm: string | null
  cost: string | null
  updateVehicleOdometer: boolean
  isService: boolean
  documentIds: string[]
}

function toRecordPayload(value: Record<string, unknown>): RecordPayload {
  const ids = Array.isArray(value.documentIds) ? value.documentIds : []
  const odometer = String(value.odometerKm ?? '')
  return {
    description: String(value.description ?? '').trim(),
    performedOn: (value.performedOn as string) || null,
    odometerKm: odometer || null,
    cost: (value.cost as string) || null,
    updateVehicleOdometer: value.updateVehicleOdometer !== false,
    isService: value.isService === true,
    documentIds: [...new Set(ids)],
  }
}

/** The next service is counted from this date. */
const serviceHasDate = (value: { isService: boolean; performedOn: string }) =>
  !value.isService || value.performedOn !== ''
const serviceDateError = {
  path: ['performedOn'],
  error: 'validation.required',
}

export const createRecordSchema = z
  .object({ vehicleId: vehicleIdSchema, ...recordShape })
  .refine(serviceHasDate, serviceDateError)
  .transform((value) => ({
    vehicleId: value.vehicleId,
    ...toRecordPayload(value),
  }))

export const updateRecordSchema = z
  .object({ id: recordIdSchema, ...recordShape })
  .refine(serviceHasDate, serviceDateError)
  .transform((value) => ({ id: value.id, ...toRecordPayload(value) }))

/** A record from a spreadsheet, tied to its vehicle by registration. */
export const importRecordSchema = z
  .object({ plate: z.string().trim().min(1), ...recordShape })
  .refine(serviceHasDate, serviceDateError)
  .transform((value) => ({ plate: value.plate, ...toRecordPayload(value) }))
export type ImportRecord = z.input<typeof importRecordSchema>
