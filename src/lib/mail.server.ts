import nodemailer from 'nodemailer'
import type { EmailContent } from '#/lib/email-template'
import { renderEmail } from '#/lib/email-template'

/** Without SMTP_HOST, email is off and nothing in the app offers it. */
export function isMailEnabled(): boolean {
  return Boolean(process.env.SMTP_HOST?.trim())
}

function required(name: string): string {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`${name} must be set to send email`)
  return value
}

/**
 * An address in this Depoo for use in emails. Never taken from the request:
 * a made-up Host header would send people's reset links to someone else.
 */
export function appUrl(path = '/'): string {
  return new URL(path, required('APP_URL')).href
}

/** Resolves once the mail server has accepted the message. */
export async function sendMail(
  to: string,
  subject: string,
  content: EmailContent,
): Promise<void> {
  const port = Number(process.env.SMTP_PORT?.trim() || 465)
  const transport = nodemailer.createTransport({
    host: required('SMTP_HOST'),
    port,
    secure: port === 465,
    // Any other port has to switch to TLS before the password is sent.
    requireTLS: true,
    auth: { user: required('SMTP_USER'), pass: required('SMTP_PASSWORD') },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  })
  await transport.sendMail({
    from: required('MAIL_FROM'),
    // As an object: an address is never read as a list of several.
    to: { name: '', address: to },
    subject,
    ...renderEmail(content),
    // Keeps out-of-office replies away.
    headers: { 'Auto-Submitted': 'auto-generated' },
    disableFileAccess: true,
    disableUrlAccess: true,
  })
}

/**
 * Sends without making anyone wait, so a slow mail server never holds up a
 * page and the answer takes equally long whether or not an account exists.
 */
export function sendInBackground(work: () => Promise<void>): void {
  work().catch((err: unknown) => {
    const { code, message } = err as Error & { code?: string }
    console.error(`[mail] Could not send: ${code ?? ''} ${message}`)
  })
}
