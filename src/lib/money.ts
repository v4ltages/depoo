/** Amounts can be typed as 1234.50, 1234,50 or 1 234,50; stored with a dot. */
export function normalizeMoney(value: string): string {
  return value.replace(/\s/g, '').replace(',', '.')
}

/** A stored amount as it is typed in the user's language: 450,00 in Estonian. */
export function moneyToInput(
  value: string | null | undefined,
  locale: string,
): string {
  if (!value) return ''
  return locale.startsWith('et') ? value.replace('.', ',') : value
}
