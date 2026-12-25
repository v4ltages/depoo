import { and, eq } from 'drizzle-orm'
import { db } from '#/db/index'
import { insurancePolicies, vehicleDeadlines, vehicles } from '#/db/schema'
import type { QuickDeadline, QuickOdometer } from '#/lib/schemas/quick'

async function requireOwnVehicle(vehicleId: string, userId: string) {
  const vehicle = await db.query.vehicles.findFirst({
    where: and(eq(vehicles.id, vehicleId), eq(vehicles.userId, userId)),
    columns: { id: true },
  })
  if (!vehicle) throw new Error('Not found')
}

export async function saveOdometer(userId: string, data: QuickOdometer) {
  await requireOwnVehicle(data.vehicleId, userId)
  await db
    .update(vehicles)
    .set({ odometerKm: data.odometerKm, updatedAt: new Date() })
    .where(eq(vehicles.id, data.vehicleId))
}

/** Sets when one deadline is due, wherever that deadline is stored. */
export async function saveDeadline(userId: string, data: QuickDeadline) {
  const { vehicleId, id, kind, dueDate, dueKm, remove } = data
  await requireOwnVehicle(vehicleId, userId)
  const updatedAt = new Date()

  if (kind === 'leasingEnd') {
    await db
      .update(vehicles)
      .set({ leasingEnd: dueDate, updatedAt })
      .where(eq(vehicles.id, vehicleId))
    return
  }
  if (kind === 'kasko' || kind === 'traffic') {
    await db
      .insert(insurancePolicies)
      .values({ vehicleId, kind, expiresOn: dueDate })
      .onConflictDoUpdate({
        target: [insurancePolicies.vehicleId, insurancePolicies.kind],
        set: { expiresOn: dueDate, updatedAt },
      })
    return
  }

  const target = and(
    eq(vehicleDeadlines.vehicleId, vehicleId),
    eq(vehicleDeadlines.kind, kind),
    id ? eq(vehicleDeadlines.id, id) : undefined,
  )
  if (remove) {
    if (!id) throw new Error('Not found')
    await db.delete(vehicleDeadlines).where(target)
    return
  }
  const updated = await db
    .update(vehicleDeadlines)
    .set({ dueDate, dueKm, updatedAt })
    .where(target)
    .returning({ id: vehicleDeadlines.id })
  if (updated.length > 0) return
  if (id || kind === 'custom') throw new Error('Not found')
  await db.insert(vehicleDeadlines).values({ vehicleId, kind, dueDate, dueKm })
}
