import { and, eq } from 'drizzle-orm'
import { db } from '#/db/index'
import { insurancePolicies, vehicleDeadlines, vehicles } from '#/db/schema'
import { isUniqueViolation } from '#/lib/db-errors'
import type { VehiclePayload } from '#/lib/schemas/vehicle'

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0]

/**
 * Creates or updates a vehicle with its insurance policies and deadlines in
 * the given transaction. Policies and deadlines are replaced as a set: the form
 * always sends the full list.
 */
export async function writeVehicle(
  tx: Transaction,
  userId: string,
  payload: VehiclePayload,
  vehicleId?: string,
): Promise<string> {
  let id = vehicleId
  if (id) {
    const updated = await tx
      .update(vehicles)
      .set({ ...payload.vehicle, updatedAt: new Date() })
      .where(and(eq(vehicles.id, id), eq(vehicles.userId, userId)))
      .returning({ id: vehicles.id })
    if (updated.length === 0) throw new Error('Not found')
    await tx
      .delete(insurancePolicies)
      .where(eq(insurancePolicies.vehicleId, id))
    await tx.delete(vehicleDeadlines).where(eq(vehicleDeadlines.vehicleId, id))
  } else {
    const [created] = await tx
      .insert(vehicles)
      .values({ userId, ...payload.vehicle })
      .returning({ id: vehicles.id })
    id = created.id
  }
  const vehicleRef = id
  if (payload.policies.length > 0)
    await tx.insert(insurancePolicies).values(
      payload.policies.map((policy) => ({
        vehicleId: vehicleRef,
        ...policy,
      })),
    )
  if (payload.deadlines.length > 0)
    await tx.insert(vehicleDeadlines).values(
      payload.deadlines.map(({ kind, label, dueDate, dueKm }) => ({
        vehicleId: vehicleRef,
        kind,
        label,
        dueDate,
        dueKm,
      })),
    )
  return vehicleRef
}

/** Saves a vehicle; a registration already in the fleet gets its own error. */
export async function saveVehicle(
  userId: string,
  payload: VehiclePayload,
  vehicleId?: string,
): Promise<string> {
  try {
    return await db.transaction((tx) =>
      writeVehicle(tx, userId, payload, vehicleId),
    )
  } catch (err) {
    if (isUniqueViolation(err, 'vehicles_user_id_license_plate_key_unique'))
      throw new Error('validation.duplicatePlate')
    throw err
  }
}
