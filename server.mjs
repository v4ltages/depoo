// Runs the production build: npm run build, then npm start.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { serve } from 'srvx'
import { limitRequestBody } from 'srvx/body-limit'
import { staticMiddleware } from 'srvx/static'

const path = (name) => fileURLToPath(new URL(name, import.meta.url))

// Settings already in the environment win over .env.
if (existsSync(path('.env'))) process.loadEnvFile(path('.env'))
process.env.NODE_ENV = 'production'

const { env } = process
const mailOn = Boolean(env.SMTP_HOST?.trim())
const problems = [
  !existsSync(path('dist/server/server.js')) &&
    'There is no build yet. Run: npm run build',
  !env.DATABASE_URL && 'DATABASE_URL is not set.',
  (env.SESSION_SECRET ?? '').length < 32 &&
    'SESSION_SECRET must be at least 32 characters. Make one with: openssl rand -base64 32',
  Buffer.from(env.STORAGE_ENCRYPTION_KEY ?? '', 'base64').length !== 32 &&
    'STORAGE_ENCRYPTION_KEY must be 32 random bytes. Make one with: openssl rand -base64 32',
  mailOn &&
    !/^https?:\/\//.test(env.APP_URL ?? '') &&
    'APP_URL must be the address of this Depoo, for links in emails, e.g. https://depoo.example.com',
  env.PRIVACY_URL?.trim() &&
    !/^https?:\/\//i.test(env.PRIVACY_URL.trim()) &&
    'PRIVACY_URL must be a full address, e.g. https://example.com/privacy',
  ...['SMTP_USER', 'SMTP_PASSWORD', 'MAIL_FROM'].map(
    (name) => mailOn && !env[name]?.trim() && `${name} is not set.`,
  ),
].filter(Boolean)
if (problems.length > 0) {
  console.error(['Depoo cannot start:', ...problems].join('\n- '))
  process.exit(1)
}

const { default: app, startReminders } = await import('./dist/server/server.js')

const dir = path('dist/client')
const files = staticMiddleware({ dir })
// File names in /assets change with their content, so browsers can keep them.
const assets = staticMiddleware({ dir, maxAge: 31_536_000, immutable: true })

// Slightly above the limit in src/start.ts, which answers with a clear error.
const MAX_BODY = 26 * 1024 * 1024

const TEXT_FILES = ['/LICENSE', '/BRANDING.md', '/third-party-licenses.md']

async function serveFile(request, next) {
  const { pathname } = new URL(request.url)
  if (pathname.startsWith('/assets/')) return assets(request, next)
  const response = await files(request, next)
  // srvx does not know this file type.
  if (pathname === '/manifest.webmanifest' && response.ok)
    response.headers.set('Content-Type', 'application/manifest+json')
  // As plain text, browsers show it instead of downloading it.
  if (TEXT_FILES.includes(pathname) && response.ok)
    response.headers.set('Content-Type', 'text/plain; charset=utf-8')
  return response
}

const server = serve({
  port: Number(env.PORT ?? 3000),
  // Only this computer, for a reverse proxy in front. See the README.
  hostname: env.HOST ?? '127.0.0.1',
  middleware: [serveFile],
  fetch: (request) => app.fetch(limitRequestBody(request, MAX_BODY)),
})

// Once stopped and the last answer is sent, exit right away. Idle database
// connections would otherwise keep the process open for a while.
server.node?.server?.once('close', () => process.exit(0))

// Emails about deadlines, when email is set up.
startReminders()
