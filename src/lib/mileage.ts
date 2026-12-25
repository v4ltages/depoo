/** Whether a new reading looks like a typo next to the current one. */
export function mileageJump(
  current: number | null,
  next: number | null,
): 'lower' | 'higher' | null {
  if (current === null || next === null) return null
  if (next < current) return 'lower'
  return current > 0 && next > current * 2 ? 'higher' : null
}
