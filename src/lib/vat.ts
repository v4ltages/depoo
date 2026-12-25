/**
 * What follows the country code. Source: the EU's VIES number formats.
 * Other countries are only checked for letters, digits and length.
 */
const EU_FORMATS: Record<string, RegExp> = {
  AT: /^U\d{8}$/,
  BE: /^[01]\d{9}$/,
  BG: /^\d{9,10}$/,
  CY: /^\d{8}[A-Z]$/,
  CZ: /^\d{8,10}$/,
  DE: /^\d{9}$/,
  DK: /^\d{8}$/,
  EE: /^\d{9}$/,
  EL: /^\d{9}$/,
  ES: /^[A-Z0-9]\d{7}[A-Z0-9]$/,
  FI: /^\d{8}$/,
  FR: /^[A-Z0-9]{2}\d{9}$/,
  HR: /^\d{11}$/,
  HU: /^\d{8}$/,
  IE: /^(\d{7}[A-Z]{1,2}|\d[A-Z0-9+*]\d{5}[A-Z])$/,
  IT: /^\d{11}$/,
  LT: /^(\d{9}|\d{12})$/,
  LU: /^\d{8}$/,
  LV: /^\d{11}$/,
  MT: /^\d{8}$/,
  NL: /^[A-Z0-9+*]{12}$/,
  PL: /^\d{10}$/,
  PT: /^\d{9}$/,
  RO: /^\d{2,10}$/,
  SE: /^\d{12}$/,
  SI: /^\d{8}$/,
  SK: /^\d{10}$/,
}

/** "ee 123 456 789" → "EE123456789". Greek numbers start with EL, not GR. */
export function normalizeVat(value: string): string {
  return value
    .toUpperCase()
    .replace(/[\s./-]/g, '')
    .replace(/^GR/, 'EL')
}

/** Checks the form only, not whether the number is registered. */
export function isVatNumber(normalized: string): boolean {
  const country = normalized.slice(0, 2)
  const rest = normalized.slice(2)
  const format = Object.hasOwn(EU_FORMATS, country) && EU_FORMATS[country]
  return format
    ? format.test(rest)
    : /^[A-Z]{2}$/.test(country) && /^[A-Z0-9]{2,14}$/.test(rest)
}
