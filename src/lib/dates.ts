import { useTranslation } from 'react-i18next'
import type { DistanceUnit } from '#/lib/auth-context'

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}/
const MS_PER_DAY = 1000 * 60 * 60 * 24

/** A date as YYYY-MM-DD in local time (toISOString would use UTC). */
export function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayIso(): string {
  return toIsoDate(new Date())
}

export function getLocale(lang: string): string {
  return lang.toLowerCase().startsWith('et') ? 'et-EE' : 'en-GB'
}

export function useLocale(): string {
  const { i18n } = useTranslation()
  return getLocale(i18n.language)
}

function parseDate(value: string): Date {
  if (DATE_ONLY_RE.test(value)) {
    const [year, month, day] = value.slice(0, 10).split('-').map(Number)
    return new Date(year, month - 1, day)
  }
  return new Date(value)
}

export function formatDate(
  value: string | null | undefined,
  locale: string,
): string {
  if (!value) return '-'
  const date = parseDate(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleDateString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

export function formatMoney(
  value: string | null | undefined,
  locale: string,
): string {
  if (!value) return '-'
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '-'
  // Whole euros stay short; cents always show two digits (120.50, not 120.5).
  const digits = Number.isInteger(amount) ? 0 : 2
  return `${amount.toLocaleString(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} €`
}

export function daysUntil(value: string | null | undefined): number | null {
  if (!value) return null
  const target = parseDate(value)
  if (Number.isNaN(target.getTime())) return null

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((target.getTime() - today.getTime()) / MS_PER_DAY)
}

export const KM_PER_MILE = 1.609344

export function formatDistance(
  km: number | null | undefined,
  locale: string,
  unit: DistanceUnit,
): string {
  if (km === null || km === undefined) return '-'
  const value = unit === 'mi' ? km / KM_PER_MILE : km
  return `${Math.round(value).toLocaleString(locale)} ${unit}`
}

export function kmToDistanceInput(
  km: number | null | undefined,
  unit: DistanceUnit,
): string {
  if (km === null || km === undefined) return ''
  return unit === 'mi' ? String(Math.round(km / KM_PER_MILE)) : String(km)
}

export function distanceInputToKm(
  input: string,
  unit: DistanceUnit,
  /** Stored value the input started from: kept exactly when unchanged. */
  original?: number | null,
): string | null {
  const value = input.trim()
  if (value === '') return null
  if (original != null && value === kmToDistanceInput(original, unit))
    return String(original)
  if (unit === 'mi') return String(Math.round(Number(value) * KM_PER_MILE))
  return value
}
