import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  deleteCookie,
  getCookie,
  getRequest,
  getRequestHeader,
  setCookie,
} from '@tanstack/react-start/server'
import { and, eq, gt, lte, ne } from 'drizzle-orm'
import { db } from '#/db/index'
import { sessions } from '#/db/schema'
import { deviceName } from '#/lib/device'

const COOKIE_NAME = 'fleet_session'
const MAX_AGE = 60 * 60 * 24 * 7
/** How exact "last used" is, to not write to the database on every request. */
const USED_EVERY = 60 * 60 * 1000
const MIN_SECRET_LENGTH = 32
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

const cookieOptions = {
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  httpOnly: true,
  path: '/',
}

export function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET ?? ''
  if (secret.length < MIN_SECRET_LENGTH)
    throw new Error(
      `SESSION_SECRET must be at least ${MIN_SECRET_LENGTH} characters ` +
        '(generate one with: openssl rand -base64 32)',
    )
  return secret
}

function sign(id: string): string {
  return createHmac('sha256', sessionSecret()).update(id).digest('base64url')
}

/** The cookie is `<session id>.<signature>`: made-up ones never reach the database. */
function readCookie(): string | null {
  const [id, signature, ...rest] = (getCookie(COOKIE_NAME) ?? '').split('.')
  if (!UUID.test(id) || !signature || rest.length > 0) return null
  const expected = Buffer.from(sign(id))
  const received = Buffer.from(signature)
  return expected.length === received.length &&
    timingSafeEqual(expected, received)
    ? id
    : null
}

interface Current {
  id?: string
  userId?: string
}

async function findCurrent(): Promise<Current> {
  const id = readCookie()
  if (!id) return {}
  const session = await db.query.sessions.findFirst({
    where: and(eq(sessions.id, id), gt(sessions.expiresAt, new Date())),
    columns: { id: true, userId: true, lastUsedAt: true },
  })
  if (!session) return {}
  if (Date.now() - (session.lastUsedAt?.getTime() ?? 0) > USED_EVERY)
    await db.update(sessions).set(usedNow()).where(eq(sessions.id, session.id))
  return { id: session.id, userId: session.userId }
}

const usedNow = () => ({
  device: deviceName(getRequestHeader('user-agent')),
  lastUsedAt: new Date(),
})

// One page asks several times who is signed in; look it up once per request.
const perRequest = new WeakMap<Request, Promise<Current>>()

export async function useAppSession() {
  const request = getRequest()
  let lookup = perRequest.get(request)
  if (!lookup) {
    lookup = findCurrent()
    perRequest.set(request, lookup)
  }
  let current = await lookup
  const setCurrent = (next: Current) => {
    current = next
    perRequest.set(request, Promise.resolve(next))
  }

  return {
    get data(): Current {
      return { ...current }
    },
    /** Signs this browser in, replacing whoever was signed in here. */
    async start(userId: string) {
      const expiresAt = new Date(Date.now() + MAX_AGE * 1000)
      if (current.id)
        await db.delete(sessions).where(eq(sessions.id, current.id))
      await db.delete(sessions).where(lte(sessions.expiresAt, new Date()))
      const [{ id }] = await db
        .insert(sessions)
        .values({ userId, expiresAt, ...usedNow() })
        .returning({ id: sessions.id })
      setCookie(COOKIE_NAME, `${id}.${sign(id)}`, {
        ...cookieOptions,
        maxAge: MAX_AGE,
      })
      setCurrent({ id, userId })
    },
    /** Signs this browser out; a copy of its cookie stops working too. */
    async end() {
      if (current.id)
        await db.delete(sessions).where(eq(sessions.id, current.id))
      deleteCookie(COOKIE_NAME, cookieOptions)
      setCurrent({})
    },
    /** Which sessions to delete to sign out the account's other devices. */
    others() {
      const { id, userId } = current
      if (!id || !userId) throw new Error('Not authenticated')
      return and(eq(sessions.userId, userId), ne(sessions.id, id))
    },
  }
}
