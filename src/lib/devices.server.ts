import { and, desc, eq, gt, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { sessions } from '#/db/schema'
import { requireUserId } from '#/lib/documents'
import { useAppSession } from '#/lib/session.server'

export interface SignedInDevice {
  id: string
  name: string | null
  lastUsedAt: string | null
  current: boolean
}

/** Where the account is signed in: this device first, then the last used. */
export async function listDevices(): Promise<SignedInDevice[]> {
  const userId = await requireUserId()
  const { id: currentId } = (await useAppSession()).data
  const rows = await db
    .select({
      id: sessions.id,
      name: sessions.device,
      lastUsedAt: sessions.lastUsedAt,
    })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date())))
    .orderBy(
      desc(sql`${sessions.id} = ${currentId}`),
      sql`${sessions.lastUsedAt} desc nulls last`,
    )
  return rows.map(({ id, name, lastUsedAt }) => ({
    id,
    name,
    lastUsedAt: lastUsedAt?.toISOString() ?? null,
    current: id === currentId,
  }))
}

/** Signs out one device of the account. Fine when it already is. */
export async function signOutDevice(id: string): Promise<void> {
  const userId = await requireUserId()
  await db
    .delete(sessions)
    .where(and(eq(sessions.id, id), eq(sessions.userId, userId)))
}

/** Signs out every device of the account, this one too. */
export async function signOutEverywhere(): Promise<void> {
  const userId = await requireUserId()
  await db.delete(sessions).where(eq(sessions.userId, userId))
  await (await useAppSession()).end()
}
