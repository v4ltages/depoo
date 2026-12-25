import { NOTICE_DAYS } from '#/lib/deadlines'
import { z } from 'zod'

/** Only what is given changes. */
export const updateSettingsSchema = z
  .object({
    distanceUnit: z.enum(['km', 'mi']),
    language: z.enum(['en', 'et']),
    /** Null turns reminders off. */
    deadlineNoticeDays: z.literal(NOTICE_DAYS).nullable(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    error: 'validation.required',
  })
