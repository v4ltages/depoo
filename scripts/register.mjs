// Creates an account, also when sign-up is closed:
//   npm run register company name@example.com "Company Ltd"
//   npm run register person name@example.com Mari Tamm
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { newPassword } from './new-password.mjs'
import { isUniqueViolation } from '../src/lib/db-errors'
import { registerSchema, toAccountColumns } from '../src/lib/schemas/auth'

const envFile = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)

const USAGE = `Give the type of account, an email and a name:
  npm run register company name@example.com "Company Ltd"
  npm run register person name@example.com Mari Tamm`

function fail(message) {
  console.error(message)
  process.exitCode = 1
}

/** The form's own error texts, for codes such as `validation.required`. */
function errorText(code) {
  const file = new URL('../src/locales/en.json', import.meta.url)
  const { validation } = JSON.parse(readFileSync(file, 'utf8'))
  return validation[code.replace('validation.', '')] ?? code
}

/** What the sign-up form would send, or null when the words do not fit. */
function readArguments([accountType, email, ...name]) {
  const isCompany = accountType === 'company'
  if (!isCompany && accountType !== 'person') return null
  if (isCompany ? name.length === 0 : name.length !== 2) return null
  return {
    accountType,
    email,
    companyName: isCompany ? name.join(' ') : '',
    firstName: isCompany ? '' : name[0],
    lastName: isCompany ? '' : name[1],
    vatNumber: '',
    password: newPassword(),
  }
}

async function register(data) {
  // These read the settings when loaded, so only after .env.
  const { db } = await import('../src/db/index')
  const { users } = await import('../src/db/schema')
  const { hashPassword } = await import('../src/lib/password.server')
  const { email, password } = data
  try {
    const [user] = await db
      .insert(users)
      .values({
        ...toAccountColumns(data),
        email,
        passwordHash: await hashPassword(password),
      })
      .returning({ name: users.displayName })
    console.log(`Created a ${data.accountType} account for ${email} (${user.name}). Password:

  ${password}

After signing in, choose a new one: account menu > Password and account.`)
  } catch (err) {
    if (isUniqueViolation(err)) return fail(errorText('validation.emailTaken'))
    // The full error holds the query and its values: show only the reason.
    const reason = err.cause ?? err
    fail(
      `Could not reach or change the database: ${reason.code ?? reason.message}`,
    )
  } finally {
    await db.$client.end().catch(() => {})
  }
}

const input = readArguments(process.argv.slice(2))
if (!input) fail(USAGE)
else if (!process.env.DATABASE_URL)
  fail('DATABASE_URL is not set. Is there a .env?')
else {
  const { data, error } = registerSchema.safeParse(input)
  if (error)
    for (const { path, message } of error.issues)
      fail(`${path.join('.')}: ${errorText(message)}`)
  else await register(data)
}
