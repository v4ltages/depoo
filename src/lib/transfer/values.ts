import { COUNTRY_CODES, PLATE_CODES, getCountryName } from '#/lib/countries'
import { KM_PER_MILE, toIsoDate } from '#/lib/dates'
import { PAYMENT_PERIODS, VEHICLE_TYPES } from '#/lib/deadlines'
import { ISSUE_SEVERITIES, ISSUE_STATUSES } from '#/lib/issue-types'
import type { DistanceUnit } from '#/lib/auth-context'
import { inAllLanguages, normalizeHeading } from './fields'
import type { FieldType } from './fields'

export type Cell = string | number | boolean | Date | null

/** Which part of 03/04/2027 is the day. Decided per column. */
type DateOrder = 'dmy' | 'mdy'

interface ReadOptions {
  dateOrder: DateOrder
  unit: DistanceUnit
}

export function cellText(cell: Cell | undefined): string {
  if (cell === null || cell === undefined) return ''
  if (cell instanceof Date) return cell.toISOString().slice(0, 10)
  return String(cell).trim()
}

function isoDate(year: number, month: number, day: number): string | null {
  const full = year < 100 ? 2000 + year : year
  const date = new Date(full, month - 1, day)
  if (date.getMonth() !== month - 1 || date.getDate() !== day) return null
  if (full < 1950 || full > 2099) return null
  return toIsoDate(date)
}

const DATE_PARTS = /^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})\.?(?:[ T].*)?$/

function readDate(cell: Cell, order: DateOrder): string | null {
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return null
    return isoDate(
      cell.getUTCFullYear(),
      cell.getUTCMonth() + 1,
      cell.getUTCDate(),
    )
  }
  // A date cell without a date format is Excel's count of days since 1900.
  if (typeof cell === 'number') {
    if (cell < 18264 || cell > 73050) return null
    const date = new Date(Date.UTC(1899, 11, 30) + Math.floor(cell) * 864e5)
    return date.toISOString().slice(0, 10)
  }
  const text = cellText(cell)
  const iso = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T].*)?$/.exec(text)
  if (iso) return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]))
  const parts = DATE_PARTS.exec(text)
  if (!parts) return null
  const [first, second, year] = parts.slice(1).map(Number)
  return order === 'mdy'
    ? isoDate(year, first, second)
    : isoDate(year, second, first)
}

/** 03/25/2027 anywhere in a column means the month comes first. */
export function detectDateOrder(cells: Cell[]): DateOrder {
  return cells.some((cell) => {
    const parts = DATE_PARTS.exec(cellText(cell))
    return parts && Number(parts[2]) > 12 && Number(parts[1]) <= 12
  })
    ? 'mdy'
    : 'dmy'
}

/** Reads 1 234,56 €, 1,234.56, 412.000 km and plain numbers. */
function readNumber(cell: Cell): number | null {
  if (typeof cell === 'number') return Number.isFinite(cell) ? cell : null
  if (typeof cell !== 'string') return null
  const text = cell
    .replace(/(eur|euro|€|km|mi|miles)\.?(\s*\/.*)?$/i, '')
    .replace(/^(eur|€)/i, '')
    .replace(/[\s'’]/g, '')
  if (!/^-?\d[\d.,]*$/.test(text)) return null
  const last = Math.max(text.lastIndexOf('.'), text.lastIndexOf(','))
  if (last === -1) return Number(text)
  const both = text.includes('.') && text.includes(',')
  const separator = text.charAt(last)
  const repeated = text.split(separator).length > 2
  const decimals = text.length - last - 1
  // One kind of separator before exactly three digits groups thousands.
  const grouping = repeated || (!both && decimals === 3 && !/^-?0/.test(text))
  const whole = text.slice(0, last).replace(/[.,]/g, '')
  const rest = text.slice(last + 1)
  return Number(grouping ? text.replace(/[.,]/g, '') : `${whole}.${rest}`)
}

type Words = ReadonlyMap<string, string>

function words(
  values: readonly string[],
  label: (value: string) => string,
  extra: Record<string, string[]> = {},
): Words {
  return new Map(
    values.flatMap((value) =>
      [
        normalizeHeading(value),
        ...inAllLanguages(label(value)),
        ...(Object.hasOwn(extra, value) ? extra[value] : []),
      ].map((word): [string, string] => [word, value]),
    ),
  )
}

let cache: Partial<Record<FieldType, Words>> | undefined
function dictionaries() {
  cache ??= {
    period: words(PAYMENT_PERIODS, (value) => `transfer.periods.${value}`, {
      year: ['yearly', 'annual', 'annually', 'a', 'aastas', 'aastane'],
      quarter: ['quarterly', 'kvartalis', 'q'],
      month: ['monthly', 'kuus', 'm', 'kk'],
    }),
    vehicleType: words(VEHICLE_TYPES, (value) => `vehicleForm.types.${value}`, {
      car: ['passenger car', 'soiduauto', 'm1', 'suv', 'maastur'],
      van: ['kaubik', 'n1', 'light commercial', 'vaikebuss', 'minivan'],
      truck: ['lorry', 'veok', 'veoauto', 'n2', 'n3', 'hgv', 'sadulveok'],
      bus: ['coach', 'buss', 'm2', 'm3'],
      trailer: [
        'semi trailer',
        'semitrailer',
        'poolhaagis',
        'kerghaagis',
        'jarelhaagis',
        'taishaagis',
        'o1',
        'o2',
        'o3',
        'o4',
      ],
    }),
    severity: words(ISSUE_SEVERITIES, (value) => `issues.severities.${value}`),
    status: words(ISSUE_STATUSES, (value) => `issues.statuses.${value}`, {
      resolved: ['closed', 'done', 'fixed', 'suletud', 'korras', 'tehtud'],
      in_progress: ['in service', 'hoolduses', 'remondis'],
      open: ['new', 'uus', 'lahtine'],
      // Wording of earlier Estonian exports.
      dismissed: ['lukati tagasi'],
    }),
    yesNo: new Map([
      ...['yes', 'y', 'true', '1', 'x', 'jah', 'j', 'ja'].map(
        (word): [string, string] => [word, 'yes'],
      ),
      ...['no', 'n', 'false', '0', 'ei', 'e'].map((word): [string, string] => [
        word,
        'no',
      ]),
    ]),
    country: new Map(
      COUNTRY_CODES.flatMap((code) =>
        [
          code,
          PLATE_CODES[code] ?? code,
          getCountryName(code, 'en'),
          getCountryName(code, 'et'),
          getCountryName(code, code),
        ].map((word): [string, string] => [normalizeHeading(word), code]),
      ),
    ),
  }
  return cache
}

/**
 * One cell as the text a form would send (distances in km), '' when empty,
 * or null when it cannot be read as this kind of value.
 */
export function readCell(
  cell: Cell | undefined,
  type: FieldType,
  options: ReadOptions,
): string | null {
  const text = cellText(cell)
  if (cell === null || cell === undefined || text === '' || text === '-')
    return ''
  switch (type) {
    case 'text':
      // Exported CSV puts ' before text that a spreadsheet would calculate.
      return text.replace(/^'(?=[=+\-@])/, '')
    case 'date':
      return readDate(cell, options.dateOrder)
    case 'year': {
      if (/^\d{4}$/.test(text))
        return Number(text) >= 1900 && Number(text) < 2100 ? text : null
      return readDate(cell, options.dateOrder)?.slice(0, 4) ?? null
    }
    case 'int':
    case 'distance': {
      const value = readNumber(cell)
      if (value === null || value < 0) return null
      const km =
        type === 'distance' && options.unit === 'mi'
          ? value * KM_PER_MILE
          : value
      const rounded = String(Math.round(km))
      return rounded.length > 9 ? null : rounded
    }
    case 'money': {
      const value = readNumber(cell)
      return value === null || value < 0 || value >= 1e8
        ? null
        : value.toFixed(2)
    }
    default:
      return dictionaries()[type]?.get(normalizeHeading(text)) ?? null
  }
}
