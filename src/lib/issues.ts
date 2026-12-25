import type { z } from 'zod'
import { todayIso } from '#/lib/dates'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '#/db/index'
import {
  documents,
  issueDocuments,
  issueRecords,
  issues,
  vehicleRecords,
  vehicles,
} from '#/db/schema'
import { requireUserId, requireVehicle } from '#/lib/documents'
import type {
  createIssueSchema,
  issueIdInputSchema,
  updateIssueSchema,
} from '#/lib/schemas/issue'

export interface IssueDocumentLink {
  id: string
  originalName: string
  label: string | null
  mimeType: string
}

export interface IssueRecordLink {
  id: string
  description: string
  performedOn: string | null
}

export type VehicleIssueEntry = typeof issues.$inferSelect & {
  documents: IssueDocumentLink[]
  records: IssueRecordLink[]
}

async function loadLinkedDocuments(
  issueIds: string[],
): Promise<Map<string, IssueDocumentLink[]>> {
  const grouped = new Map<string, IssueDocumentLink[]>()
  if (issueIds.length === 0) return grouped

  const rows = await db
    .select({
      issueId: issueDocuments.issueId,
      id: documents.id,
      originalName: documents.originalName,
      label: documents.label,
      mimeType: documents.mimeType,
    })
    .from(issueDocuments)
    .innerJoin(documents, eq(issueDocuments.documentId, documents.id))
    .where(inArray(issueDocuments.issueId, issueIds))
    .orderBy(documents.originalName)

  for (const row of rows) {
    const links = grouped.get(row.issueId) ?? []
    links.push({
      id: row.id,
      originalName: row.originalName,
      label: row.label,
      mimeType: row.mimeType,
    })
    grouped.set(row.issueId, links)
  }

  return grouped
}

async function loadLinkedRecords(
  issueIds: string[],
): Promise<Map<string, IssueRecordLink[]>> {
  const grouped = new Map<string, IssueRecordLink[]>()
  if (issueIds.length === 0) return grouped

  const rows = await db
    .select({
      issueId: issueRecords.issueId,
      id: vehicleRecords.id,
      description: vehicleRecords.description,
      performedOn: vehicleRecords.performedOn,
    })
    .from(issueRecords)
    .innerJoin(vehicleRecords, eq(issueRecords.recordId, vehicleRecords.id))
    .where(inArray(issueRecords.issueId, issueIds))
    .orderBy(vehicleRecords.performedOn)

  for (const row of rows) {
    const links = grouped.get(row.issueId) ?? []
    links.push({
      id: row.id,
      description: row.description,
      performedOn: row.performedOn,
    })
    grouped.set(row.issueId, links)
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

async function assertRecordsBelongToVehicle(
  recordIds: string[],
  vehicleId: string,
) {
  if (recordIds.length === 0) return
  const rows = await db
    .select({ id: vehicleRecords.id })
    .from(vehicleRecords)
    .where(
      and(
        eq(vehicleRecords.vehicleId, vehicleId),
        inArray(vehicleRecords.id, recordIds),
      ),
    )
  if (rows.length !== recordIds.length) throw new Error('Not found')
}

async function assertOdometerNotLower(
  vehicleId: string,
  odometerKm: number | null,
  updateVehicleOdometer: boolean,
) {
  if (!updateVehicleOdometer || odometerKm === null) return
  const vehicle = await db.query.vehicles.findFirst({
    where: eq(vehicles.id, vehicleId),
    columns: { odometerKm: true },
  })
  if (!vehicle || vehicle.odometerKm === null) return
  if (odometerKm < vehicle.odometerKm) {
    throw new Error('validation.odometerTooLow')
  }
}

async function requireOwnedIssue(id: string, userId: string) {
  const issue = await db.query.issues.findFirst({
    where: eq(issues.id, id),
  })
  if (!issue) throw new Error('Not found')
  await requireVehicle(issue.vehicleId, userId)
  return issue
}

export async function getVehicleIssues(
  vehicleId: string,
): Promise<VehicleIssueEntry[]> {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  if (!session.data.userId) return []

  const vehicle = await db.query.vehicles.findFirst({
    where: eq(vehicles.id, vehicleId),
    columns: { id: true, userId: true },
  })
  if (!vehicle || vehicle.userId !== session.data.userId) return []

  const entries = await db.query.issues.findMany({
    where: eq(issues.vehicleId, vehicleId),
    orderBy: (table, { desc }) => [
      desc(table.reportedOn),
      desc(table.createdAt),
    ],
  })

  const [linkedDocuments, linkedRecords] = await Promise.all([
    loadLinkedDocuments(entries.map((row) => row.id)),
    loadLinkedRecords(entries.map((row) => row.id)),
  ])

  return entries.map((issue) => ({
    ...issue,
    documents: linkedDocuments.get(issue.id) ?? [],
    records: linkedRecords.get(issue.id) ?? [],
  }))
}

export async function createIssue(data: z.output<typeof createIssueSchema>) {
  const userId = await requireUserId()
  await requireVehicle(data.vehicleId, userId)
  await assertDocumentsBelongToVehicle(data.documentIds, data.vehicleId)
  await assertRecordsBelongToVehicle(data.recordIds, data.vehicleId)
  await assertOdometerNotLower(
    data.vehicleId,
    data.odometerKm,
    data.updateVehicleOdometer,
  )

  const issue = await db.transaction(async (tx) => {
    const [inserted] = await tx
      .insert(issues)
      .values({
        vehicleId: data.vehicleId,
        title: data.title,
        description: data.description,
        status: data.status,
        severity: data.severity,
        reportedOn: data.reportedOn ?? todayIso(),
        resolvedOn: data.resolvedOn,
        odometerKm: data.odometerKm,
      })
      .returning()

    if (data.updateVehicleOdometer && data.odometerKm !== null) {
      await tx
        .update(vehicles)
        .set({
          odometerKm: data.odometerKm,
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, data.vehicleId))
    }

    if (data.documentIds.length > 0) {
      await tx.insert(issueDocuments).values(
        data.documentIds.map((documentId) => ({
          issueId: inserted.id,
          documentId,
        })),
      )
    }
    if (data.recordIds.length > 0) {
      await tx.insert(issueRecords).values(
        data.recordIds.map((recordId) => ({
          issueId: inserted.id,
          recordId,
        })),
      )
    }
    return inserted
  })

  return issue.id
}

export async function updateIssue(data: z.output<typeof updateIssueSchema>) {
  const userId = await requireUserId()
  const issue = await requireOwnedIssue(data.id, userId)
  await assertDocumentsBelongToVehicle(data.documentIds, issue.vehicleId)
  await assertRecordsBelongToVehicle(data.recordIds, issue.vehicleId)
  await assertOdometerNotLower(
    issue.vehicleId,
    data.odometerKm,
    data.updateVehicleOdometer,
  )

  await db.transaction(async (tx) => {
    await tx
      .update(issues)
      .set({
        title: data.title,
        description: data.description,
        status: data.status,
        severity: data.severity,
        reportedOn: data.reportedOn ?? todayIso(),
        resolvedOn: data.resolvedOn,
        odometerKm: data.odometerKm,
        updatedAt: new Date(),
      })
      .where(eq(issues.id, data.id))

    if (data.updateVehicleOdometer && data.odometerKm !== null) {
      await tx
        .update(vehicles)
        .set({
          odometerKm: data.odometerKm,
          updatedAt: new Date(),
        })
        .where(eq(vehicles.id, issue.vehicleId))
    }

    await tx.delete(issueDocuments).where(eq(issueDocuments.issueId, data.id))
    if (data.documentIds.length > 0) {
      await tx.insert(issueDocuments).values(
        data.documentIds.map((documentId) => ({
          issueId: data.id,
          documentId,
        })),
      )
    }

    await tx.delete(issueRecords).where(eq(issueRecords.issueId, data.id))
    if (data.recordIds.length > 0) {
      await tx.insert(issueRecords).values(
        data.recordIds.map((recordId) => ({
          issueId: data.id,
          recordId,
        })),
      )
    }
  })

  return { success: true }
}

export async function deleteIssue(data: z.output<typeof issueIdInputSchema>) {
  const userId = await requireUserId()
  await requireOwnedIssue(data.id, userId)

  await db.delete(issues).where(eq(issues.id, data.id))
  return { success: true }
}
