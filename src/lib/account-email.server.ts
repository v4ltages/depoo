import type { z } from 'zod'
import { and, eq, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import { sessions, users } from '#/db/schema'
import { requireUserId } from '#/lib/documents'
import { createToken, findByToken } from '#/lib/email-links.server'
import { sendLinkEmail } from '#/lib/emails.server'
import { resolveLang } from '#/lib/lang.server'
import { isMailEnabled, sendInBackground } from '#/lib/mail.server'
import { hashPassword } from '#/lib/password.server'
import { clientAddress, takeAttempt } from '#/lib/rate-limit.server'
import type {
  forgotPasswordSchema,
  resetPasswordSchema,
} from '#/lib/schemas/auth'
import { useAppSession } from '#/lib/session.server'

const HOUR = 60 * 60_000

/**
 * Emails a reset link if the account exists. The answer is the same either
 * way, so nobody can find out who has an account here.
 */
export async function requestPasswordReset({
  email,
}: z.output<typeof forgotPasswordSchema>): Promise<void> {
  if (!isMailEnabled()) throw new Error('Not found')
  const address = clientAddress()
  const limits = [
    { key: `reset:${email}`, max: 5, windowMs: HOUR },
    ...(address
      ? [{ key: `reset-from:${address}`, max: 20, windowMs: HOUR }]
      : []),
  ]
  if (!takeAttempt(limits)) throw new Error('validation.tooManyEmails')
  const lang = resolveLang()
  sendInBackground(async () => {
    const user = await db.query.users.findFirst({
      where: eq(users.email, email),
      columns: { id: true, email: true, passwordHash: true },
    })
    if (user)
      await sendLinkEmail('reset', user.email, lang, createToken('reset', user))
  })
}

/** Sets the password, signs out every device and signs in this one. */
export async function resetPassword({
  token,
  newPassword,
}: z.output<typeof resetPasswordSchema>): Promise<void> {
  const user = await findByToken('reset', token)
  if (!user) throw new Error('validation.linkExpired')
  const passwordHash = await hashPassword(newPassword)
  await db.transaction(async (tx) => {
    const changed = await tx
      .update(users)
      .set({
        passwordHash,
        // The link came by email, so the address is theirs.
        emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())`,
      })
      // Of two people using the same link at once, only the first succeeds.
      .where(
        and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)),
      )
      .returning({ id: users.id })
    if (changed.length === 0) throw new Error('validation.linkExpired')
    await tx.delete(sessions).where(eq(sessions.userId, user.id))
  })
  await (await useAppSession()).start(user.id)
  notifyPasswordChanged(user.email)
}

/** Tells the owner, in case it was someone else. */
export function notifyPasswordChanged(email: string): void {
  if (!isMailEnabled()) return
  const lang = resolveLang()
  sendInBackground(() => sendLinkEmail('changed', email, lang))
}

/** Tells the old address, in case it was someone else. */
export function notifyEmailChanged(previous: string): void {
  if (!isMailEnabled()) return
  const lang = resolveLang()
  sendInBackground(() => sendLinkEmail('moved', previous, lang))
}

/** After signing up or moving to another address. */
export function sendConfirmation(
  user: Pick<typeof users.$inferSelect, 'id' | 'email' | 'passwordHash'>,
): void {
  if (!isMailEnabled()) return
  const lang = resolveLang()
  sendInBackground(() =>
    sendLinkEmail('confirm', user.email, lang, createToken('confirm', user)),
  )
}

/** Another confirmation link, for whoever is signed in. */
export async function resendConfirmation(): Promise<void> {
  const userId = await requireUserId()
  if (!isMailEnabled()) throw new Error('Not found')
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: {
      id: true,
      email: true,
      passwordHash: true,
      emailVerifiedAt: true,
    },
  })
  if (!user || user.emailVerifiedAt) return
  if (!takeAttempt([{ key: `confirm:${userId}`, max: 5, windowMs: HOUR }]))
    throw new Error('validation.tooManyEmails')
  sendConfirmation(user)
}

export async function confirmEmail(token: string): Promise<void> {
  const user = await findByToken('confirm', token)
  if (!user) throw new Error('validation.linkExpired')
  await db
    .update(users)
    .set({ emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, now())` })
    .where(and(eq(users.id, user.id), eq(users.email, user.email)))
}
