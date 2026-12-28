type Translate = (key: string) => string

interface ZodIssueLike {
  message: string
  code?: string
  minimum?: number | bigint
  maximum?: number | bigint
  format?: string
}

const KEY_PREFIX = 'validation.'

/** Plain errors of the server, in words for the person using it. */
const SERVER_ERRORS = new Map([
  ['Not found', 'validation.notFound'],
  ['Not authenticated', 'validation.signedOut'],
])

function isIssueLike(value: unknown): value is ZodIssueLike {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ZodIssueLike).message === 'string'
  )
}

function* iterate(errors: unknown): Generator<unknown> {
  if (Array.isArray(errors)) {
    for (const entry of errors) yield* iterate(entry)
    return
  }
  yield errors
}

function issueKey(issue: ZodIssueLike): string {
  if (issue.message.startsWith(KEY_PREFIX)) return issue.message
  const code = issue.code && issue.code.length > 0 ? issue.code : 'invalid'
  return `${KEY_PREFIX}${code}`
}

function issueMessage(issue: unknown, t: Translate): string {
  if (typeof issue === 'string') return issue
  if (!isIssueLike(issue)) return t(`${KEY_PREFIX}invalid`)
  const key = issueKey(issue)
  const translated = t(key)
  return translated === key ? issue.message : translated
}

export function fieldErrorMessage(
  errors: readonly unknown[] | undefined | null,
  t: Translate,
): string | undefined {
  if (!errors || errors.length === 0) return undefined
  for (const entry of iterate(errors)) {
    if (typeof entry === 'string' && entry.length > 0) return entry
    if (isIssueLike(entry)) return issueMessage(entry, t)
  }
  return undefined
}

export function serverErrorMessage(
  err: unknown,
  t: Translate,
): string | undefined {
  if (!(err instanceof Error) || err.message.length === 0) return undefined
  const raw = SERVER_ERRORS.get(err.message) ?? err.message
  // A database error would show the query and its values.
  if (raw.startsWith('Failed query')) return undefined
  if (raw.startsWith(KEY_PREFIX)) {
    const translated = t(raw)
    if (translated !== raw) return translated
    return raw
  }
  if (raw.startsWith('[') || raw.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(raw)
      for (const entry of iterate(parsed)) {
        if (isIssueLike(entry)) return issueMessage(entry, t)
      }
    } catch {
      // not a serialized issue list
    }
  }
  return raw
}
