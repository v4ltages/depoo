import { getRequestHeader, getRequestIP } from '@tanstack/react-start/server'

/**
 * Counts attempts in memory: enough for one server, and a restart clears it.
 * With several servers each keeps its own count.
 */
const buckets = new Map<string, { count: number; resetsAt: number }>()
const MAX_BUCKETS = 10_000

function makeRoom(now: number) {
  if (buckets.size < MAX_BUCKETS) return
  for (const [key, bucket] of buckets)
    if (bucket.resetsAt <= now) buckets.delete(key)
  // Still full: drop the oldest, so memory stays bounded.
  for (const key of buckets.keys()) {
    if (buckets.size < MAX_BUCKETS) break
    buckets.delete(key)
  }
}

export interface Limit {
  key: string
  max: number
  windowMs: number
}

/**
 * Takes one attempt from every limit, or none and returns false when any is
 * used up. Taken before the work starts, so parallel requests count too.
 */
export function takeAttempt(limits: Limit[]): boolean {
  const now = Date.now()
  const open = (key: string) => {
    const bucket = buckets.get(key)
    return bucket && bucket.resetsAt > now ? bucket : null
  }
  if (limits.some(({ key, max }) => (open(key)?.count ?? 0) >= max))
    return false
  for (const { key, windowMs } of limits) {
    const bucket = open(key)
    if (bucket) bucket.count++
    else {
      buckets.delete(key)
      makeRoom(now)
      buckets.set(key, { count: 1, resetsAt: now + windowMs })
    }
  }
  return true
}

/** Gives an attempt back, e.g. after a correct password. */
export function returnAttempt(limits: Limit[]): void {
  for (const { key } of limits) {
    const bucket = buckets.get(key)
    if (bucket && bucket.count > 0) bucket.count--
  }
}

let warned = false

/**
 * The visitor's address, or null when unknown. X-Forwarded-For is only
 * believed with TRUST_PROXY=true: without a proxy anyone can make it up. The
 * last entry is the one our own proxy added.
 */
export function clientAddress(): string | null {
  const forwarded = getRequestHeader('x-forwarded-for')
  if (process.env.TRUST_PROXY === 'true') {
    const last = forwarded?.split(',').at(-1)?.trim()
    if (last) return last
  } else if (forwarded && !warned) {
    warned = true
    console.warn(
      '[auth] Requests come through a proxy. Set TRUST_PROXY=true, or all ' +
        'visitors share one login limit.',
    )
  }
  return getRequestIP() ?? null
}
