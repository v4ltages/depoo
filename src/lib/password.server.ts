import bcrypt from 'bcrypt'

const COST = 12

/** Hash of a thrown-away password: unknown emails take as long to check. */
const DUMMY_HASH =
  '$2b$12$XpfKHLWHH.0ufH3plO5jxutLbEEbJJp4nCTC0snuUhvLa4PGOaGM2'

// Hashing is slow on purpose. A few at a time, so a flood of logins cannot
// take over the server; past the queue, people are asked to try again.
const MAX_RUNNING = 2
const MAX_WAITING = 40
let running = 0
const waiting: Array<() => void> = []

async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (running < MAX_RUNNING) running++
  else {
    if (waiting.length >= MAX_WAITING) throw new Error('validation.busy')
    // The one that finishes hands over its place.
    await new Promise<void>((resolve) => waiting.push(resolve))
  }
  try {
    return await work()
  } finally {
    const next = waiting.shift()
    if (next) next()
    else running--
  }
}

export function hashPassword(password: string): Promise<string> {
  return inTurn(() => bcrypt.hash(password, COST))
}

/** Pass undefined for an unknown account: false, after the same work. */
export async function checkPassword(
  password: string,
  hash: string | undefined,
): Promise<boolean> {
  const matches = await inTurn(() =>
    bcrypt.compare(password, hash ?? DUMMY_HASH),
  )
  return matches && hash !== undefined
}
