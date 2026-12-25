import { createServerFn } from '@tanstack/react-start'
import { eq } from 'drizzle-orm'
import { db } from '#/db/index'
import { users } from '#/db/schema'
import { updateSettingsSchema } from '#/lib/schemas/settings'

export const updateSettings = createServerFn({ method: 'POST' })
  .validator(updateSettingsSchema)
  .handler(async ({ data }) => {
    const { useAppSession } = await import('#/lib/session.server')
    const session = await useAppSession()
    if (!session.data.userId) throw new Error('Not authenticated')

    await db.update(users).set(data).where(eq(users.id, session.data.userId))

    return { success: true }
  })
