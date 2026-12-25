/** Errors the app raises itself, worded for the person using it. */
const OWN_MESSAGE =
  /^(validation\.\w+|Not found|Not authenticated|File is (empty|larger than the \d+ MB limit))$/

/** What a failed check of the input looks like: a list of issues as JSON. */
function isIssueList(message: string): boolean {
  if (!message.startsWith('[')) return false
  try {
    const issues: unknown = JSON.parse(message)
    return (
      Array.isArray(issues) &&
      issues.every(
        (issue: unknown) =>
          typeof issue === 'object' &&
          issue !== null &&
          'path' in issue &&
          'message' in issue,
      )
    )
  } catch {
    return false
  }
}

/** False for anything that may show queries, values or settings. */
export function isPublicError(err: unknown): boolean {
  return (
    err instanceof Error &&
    (OWN_MESSAGE.test(err.message) || isIssueList(err.message))
  )
}

/** For the server log: a database error without the values people entered. */
export function describeError(err: unknown): unknown {
  if (!(err instanceof Error) || !('query' in err)) return err
  const cause = err.cause as { code?: string; message?: string } | undefined
  return `Query failed (${cause?.code ?? 'no code'}): ${cause?.message ?? ''}`
}
