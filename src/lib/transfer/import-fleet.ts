import { eq, inArray } from 'drizzle-orm'
import { db } from '#/db/index'
import { issues, vehicleRecords, vehicles } from '#/db/schema'
import { todayIso } from '#/lib/dates'
import type { ImportFleet } from '#/lib/schemas/transfer'
import { writeVehicle } from '#/lib/vehicle-save'
import { plateKey } from './fields'

/** Rows per insert, well under Postgres's limit on parameters. */
const BATCH = 500

const signature = (...parts: unknown[]) => JSON.stringify(parts)

export interface ImportResult {
  vehicles: number
  records: number
  issues: number
  /** Rows Depoo already had, e.g. when a file is imported twice. */
  duplicates: number
}

/**
 * Adds vehicles, records and issues from a spreadsheet, all or nothing.
 * Vehicles already in the fleet are never changed; they only gain records and
 * issues they do not have yet.
 */
export async function importFleet(
  userId: string,
  data: ImportFleet,
): Promise<ImportResult> {
  return db.transaction(async (tx) => {
    const result = { vehicles: 0, records: 0, issues: 0, duplicates: 0 }
    const fleet = await tx
      .select({ id: vehicles.id, key: vehicles.licensePlateKey })
      .from(vehicles)
      .where(eq(vehicles.userId, userId))
    const ids = new Map(fleet.map((row) => [row.key, row.id]))
    const before = new Set(fleet.map((row) => row.id))

    for (const payload of data.vehicles) {
      const key = plateKey(payload.vehicle.licensePlate)
      if (ids.has(key)) {
        result.duplicates++
        continue
      }
      ids.set(key, await writeVehicle(tx, userId, payload))
      result.vehicles++
    }

    const idOf = (plate: string): string => {
      const id = ids.get(plateKey(plate))
      if (!id) throw new Error('Not found')
      return id
    }
    const records = data.records.map((record) => ({
      vehicleId: idOf(record.plate),
      description: record.description,
      performedOn: record.performedOn,
      odometerKm: record.odometerKm ? Number(record.odometerKm) : null,
      cost: record.cost,
      isService: record.isService,
    }))
    const newIssues = data.issues.map((issue) => ({
      vehicleId: idOf(issue.plate),
      title: issue.title,
      description: issue.description,
      severity: issue.severity,
      status: issue.status,
      reportedOn: issue.reportedOn ?? todayIso(),
      resolvedOn: issue.resolvedOn,
      odometerKm: issue.odometerKm,
    }))

    // Importing the same file again adds nothing twice.
    const touched = [
      ...new Set([...records, ...newIssues].map((row) => row.vehicleId)),
    ].filter((id) => before.has(id))
    const seen = new Set<string>()
    const recordKey = (row: (typeof records)[number]) =>
      signature(
        'record',
        row.vehicleId,
        row.performedOn,
        row.description,
        row.odometerKm,
        row.cost === null ? null : Number(row.cost),
      )
    const issueKey = (row: {
      vehicleId: string
      title: string
      reportedOn: string
    }) => signature('issue', row.vehicleId, row.title, row.reportedOn)
    if (touched.length > 0) {
      const [oldRecords, oldIssues] = [
        await tx
          .select()
          .from(vehicleRecords)
          .where(inArray(vehicleRecords.vehicleId, touched)),
        await tx
          .select()
          .from(issues)
          .where(inArray(issues.vehicleId, touched)),
      ]
      oldRecords.forEach((row) => seen.add(recordKey(row)))
      oldIssues.forEach((row) => seen.add(issueKey(row)))
    }

    const freshRecords = records.filter((row) => !seen.has(recordKey(row)))
    const freshIssues = newIssues.filter((row) => !seen.has(issueKey(row)))
    for (let i = 0; i < freshRecords.length; i += BATCH)
      await tx.insert(vehicleRecords).values(freshRecords.slice(i, i + BATCH))
    for (let i = 0; i < freshIssues.length; i += BATCH)
      await tx.insert(issues).values(freshIssues.slice(i, i + BATCH))

    result.records = freshRecords.length
    result.issues = freshIssues.length
    result.duplicates +=
      records.length -
      freshRecords.length +
      newIssues.length -
      freshIssues.length
    return result
  })
}
