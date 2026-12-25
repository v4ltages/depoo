/** Whether a query failed on a unique constraint (optionally a named one). */
export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  for (
    let e: unknown = err;
    e && typeof e === 'object';
    e = (e as { cause?: unknown }).cause
  ) {
    const pg = e as {
      code?: unknown
      constraint?: unknown
      constraint_name?: unknown
    }
    if (pg.code === '23505')
      return (
        constraint === undefined ||
        (pg.constraint ?? pg.constraint_name) === constraint
      )
  }
  return false
}
