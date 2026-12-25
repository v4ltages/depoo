import { KM_KINDS, POLICY_KINDS, STORED_KINDS } from '#/lib/deadlines'
import type { StoredKind } from '#/lib/deadlines'
import {
  optionalDate,
  optionalDueKm,
  optionalOdometer,
  vehicleIdSchema,
} from '#/lib/schemas/vehicle'
import { z } from 'zod'

/** Mileage update from the vehicle page, in km. */
export const quickOdometerSchema = z.object({
  vehicleId: vehicleIdSchema,
  odometerKm: optionalOdometer
    .refine((value) => value !== '', { error: 'validation.required' })
    .transform(Number),
})

/** One deadline's due date (and mileage, in km) from the vehicle page. */
export const quickDeadlineSchema = z
  .object({
    vehicleId: vehicleIdSchema,
    id: z.uuid({ error: 'validation.invalidId' }).optional(),
    kind: z.enum([...STORED_KINDS, ...POLICY_KINDS, 'leasingEnd']),
    dueDate: optionalDate,
    dueKm: optionalDueKm,
    /** Removes the deadline; date and mileage are ignored. */
    remove: z.boolean().default(false),
  })
  .refine(
    (value) =>
      value.remove ||
      value.dueDate !== '' ||
      (value.dueKm !== '' && KM_KINDS.has(value.kind as StoredKind)),
    { path: ['dueDate'], error: 'validation.required' },
  )
  .transform((value) => ({
    ...value,
    dueDate: value.remove ? null : value.dueDate || null,
    dueKm:
      !value.remove &&
      value.dueKm !== '' &&
      KM_KINDS.has(value.kind as StoredKind)
        ? Number(value.dueKm)
        : null,
  }))

export type QuickOdometer = z.output<typeof quickOdometerSchema>
export type QuickDeadline = z.output<typeof quickDeadlineSchema>
