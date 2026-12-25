import { vehicleIdSchema } from '#/lib/schemas/vehicle'
import { z } from 'zod'

export const documentIdSchema = z.uuid({ error: 'validation.invalidId' })

export const documentUploadSchema = z.object({
  vehicleId: vehicleIdSchema,
  label: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  base64: z.string(),
})

export const documentLabelUpdateSchema = z.object({
  id: documentIdSchema,
  label: z.string().max(255),
})
