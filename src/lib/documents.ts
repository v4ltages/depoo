import type { z } from 'zod'
import { db } from '#/db/index'
import {
  documents,
  issueDocuments,
  issues,
  recordDocuments,
  vehicleRecords,
  vehicles,
} from '#/db/schema'
import type {
  documentLabelUpdateSchema,
  documentUploadSchema,
} from '#/lib/schemas/document'
import { vehicleIdSchema } from '#/lib/schemas/vehicle'
import { MAX_UPLOAD_BYTES, safeFileExtension } from '#/lib/files'
import { eq, inArray } from 'drizzle-orm'
import { randomUUID } from 'node:crypto'
import { getStorage } from '#/lib/storage'

function isUuid(value: string): boolean {
  return vehicleIdSchema.safeParse(value).success
}

// Files are removed only after the database change commits. If that removal
// fails the file is orphaned (harmless, never served) rather than the row
// pointing at a missing file.
export async function deleteStoredFiles(keys: ReadonlyArray<string>) {
  const storage = await getStorage()
  const results = await Promise.allSettled(keys.map((k) => storage.delete(k)))
  for (const r of results) {
    if (r.status === 'rejected') {
      console.error('Failed to delete stored file', r.reason)
    }
  }
}

export async function requireUserId() {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  if (!session.data.userId) throw new Error('Not authenticated')
  return session.data.userId
}

export async function requireVehicle(vehicleId: string, userId: string) {
  if (!isUuid(vehicleId)) throw new Error('Not found')
  const vehicle = await db.query.vehicles.findFirst({
    where: eq(vehicles.id, vehicleId),
    columns: { id: true, userId: true },
  })
  if (!vehicle || vehicle.userId !== userId) throw new Error('Not found')
  return vehicle
}

export async function requireOwnedDocument(id: string, userId: string) {
  if (!isUuid(id)) throw new Error('Not found')
  const doc = await db.query.documents.findFirst({
    where: eq(documents.id, id),
  })
  if (!doc) throw new Error('Not found')
  await requireVehicle(doc.vehicleId, userId)
  return doc
}

export async function deleteVehicleCascade(vehicleId: string) {
  if (!isUuid(vehicleId)) throw new Error('Not found')

  const docs = await db.transaction(async (tx) => {
    // Holds back uploads until the vehicle is gone; those then fail and
    // remove their own file.
    await tx
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(eq(vehicles.id, vehicleId))
      .for('update')
    const rows = await tx.query.documents.findMany({
      where: eq(documents.vehicleId, vehicleId),
      columns: { filename: true },
    })
    await tx.delete(vehicles).where(eq(vehicles.id, vehicleId))
    return rows
  })

  await deleteStoredFiles(docs.map((d) => d.filename))
}

export async function uploadDocument(
  data: z.output<typeof documentUploadSchema>,
) {
  const userId = await requireUserId()
  await requireVehicle(data.vehicleId, userId)

  const buffer = Buffer.from(data.base64, 'base64')
  if (buffer.length === 0) throw new Error('File is empty')
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error(
      `File is larger than the ${MAX_UPLOAD_BYTES / 1024 / 1024} MB limit`,
    )
  }

  const storedFilename = `${randomUUID()}.${safeFileExtension(data.filename)}`
  const mimeType = data.mimeType.slice(0, 255) || 'application/octet-stream'
  const storage = await getStorage()
  // Store the file first; if the row insert then fails, remove it again.
  await storage.put(storedFilename, buffer, mimeType)

  try {
    const [doc] = await db
      .insert(documents)
      .values({
        vehicleId: data.vehicleId,
        filename: storedFilename,
        originalName: data.filename.slice(0, 255),
        mimeType,
        size: buffer.length,
        label: data.label.trim().slice(0, 255) || null,
      })
      .returning()

    return doc
  } catch (err) {
    await deleteStoredFiles([storedFilename])
    throw err
  }
}

export interface DocumentIssueUsage {
  id: string
  title: string
}

export interface DocumentRecordUsage {
  id: string
  description: string
}

export type VehicleDocumentEntry = typeof documents.$inferSelect & {
  issues: DocumentIssueUsage[]
  records: DocumentRecordUsage[]
}

export async function getVehicleDocumentsWithUsage(
  vehicleId: string,
): Promise<VehicleDocumentEntry[]> {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  if (!session.data.userId) return []

  const vehicle = await db.query.vehicles.findFirst({
    where: eq(vehicles.id, vehicleId),
    columns: { id: true, userId: true },
  })
  if (!vehicle || vehicle.userId !== session.data.userId) return []

  const docs = await db.query.documents.findMany({
    where: eq(documents.vehicleId, vehicleId),
    orderBy: (table, { desc }) => [desc(table.createdAt)],
  })

  const docIds = docs.map((doc) => doc.id)
  if (docIds.length === 0) return []

  const [issueLinks, recordLinks] = await Promise.all([
    db
      .select({
        documentId: issueDocuments.documentId,
        id: issues.id,
        title: issues.title,
      })
      .from(issueDocuments)
      .innerJoin(issues, eq(issueDocuments.issueId, issues.id))
      .where(inArray(issueDocuments.documentId, docIds)),
    db
      .select({
        documentId: recordDocuments.documentId,
        id: vehicleRecords.id,
        description: vehicleRecords.description,
      })
      .from(recordDocuments)
      .innerJoin(
        vehicleRecords,
        eq(recordDocuments.recordId, vehicleRecords.id),
      )
      .where(inArray(recordDocuments.documentId, docIds)),
  ])

  const issuesByDoc = new Map<string, DocumentIssueUsage[]>()
  for (const link of issueLinks) {
    const list = issuesByDoc.get(link.documentId) ?? []
    list.push({ id: link.id, title: link.title })
    issuesByDoc.set(link.documentId, list)
  }

  const recordsByDoc = new Map<string, DocumentRecordUsage[]>()
  for (const link of recordLinks) {
    const list = recordsByDoc.get(link.documentId) ?? []
    list.push({ id: link.id, description: link.description })
    recordsByDoc.set(link.documentId, list)
  }

  return docs.map((doc) => ({
    ...doc,
    issues: issuesByDoc.get(doc.id) ?? [],
    records: recordsByDoc.get(doc.id) ?? [],
  }))
}

export async function updateDocumentLabel(
  data: z.output<typeof documentLabelUpdateSchema>,
) {
  const userId = await requireUserId()
  const doc = await requireOwnedDocument(data.id, userId)

  await db
    .update(documents)
    .set({ label: data.label.trim() || null })
    .where(eq(documents.id, doc.id))

  return { success: true }
}

export async function deleteDocument(id: string) {
  const userId = await requireUserId()
  const doc = await requireOwnedDocument(id, userId)

  await db.delete(documents).where(eq(documents.id, id))
  await deleteStoredFiles([doc.filename])

  return { success: true }
}
