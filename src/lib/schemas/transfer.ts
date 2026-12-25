import { importIssueSchema } from '#/lib/schemas/issue'
import { importRecordSchema } from '#/lib/schemas/record'
import { vehicleFormSchema } from '#/lib/schemas/vehicle'
import { TRANSFER_KINDS } from '#/lib/transfer/fields'
import { z } from 'zod'

/** Most rows one import may add; the page says so before sending. */
export const IMPORT_LIMITS = {
  vehicles: 2000,
  records: 20000,
  issues: 10000,
} as const

const tooMany = { error: 'transfer.errors.tooMany' }

export const importFleetSchema = z.object({
  vehicles: z.array(vehicleFormSchema).max(IMPORT_LIMITS.vehicles, tooMany),
  records: z.array(importRecordSchema).max(IMPORT_LIMITS.records, tooMany),
  issues: z.array(importIssueSchema).max(IMPORT_LIMITS.issues, tooMany),
})
export type ImportFleet = z.output<typeof importFleetSchema>

export const exportQuerySchema = z.object({
  format: z.enum(['xlsx', 'ods', 'csv']).default('xlsx'),
  /** CSV holds one table; spreadsheets hold them all. */
  kind: z.enum(TRANSFER_KINDS).default('vehicles'),
  /** Only the headings, to fill in. */
  template: z.boolean().default(false),
})
/** With the account and the uploaded files, as a zip. */
export const exportEverythingSchema = z.object({
  format: z.enum(['xlsx', 'ods']).default('xlsx'),
})
export type ExportQuery = z.output<typeof exportQuerySchema>
