import { useSyncExternalStore } from 'react'
import { toIsoDate } from './dates'
import { perMonth } from './deadlines'

/** Periods costs can be shown for; the first group counts back from today. */
export const RECENT_PERIODS = ['1m', '3m', '6m', '12m'] as const
export const CALENDAR_PERIODS = [
  'thisQuarter',
  'lastQuarter',
  'thisYear',
  'lastYear',
] as const
export const COST_PERIODS = [
  ...RECENT_PERIODS,
  ...CALENDAR_PERIODS,
  'all',
] as const
export type CostPeriod = (typeof COST_PERIODS)[number]

/** Dates as YYYY-MM-DD, both included; `to` is null when it has no end yet. */
interface CostRange {
  from: string
  to: string | null
}

/** The same day `months` earlier, or the last day of a shorter month. */
function monthsBefore(date: Date, months: number): Date {
  const first = new Date(date.getFullYear(), date.getMonth() - months, 1)
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0)
  first.setDate(Math.min(date.getDate(), lastDay.getDate()))
  return first
}

/** Null means all time. */
export function costRange(
  period: CostPeriod,
  today = new Date(),
): CostRange | null {
  const year = today.getFullYear()
  const quarter = Math.floor(today.getMonth() / 3) * 3
  const range = (from: Date, to: Date | null) => ({
    from: toIsoDate(from),
    to: to && toIsoDate(to),
  })
  switch (period) {
    case 'all':
      return null
    case 'thisQuarter':
      return range(new Date(year, quarter, 1), null)
    case 'lastQuarter':
      return range(new Date(year, quarter - 3, 1), new Date(year, quarter, 0))
    case 'thisYear':
      return range(new Date(year, 0, 1), null)
    case 'lastYear':
      return range(new Date(year - 1, 0, 1), new Date(year - 1, 11, 31))
    default:
      return range(monthsBefore(today, Number.parseInt(period, 10)), null)
  }
}

export function inRange(date: string, range: CostRange | null): boolean {
  if (!range) return true
  return date >= range.from && (range.to === null || date <= range.to)
}

const DAYS_PER_MONTH = 365.25 / 12
const time = (date: string) => Date.parse(`${date}T00:00:00Z`)

/**
 * What a regular payment comes to in a period, up to today. An estimate: it
 * assumes today's price for the whole period. `endsOn` stops it earlier.
 */
export function costInRange(
  amount: string | null,
  paidPer: string,
  endsOn: string | null,
  range: CostRange,
  today = toIsoDate(new Date()),
): number {
  const until = [range.to, endsOn, today]
    .filter((date): date is string => date !== null)
    .reduce((a, b) => (a < b ? a : b))
  const days = (time(until) - time(range.from)) / 864e5
  // Whole months come out whole: 30.9 days of a month is a month.
  const months = Math.max(0, Math.round((days / DAYS_PER_MONTH) * 10) / 10)
  return perMonth(amount, paidPer) * months
}

/* The chosen period is remembered on this device. */

const STORAGE_KEY = 'costPeriod'
const DEFAULT_PERIOD: CostPeriod = '12m'
const subscribers = new Set<() => void>()

function storedPeriod(): CostPeriod {
  const value = localStorage.getItem(STORAGE_KEY)
  return COST_PERIODS.find((period) => period === value) ?? DEFAULT_PERIOD
}

export function setCostPeriod(period: CostPeriod): void {
  localStorage.setItem(STORAGE_KEY, period)
  subscribers.forEach((notify) => notify())
}

export function useCostPeriod(): CostPeriod {
  return useSyncExternalStore(
    (notify) => {
      subscribers.add(notify)
      return () => subscribers.delete(notify)
    },
    storedPeriod,
    () => DEFAULT_PERIOD,
  )
}
