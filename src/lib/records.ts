import type { z } from 'zod'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '#/db/index'
import {
  documents,
  recordDocuments,
  vehicleRecords,
  vehicles,
} from '#/db/schema'
import { requireUserId, requireVehicle } from '#/lib/documents'
import type {
  createRecordSchema,
  updateRecordSchema,
} from '#/lib/schemas/record'

export interface LinkedDocument {
  id: string
  originalName: string
  label: string | null
  mimeType: string
}

export type VehicleRecordEntry = typeof vehicleRecords.$inferSelect & {
  documents: LinkedDocument[]
}

async function loadLinkedDocuments(
  recordIds: string[],
): Promise<Map<string, LinkedDocument[]>> {
  const grouped = new Map<string, LinkedDocument[]>()
  if (recordIds.length === 0) return grouped

  const rows = await db
    .select({
      recordId: recordDocuments.recordId,
      id: documents.id,
      originalName: documents.originalName,
      label: documents.label,
      mimeType: documents.mimeType,
    })
    .from(recordDocuments)
    .innerJoin(documents, eq(recordDocuments.documentId, documents.id))
    .where(inArray(recordDocuments.recordId, recordIds))
    .orderBy(documents.originalName)

  for (const row of rows) {
    const links = grouped.get(row.recordId) ?? []
    links.push({
      id: row.id,
      originalName: row.originalName,
      label: row.label,
      mimeType: row.mimeType,
    })
    grouped.set(row.recordId, links)
  }

  return grouped
}

async function assertDocumentsBelongToVehicle(
  documentIds: string[],
  vehicleId: string,
) {
  if (documentIds.length === 0) return
  const rows = await db
    .select({ id: documents.id })
    .from(documents)
    .where(
      and(
        eq(documents.vehicleId, vehicleId),
        inArray(documents.id, documentIds),
      ),
    )
  if (rows.length !== documentIds.length) throw new Error('Not found')
}

async function requireOwnedRecord(id: string, userId: string) {
  const record = await db.query.vehicleRecords.findFirst({
    where: eq(vehicleRecords.id, id),
  })
  if (!record) throw new Error('Not found')
  await requireVehicle(record.vehicleId, userId)
  return record
}

async function assertOdometerNotLower(
  vehicleId: string,
  odometerKm: string | null,
  updateVehicleOdometer: boolean,
) {
  if (!updateVehicleOdometer || !odometerKm) return
  const vehicle = await db.query.vehicles.findFirst({
    where: eq(vehicles.id, vehicleId),
    columns: { odometerKm: true },
  })
  if (!vehicle || vehicle.odometerKm === null) return
  if (Number(odometerKm) < vehicle.odometerKm) {
    throw new Error('validation.odometerTooLow')
  }
}

export async function getVehicleRecords(
  vehicleId: string,
): Promise<VehicleRecordEntry[]> {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  if (!session.data.userId) return []

  const vehicle = await db.query.vehicles.findFirst({
    where: eq(vehicles.id, vehicleId),
    columns: { id: true, userId: true },
  })
  if (!vehicle || vehicle.userId !== session.data.userId) return []

  const records = await db.query.vehicleRecords.findMany({
    where: eq(vehicleRecords.vehicleId, vehicleId),
    orderBy: (entries, { desc, sql }) => [
      sql`coalesce(${entries.performedOn}, ${entries.createdAt}::date) desc`,
      desc(entries.createdAt),
    ],
  })

  const linked = await loadLinkedDocuments(records.map((row) => row.id))
  return records.map((record) => ({
    ...record,
    documents: linked.get(record.id) ?? [],
  }))
}

export async function createRecord(data: z.output<typeof createRecordSchema>) {
  const userId = await requireUserId()
  await requireVehicle(data.vehicleId, userId)
  await assertDocumentsBelongToVehicle(data.documentIds, data.vehicleId)
  await assertOdometerNotLower(
    data.vehicleId,
    data.odometerKm,
    data.updateVehicleOdometer,
  )

  const record = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(vehicleRecords)
      .values({
        vehicleId: data.vehicleId,
        description: data.description,
        performedOn: data.performedOn || null,
        odometerKm: data.odometerKm ? Number(data.odometerKm) : null,
        cost: data.cost || null,
        isService: data.isService,
      })
      .returning()

    if (data.updateVehicleOdometer && data.odometerKm) {
      await tx
        .update(vehicles)
        .set({
          odometerKm: Number(data.odometerKm),
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, data.vehicleId))
    }

    if (data.documentIds.length > 0) {
      await tx.insert(recordDocuments).values(
        data.documentIds.map((documentId) => ({
          recordId: inserted.id,
          documentId,
        })),
      )
    }
    return inserted
  })

  return record.id
}

export async function updateRecord(data: z.output<typeof updateRecordSchema>) {
  const userId = await requireUserId()
  const record = await requireOwnedRecord(data.id, userId)
  await assertDocumentsBelongToVehicle(data.documentIds, record.vehicleId)
  await assertOdometerNotLower(
    record.vehicleId,
    data.odometerKm,
    data.updateVehicleOdometer,
  )

  await db.transaction(async (tx) => {
    await tx
      .update(vehicleRecords)
      .set({
        description: data.description,
        performedOn: data.performedOn || null,
        odometerKm: data.odometerKm ? Number(data.odometerKm) : null,
        cost: data.cost || null,
        isService: data.isService,
        updatedAt: new Date(),
      })
      .where(eq(vehicleRecords.id, data.id))

    if (data.updateVehicleOdometer && data.odometerKm) {
      await tx
        .update(vehicles)
        .set({
          odometerKm: Number(data.odometerKm),
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, record.vehicleId))
    }

    await tx
      .delete(recordDocuments)
      .where(eq(recordDocuments.recordId, data.id))
    if (data.documentIds.length > 0) {
      await tx.insert(recordDocuments).values(
        data.documentIds.map((documentId) => ({
          recordId: data.id,
          documentId,
        })),
      )
    }
  })

  return { success: true }
}

export async function deleteRecord(id: string) {
  const userId = await requireUserId()
  await requireOwnedRecord(id, userId)

  await db.delete(vehicleRecords).where(eq(vehicleRecords.id, id))
  return { success: true }
}
