// Sends a test message with the email settings in .env:
//   npm run test-email name@example.com
// Without an email it goes to SMTP_USER, your own mailbox.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { sendTestEmail } from '../src/lib/emails.server'
import { isMailEnabled } from '../src/lib/mail.server'

const envFile = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)

function fail(message: string) {
  console.error(message)
  process.exitCode = 1
}

const args = process.argv.slice(2)
const to = args[0]?.trim() || process.env.SMTP_USER?.trim() || ''
if (!isMailEnabled()) fail('SMTP_HOST is not set, so email is off.')
else if (args.length > 1)
  fail('Give one email: npm run test-email name@example.com')
else {
  try {
    await sendTestEmail(to, 'en')
    console.log('The mail server accepted the message. Check the inbox.')
  } catch (err) {
    const { code, message } = err as Error & { code?: string }
    fail(`Could not send: ${code ? `${code}: ` : ''}${message}`)
  }
}
