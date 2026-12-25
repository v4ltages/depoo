import { createHmac, timingSafeEqual } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from '#/db/index'
import { users } from '#/db/schema'
import { sessionSecret } from '#/lib/session.server'

export type LinkPurpose = 'reset' | 'confirm'

const HOUR = 60 * 60_000
const LIFETIME: Record<LinkPurpose, number> = {
  reset: HOUR,
  confirm: 3 * 24 * HOUR,
}
const TOKEN =
  /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.(\d{13})\.([\w-]{43})$/

type LinkUser = Pick<typeof users.$inferSelect, 'id' | 'email' | 'passwordHash'>

/**
 * Nothing is stored for a link: it is signed over what it may change. A new
 * password or address therefore ends every older reset link by itself, which
 * also makes each one work only once.
 */
function sign(purpose: LinkPurpose, user: LinkUser, expires: number): string {
  const state = purpose === 'reset' ? user.passwordHash : ''
  return createHmac('sha256', sessionSecret())
    .update(
      JSON.stringify([
        'email-link',
        purpose,
        user.id,
        expires,
        user.email,
        state,
      ]),
    )
    .digest('base64url')
}

export function createToken(purpose: LinkPurpose, user: LinkUser): string {
  const expires = Date.now() + LIFETIME[purpose]
  return `${user.id}.${expires}.${sign(purpose, user, expires)}`
}

/** Whose link this is, or null when it is made up, expired or used. */
export async function findByToken(
  purpose: LinkPurpose,
  token: string,
): Promise<LinkUser | null> {
  const [, id, time, signature] = TOKEN.exec(token) ?? []
  const expires = Number(time)
  if (!id || expires <= Date.now()) return null
  const user = await db.query.users.findFirst({
    where: eq(users.id, id),
    columns: { id: true, email: true, passwordHash: true },
  })
  if (!user) return null
  const expected = Buffer.from(sign(purpose, user, expires))
  const received = Buffer.from(signature)
  return expected.length === received.length &&
    timingSafeEqual(expected, received)
    ? user
    : null
}
