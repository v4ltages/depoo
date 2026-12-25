import type { z } from 'zod'
import { and, eq } from 'drizzle-orm'
import { db } from '#/db/index'
import { documents, sessions, users, vehicles } from '#/db/schema'
import {
  notifyEmailChanged,
  notifyPasswordChanged,
  sendConfirmation,
} from '#/lib/account-email.server'
import { isUniqueViolation } from '#/lib/db-errors'
import { deleteStoredFiles, requireUserId } from '#/lib/documents'
import { checkPassword, hashPassword } from '#/lib/password.server'
import { returnAttempt, takeAttempt } from '#/lib/rate-limit.server'
import { toAccountColumns } from '#/lib/schemas/auth'
import type {
  accountDetailsSchema,
  changeEmailSchema,
  changePasswordSchema,
  deleteAccountSchema,
} from '#/lib/schemas/auth'
import { useAppSession } from '#/lib/session.server'

/** Asks for the password again, with the same kind of limit as logging in. */
async function requirePassword(password: string): Promise<string> {
  const userId = await requireUserId()
  const limits = [{ key: `password:${userId}`, max: 10, windowMs: 15 * 60_000 }]
  if (!takeAttempt(limits)) throw new Error('validation.tooManyLogins')
  const user = await db.query.users.findFirst({
    where: eq(users.id, userId),
    columns: { passwordHash: true },
  })
  if (!(await checkPassword(password, user?.passwordHash)))
    throw new Error('validation.wrongPassword')
  returnAttempt(limits)
  return userId
}

/** Changes the password and signs out every other device. */
export async function changePassword(
  data: z.output<typeof changePasswordSchema>,
) {
  const userId = await requirePassword(data.currentPassword)
  const passwordHash = await hashPassword(data.newPassword)
  const session = await useAppSession()
  const [{ email }] = await db.transaction(async (tx) => {
    await tx.delete(sessions).where(session.others())
    return tx
      .update(users)
      .set({ passwordHash })
      .where(eq(users.id, userId))
      .returning({ email: users.email })
  })
  notifyPasswordChanged(email)
}

/** Corrects the name or VAT number. The type of account stays as it is. */
export async function updateDetails(
  data: z.output<typeof accountDetailsSchema>,
) {
  const userId = await requireUserId()
  const { accountType, ...columns } = toAccountColumns(data)
  const changed = await db
    .update(users)
    .set(columns)
    .where(and(eq(users.id, userId), eq(users.accountType, accountType)))
    .returning({ id: users.id })
  if (changed.length === 0) throw new Error('Not found')
}

/**
 * Moves the account to another address. It has to be confirmed again before
 * reminders go there, and links sent to the old one stop working.
 */
export async function changeEmail(data: z.output<typeof changeEmailSchema>) {
  const userId = await requirePassword(data.password)
  const limit = { key: `email:${userId}`, max: 5, windowMs: 60 * 60_000 }
  if (!takeAttempt([limit])) throw new Error('validation.tooManyEmails')
  const { email } = data
  const previous = await db
    .transaction(async (tx) => {
      const [user] = await tx
        .select({ email: users.email, passwordHash: users.passwordHash })
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
      if (user.email === email) return null
      await tx
        .update(users)
        .set({ email, emailVerifiedAt: null })
        .where(eq(users.id, userId))
      return user
    })
    .catch((err: unknown) => {
      if (isUniqueViolation(err)) throw new Error('validation.emailTaken')
      throw err
    })
  if (!previous) return
  notifyEmailChanged(previous.email)
  sendConfirmation({ id: userId, email, passwordHash: previous.passwordHash })
}

/** Deletes the account with everything in it, files included. */
export async function deleteAccount(
  data: z.output<typeof deleteAccountSchema>,
) {
  const userId = await requirePassword(data.password)
  const files = await db.transaction(async (tx) => {
    // The locks hold back uploads and new vehicles until all is gone; those
    // then fail, and an upload removes its own file.
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for('update')
    await tx
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(eq(vehicles.userId, userId))
      .for('update')
    const rows = await tx
      .select({ filename: documents.filename })
      .from(documents)
      .innerJoin(vehicles, eq(documents.vehicleId, vehicles.id))
      .where(eq(vehicles.userId, userId))
    await tx.delete(users).where(eq(users.id, userId))
    return rows.map((row) => row.filename)
  })
  await deleteStoredFiles(files)
  await (await useAppSession()).end()
}
