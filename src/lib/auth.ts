import type { z } from 'zod'
import { isUniqueViolation } from '#/lib/db-errors'
import { eq } from 'drizzle-orm'
import { db } from '#/db/index'
import { users } from '#/db/schema'
import type { loginSchema, registerSchema } from '#/lib/schemas/auth'
import { toAccountColumns } from '#/lib/schemas/auth'
import type { Limit } from '#/lib/rate-limit.server'

const MINUTE = 60_000

/** Failed logins allowed before a pause; a correct password is not counted. */
function loginLimits(email: string, address: string | null): Limit[] {
  const windowMs = 15 * MINUTE
  return [
    { key: `login:${email}:${address}`, max: 10, windowMs },
    // Guesses spread over many addresses.
    { key: `login:${email}`, max: 100, windowMs },
    // One address trying many accounts.
    ...(address ? [{ key: `login-from:${address}`, max: 50, windowMs }] : []),
  ]
}

export async function loginFn(data: z.output<typeof loginSchema>) {
  const { useAppSession } = await import('#/lib/session.server')
  const { clientAddress, returnAttempt, takeAttempt } =
    await import('#/lib/rate-limit.server')
  const { checkPassword } = await import('#/lib/password.server')
  const { email, password } = data

  const limits = loginLimits(email, clientAddress())
  if (!takeAttempt(limits)) throw new Error('validation.tooManyLogins')

  const user = await db.query.users.findFirst({
    where: eq(users.email, email),
  })

  const passwordMatches = await checkPassword(password, user?.passwordHash)
  if (!user || !passwordMatches) throw new Error('validation.badCredentials')

  returnAttempt(limits)
  const session = await useAppSession()
  await session.start(user.id)
  const { resolveLang } = await import('#/lib/lang.server')
  await db
    .update(users)
    .set({ language: resolveLang() })
    .where(eq(users.id, user.id))

  return { success: true }
}

export async function registerFn(data: z.output<typeof registerSchema>) {
  const { useAppSession } = await import('#/lib/session.server')
  const { clientAddress, takeAttempt } = await import('#/lib/rate-limit.server')
  const { hashPassword } = await import('#/lib/password.server')
  const { isRegistrationOpen } = await import('#/lib/registration.server')
  const { resolveLang } = await import('#/lib/lang.server')
  const { sendConfirmation } = await import('#/lib/account-email.server')
  const { email, password } = data
  const account = toAccountColumns(data)

  if (!isRegistrationOpen()) throw new Error('validation.registrationClosed')
  const limit = {
    key: `register:${clientAddress()}`,
    max: 10,
    windowMs: 60 * MINUTE,
  }
  if (!takeAttempt([limit])) throw new Error('validation.tooManyAccounts')

  const passwordHash = await hashPassword(password)

  // The unique index on email is the real guard: a pre-check would race
  // with a concurrent signup, so rely on the constraint and map its error.
  let user: { id: string }
  try {
    const [created] = await db
      .insert(users)
      .values({ ...account, email, passwordHash, language: resolveLang() })
      .returning({ id: users.id })
    user = created
  } catch (err) {
    if (isUniqueViolation(err)) throw new Error('validation.emailTaken')
    throw err
  }

  const session = await useAppSession()
  await session.start(user.id)
  sendConfirmation({ id: user.id, email, passwordHash })

  return { success: true }
}

export async function logoutFn() {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  await session.end()
}

export async function getCurrentUserFn() {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  if (!session.data.userId) return null

  const user = await db.query.users.findFirst({
    where: eq(users.id, session.data.userId),
    columns: {
      id: true,
      email: true,
      accountType: true,
      companyName: true,
      vatNumber: true,
      firstName: true,
      lastName: true,
      displayName: true,
      distanceUnit: true,
      emailVerifiedAt: true,
      deadlineNoticeDays: true,
      createdAt: true,
    },
  })

  if (!user) return null

  return {
    ...user,
    name: user.displayName,
    accountType:
      user.accountType === 'person'
        ? ('person' as const)
        : ('company' as const),
    distanceUnit:
      user.distanceUnit === 'mi' ? ('mi' as const) : ('km' as const),
  }
}
