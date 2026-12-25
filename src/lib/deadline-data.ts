import { and, desc, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import {
  insurancePolicies,
  issues,
  vehicleDeadlines,
  vehicleRecords,
} from '#/db/schema'
import { toIsoDate, todayIso } from '#/lib/dates'
import type {
  LastService,
  PaymentPeriod,
  Policy,
  PolicyKind,
  StoredDeadline,
  StoredKind,
} from '#/lib/deadlines'

export interface DeadlineData {
  deadlines: StoredDeadline[]
  policies: Policy[]
  lastService: LastService | null
  kmPerDay: number | null
}

const MS_PER_DAY = 86_400_000
/** Readings older than this do not count towards current usage. */
const USAGE_WINDOW_DAYS = 365
/** Need at least this span between readings to trust a rate. */
const MIN_SPAN_DAYS = 14

function isoDaysAgo(days: number): string {
  const date = new Date(Date.now() - days * MS_PER_DAY)
  return toIsoDate(date)
}

/**
 * Average km per day from odometer readings logged on records and issues in
 * the last year, plus the current odometer (dated today). Null when there is
 * too little history.
 */
function usageRate(
  readings: Array<{ date: string; km: number }>,
): number | null {
  if (readings.length < 2) return null
  const sorted = [...readings].sort((a, b) => a.date.localeCompare(b.date))
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  const span =
    (new Date(last.date).getTime() - new Date(first.date).getTime()) /
    MS_PER_DAY
  const distance = last.km - first.km
  if (span < MIN_SPAN_DAYS || distance <= 0) return null
  return distance / span
}

/** Loads everything deadlines are derived from, for several vehicles. */
export async function loadDeadlineData(
  vehicles: Array<{ id: string; odometerKm: number | null }>,
): Promise<Map<string, DeadlineData>> {
  const ids = vehicles.map((vehicle) => vehicle.id)
  const result = new Map<string, DeadlineData>()
  for (const id of ids)
    result.set(id, {
      deadlines: [],
      policies: [],
      lastService: null,
      kmPerDay: null,
    })
  if (ids.length === 0) return result

  const since = isoDaysAgo(USAGE_WINDOW_DAYS)
  const [deadlineRows, policyRows, serviceRows, recordReadings, issueReadings] =
    await Promise.all([
      db
        .select()
        .from(vehicleDeadlines)
        .where(inArray(vehicleDeadlines.vehicleId, ids)),
      db
        .select()
        .from(insurancePolicies)
        .where(inArray(insurancePolicies.vehicleId, ids)),
      db
        .select({
          vehicleId: vehicleRecords.vehicleId,
          // Older records may lack a date: count them from when they were added.
          date: sql<string>`coalesce(${vehicleRecords.performedOn}, ${vehicleRecords.createdAt}::date)::text`,
          km: vehicleRecords.odometerKm,
        })
        .from(vehicleRecords)
        .where(
          and(
            inArray(vehicleRecords.vehicleId, ids),
            eq(vehicleRecords.isService, true),
          ),
        )
        .orderBy(
          sql`coalesce(${vehicleRecords.performedOn}, ${vehicleRecords.createdAt}::date) desc`,
          desc(vehicleRecords.createdAt),
        ),
      db
        .select({
          vehicleId: vehicleRecords.vehicleId,
          date: vehicleRecords.performedOn,
          km: vehicleRecords.odometerKm,
        })
        .from(vehicleRecords)
        .where(
          and(
            inArray(vehicleRecords.vehicleId, ids),
            isNotNull(vehicleRecords.odometerKm),
            gte(vehicleRecords.performedOn, since),
          ),
        ),
      db
        .select({
          vehicleId: issues.vehicleId,
          date: issues.reportedOn,
          km: issues.odometerKm,
        })
        .from(issues)
        .where(
          and(
            inArray(issues.vehicleId, ids),
            isNotNull(issues.odometerKm),
            gte(issues.reportedOn, since),
          ),
        ),
    ])

  for (const row of deadlineRows) {
    result.get(row.vehicleId)?.deadlines.push({
      id: row.id,
      kind: row.kind as StoredKind,
      label: row.label,
      dueDate: row.dueDate,
      dueKm: row.dueKm,
    })
  }
  for (const row of policyRows) {
    result.get(row.vehicleId)?.policies.push({
      kind: row.kind as PolicyKind,
      amount: row.amount,
      period: row.period as PaymentPeriod,
      expiresOn: row.expiresOn,
    })
  }
  for (const row of serviceRows) {
    const entry = result.get(row.vehicleId)
    if (entry && !entry.lastService)
      entry.lastService = { date: row.date, km: row.km }
  }

  const today = todayIso()
  for (const vehicle of vehicles) {
    const readings = [...recordReadings, ...issueReadings]
      .filter(
        (row): row is { vehicleId: string; date: string; km: number } =>
          row.vehicleId === vehicle.id && row.date !== null && row.km !== null,
      )
      .map(({ date, km }) => ({ date, km }))
    if (vehicle.odometerKm !== null)
      readings.push({ date: today, km: vehicle.odometerKm })
    const entry = result.get(vehicle.id)
    if (entry) entry.kmPerDay = usageRate(readings)
  }
  return result
}

/** One vehicle with its deadline data attached. */
export async function withDeadlineData<
  TVehicle extends { id: string; odometerKm: number | null },
>(vehicle: TVehicle): Promise<TVehicle & DeadlineData> {
  const data = await loadDeadlineData([vehicle])
  return { ...vehicle, ...(data.get(vehicle.id) as DeadlineData) }
}
