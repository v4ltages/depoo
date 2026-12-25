import { isNotFound, isRedirect } from '@tanstack/react-router'
import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from '@tanstack/react-start'
import { describeError, isPublicError } from '#/lib/public-error'

// Uploads are 10 MB files sent as text (+ a third); imports can be larger.
const MAX_BODY = 25 * 1024 * 1024
/** Signed out there is only login and sign-up. */
const MAX_BODY_SIGNED_OUT = 64 * 1024

const securityHeaders = createMiddleware().server(async ({ next }) => {
  const result = await next()
  const { headers } = result.response
  // Our own pages may frame the app: the PDF preview does.
  headers.set('X-Frame-Options', 'SAMEORIGIN')
  if (!headers.has('Content-Security-Policy'))
    headers.set('Content-Security-Policy', "frame-ancestors 'self'")
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'same-origin')
  // Nothing stays readable after signing out, e.g. with the Back button.
  headers.set('Cache-Control', 'private, no-store')
  return result
})

const bodyLimit = createMiddleware().server(async ({ next, request }) => {
  if (request.method === 'GET' || request.method === 'HEAD') return next()
  const { useAppSession } = await import('#/lib/session.server')
  // With the database down the request itself reports the problem.
  const session = await useAppSession().catch(() => null)
  const signedIn = Boolean(session?.data.userId)
  const max = signedIn ? MAX_BODY : MAX_BODY_SIGNED_OUT
  const length = request.headers.get('content-length')
  // Browsers always send the length. Without one it could be any size.
  if (length === null && request.body && !signedIn)
    return new Response('Length required', { status: 411 })
  if (Number(length) > max)
    return new Response('Request too large', { status: 413 })
  return next()
})

// Start adds this by itself only while there is no src/start.ts. Without it,
// other sites could act for whoever is signed in: do not remove.
const csrf = createCsrfMiddleware({
  filter: ({ handlerType }) => handlerType === 'serverFn',
})

/** Unexpected errors go to the server log, not to the browser. */
const hideInternalErrors = createMiddleware({ type: 'function' }).server(
  async ({ next }) => {
    try {
      return await next()
    } catch (err) {
      if (err instanceof Response || isRedirect(err) || isNotFound(err))
        throw err
      if (isPublicError(err)) throw err
      console.error('[server]', describeError(err))
      throw new Error('validation.serverError')
    }
  },
)

export const startInstance = createStart(() => ({
  requestMiddleware: [securityHeaders, csrf, bodyLimit],
  functionMiddleware: [hideInternalErrors],
}))
