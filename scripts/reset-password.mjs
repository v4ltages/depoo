// Gives an account a new password, for people who forgot theirs:
//   npm run reset-password name@example.com
// Without an email it lists the accounts.
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import bcrypt from 'bcrypt'
import pg from 'pg'
import { newPassword } from './new-password.mjs'

const envFile = fileURLToPath(new URL('../.env', import.meta.url))
if (existsSync(envFile)) process.loadEnvFile(envFile)

function fail(message) {
  console.error(message)
  process.exitCode = 1
}

async function listAccounts(db) {
  const { rows } = await db.query(
    'select email, display_name from users order by email',
  )
  if (rows.length === 0) return console.log('There are no accounts yet.')
  console.log('Accounts:')
  for (const row of rows) console.log(`  ${row.email}  (${row.display_name})`)
  console.log('\nRun: npm run reset-password name@example.com')
}

async function reset(db, email) {
  const password = newPassword()
  const hash = await bcrypt.hash(password, 12)
  await db.query('begin')
  const { rows } = await db.query(
    'update users set password_hash = $1 where email = $2 returning id, display_name',
    [hash, email],
  )
  if (rows.length === 0) {
    await db.query('rollback')
    fail(`There is no account with the email ${email}.\n`)
    return listAccounts(db)
  }
  await db.query('delete from sessions where user_id = $1', [rows[0].id])
  await db.query('commit')
  console.log(`New password for ${email} (${rows[0].display_name}):

  ${password}

The old password no longer works, and all devices are signed out.
After signing in, choose a new one: account menu > Password and account.
If login is paused after too many tries, wait 15 minutes or restart Depoo.`)
}

const args = process.argv.slice(2)
if (!process.env.DATABASE_URL) fail('DATABASE_URL is not set. Is there a .env?')
else if (args.length > 1)
  fail('Give one email: npm run reset-password name@example.com')
else {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL })
  try {
    await db.connect()
    const email = args[0]?.trim().toLowerCase()
    await (email ? reset(db, email) : listAccounts(db))
  } catch (err) {
    // The connection address holds the password: show only the reason.
    fail(`Could not reach or change the database: ${err.code ?? err.message}`)
  } finally {
    await db.end().catch(() => {})
  }
}
