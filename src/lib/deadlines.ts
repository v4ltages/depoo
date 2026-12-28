import { daysUntil, formatDate, toIsoDate } from '#/lib/dates'

/**
 * Deadlines come from three normalized places: `vehicle_deadlines` (one row
 * per obligation), `insurance_policies` (each policy's expiry) and the lease
 * end on the vehicle. The next service is computed from the service interval
 * and the last service record, unless a fixed appointment is set. A deadline
 * is due by a date, a mileage, or whichever comes first. Shared by server and
 * client.
 */

export const VEHICLE_TYPES = ['car', 'van', 'truck', 'bus', 'trailer'] as const
export type VehicleType = (typeof VEHICLE_TYPES)[number]

export const PAYMENT_PERIODS = ['year', 'quarter', 'month'] as const
export type PaymentPeriod = (typeof PAYMENT_PERIODS)[number]

/** Kinds stored in `vehicle_deadlines`. */
export const STORED_KINDS = [
  'inspection',
  'recertification',
  'service',
  'tachograph',
  'adr',
  'vehicleTax',
  'warranty',
  'fireExtinguisher',
  'custom',
] as const
export type StoredKind = (typeof STORED_KINDS)[number]

/** Kinds that can be due by mileage as well as by date. */
export const KM_KINDS: ReadonlySet<StoredKind> = new Set([
  'service',
  'warranty',
  'custom',
])

/** Deadlines offered by default for each vehicle type. */
export const SUGGESTED_KINDS: Record<VehicleType, StoredKind[]> = {
  car: ['inspection'],
  van: ['inspection'],
  truck: ['inspection', 'tachograph'],
  bus: ['inspection', 'tachograph'],
  trailer: ['inspection'],
}

/**
 * Only required in some countries: a chip in the form, but not added by
 * default or shown as missing.
 */
export const OPTIONAL_KINDS: Partial<Record<VehicleType, StoredKind[]>> = {
  bus: ['fireExtinguisher'],
  trailer: ['fireExtinguisher'],
}

export const POLICY_KINDS = ['kasko', 'traffic'] as const
export type PolicyKind = (typeof POLICY_KINDS)[number]

export type DeadlineKind = StoredKind | PolicyKind | 'leasingEnd'

export interface StoredDeadline {
  id?: string
  kind: StoredKind
  label: string | null
  dueDate: string | null
  dueKm: number | null
}

export interface Policy {
  kind: PolicyKind
  amount: string | null
  period: PaymentPeriod
  expiresOn: string | null
}

export interface LastService {
  date: string | null
  km: number | null
}

/** Everything about a vehicle that deadlines are derived from. */
export interface DeadlineSource {
  odometerKm: number | null
  leasingEnd: string | null
  serviceIntervalKm: number | null
  serviceIntervalMonths: number | null
  deadlines?: StoredDeadline[]
  policies?: Policy[]
  lastService?: LastService | null
  /** Average daily driving from logged odometer readings. */
  kmPerDay?: number | null
}

export interface Deadline {
  /** Row id, for stored deadlines. */
  id?: string
  kind: DeadlineKind
  /** Custom name, for kind 'custom'. */
  label?: string | null
  date: string | null
  km: number | null
  /** When a mileage deadline is likely reached at the current usage. */
  estimatedDate?: string | null
  /** Computed from the service interval (not entered by hand). */
  computed?: boolean
}

export type DeadlineStatus = 'overdue' | 'soon' | 'ok' | 'none'

/** Due-soon windows: 30 days, or this many km before a mileage deadline. */
const SOON_DAYS = 30
const SOON_KM = 1500

/** How long before a deadline a reminder can be sent. */
export const NOTICE_DAYS = [7, 30] as const

export function dateStatus(days: number | null): DeadlineStatus {
  if (days === null) return 'none'
  if (days < 0) return 'overdue'
  if (days < SOON_DAYS) return 'soon'
  return 'ok'
}

function kmStatus(kmLeft: number | null): DeadlineStatus {
  if (kmLeft === null) return 'none'
  if (kmLeft < 0) return 'overdue'
  if (kmLeft < SOON_KM) return 'soon'
  return 'ok'
}

const RANK: Record<DeadlineStatus, number> = {
  overdue: 0,
  soon: 1,
  ok: 2,
  none: 3,
}

function worse(a: DeadlineStatus, b: DeadlineStatus): DeadlineStatus {
  return RANK[a] <= RANK[b] ? a : b
}

function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1 + months, d)
  return toIsoDate(date)
}

/** Date the odometer is likely to reach `km`, at `kmPerDay`. */
function estimateDate(
  km: number | null,
  odometerKm: number | null,
  kmPerDay: number | null | undefined,
): string | null {
  if (km === null || odometerKm === null || !kmPerDay || kmPerDay <= 0)
    return null
  const days = Math.max(0, Math.ceil((km - odometerKm) / kmPerDay))
  const today = new Date()
  return toIsoDate(
    new Date(today.getFullYear(), today.getMonth(), today.getDate() + days),
  )
}

/**
 * Next service from the plan: last service + interval (km and/or months),
 * with an estimated date for the mileage. Null without a plan or a last
 * service to count from.
 */
export function computeNextService(source: DeadlineSource): Deadline | null {
  const last = source.lastService
  if (!last) return null
  const { serviceIntervalKm: everyKm, serviceIntervalMonths: everyMonths } =
    source
  const date =
    everyMonths && last.date ? addMonths(last.date, everyMonths) : null
  const km = everyKm && last.km !== null ? last.km + everyKm : null
  if (date === null && km === null) return null
  return {
    kind: 'service',
    date,
    km,
    estimatedDate: estimateDate(km, source.odometerKm, source.kmPerDay),
    computed: true,
  }
}

export interface DeadlineInfo {
  status: DeadlineStatus
  days: number | null
  kmLeft: number | null
  /** Which measure decides the status ('date' when they agree). */
  by: 'date' | 'km'
}

/** Status of one deadline: the most urgent of date, mileage and estimate. */
export function deadlineInfo(
  deadline: Pick<Deadline, 'date' | 'km' | 'estimatedDate'>,
  odometerKm: number | null,
): DeadlineInfo {
  const days = daysUntil(deadline.date)
  const kmLeft =
    deadline.km !== null && odometerKm !== null
      ? deadline.km - odometerKm
      : null
  const estimateDays = daysUntil(deadline.estimatedDate ?? null)
  const byDate = dateStatus(days)
  const byKm = worse(kmStatus(kmLeft), dateStatus(estimateDays))
  // Mileage decides when it is worse, or likely to be reached first.
  const by =
    days === null ||
    RANK[byKm] < RANK[byDate] ||
    (kmLeft !== null && estimateDays !== null && estimateDays < days)
      ? 'km'
      : 'date'
  return { status: worse(byDate, byKm), days, kmLeft, by }
}

/**
 * Whether a deadline is worth an email to someone who wants to know `within`
 * days ahead. Mileage counts by its estimated date; without one, by the
 * distance that goes with that many days.
 */
export function noticeStage(
  deadline: Pick<Deadline, 'estimatedDate'>,
  info: DeadlineInfo,
  within: number,
): 'soon' | 'overdue' | null {
  if (info.status === 'overdue') return 'overdue'
  const estimate = daysUntil(deadline.estimatedDate ?? null)
  const near =
    (info.days !== null && info.days <= within) ||
    (estimate !== null
      ? estimate <= within
      : info.kmLeft !== null && info.kmLeft <= (SOON_KM / SOON_DAYS) * within)
  return near ? 'soon' : null
}

/** When it is due, in the measure that decides: a mileage or a date. */
export function dueText(
  deadline: Pick<Deadline, 'date' | 'km'>,
  info: DeadlineInfo,
  locale: string,
  distance: (km: number) => string,
): string {
  if (deadline.km !== null && (info.by === 'km' || !deadline.date))
    return distance(deadline.km)
  return formatDate(deadline.date, locale)
}

/** Sort key, most urgent first: days left, or km left scaled to days. */
export function urgencyOf(info: DeadlineInfo): number {
  const left =
    info.by === 'km' && info.kmLeft !== null ? info.kmLeft / 100 : info.days
  return (info.status === 'overdue' ? -1e6 : 0) + (left ?? 1e6)
}

/** Every deadline a vehicle has, most urgent first. */
export function deadlinesOf(source: DeadlineSource): Deadline[] {
  const stored = source.deadlines ?? []
  const list: Deadline[] = stored
    .filter((item) => item.dueDate !== null || item.dueKm !== null)
    .map((item) => ({
      id: item.id,
      kind: item.kind,
      label: item.label,
      date: item.dueDate,
      km: item.dueKm,
      estimatedDate:
        item.dueKm !== null
          ? estimateDate(item.dueKm, source.odometerKm, source.kmPerDay)
          : null,
    }))
  // A fixed appointment replaces the computed service.
  if (!list.some((item) => item.kind === 'service')) {
    const next = computeNextService(source)
    if (next) list.push(next)
  }
  for (const policy of source.policies ?? []) {
    if (policy.expiresOn)
      list.push({ kind: policy.kind, date: policy.expiresOn, km: null })
  }
  if (source.leasingEnd)
    list.push({ kind: 'leasingEnd', date: source.leasingEnd, km: null })
  return sortByUrgency(list, source.odometerKm)
}

function sortByUrgency(
  list: Deadline[],
  odometerKm: number | null,
): Deadline[] {
  const keyed = list.map((deadline) => {
    const info = deadlineInfo(deadline, odometerKm)
    const estimate = daysUntil(deadline.estimatedDate ?? null)
    const near = Math.min(
      info.days ?? Infinity,
      estimate ?? Infinity,
      info.kmLeft !== null && estimate === null ? info.kmLeft / 100 : Infinity,
    )
    return { deadline, rank: RANK[info.status], near }
  })
  keyed.sort((a, b) => a.rank - b.rank || a.near - b.near)
  return keyed.map((entry) => entry.deadline)
}

export function nextDeadline(source: DeadlineSource): Deadline | null {
  return deadlinesOf(source)[0] ?? null
}

type T = (key: string, options?: Record<string, unknown>) => string

/** Name of a deadline ("Inspection", "Tachograph calibration"). */
export function deadlineName(
  deadline: Pick<Deadline, 'kind' | 'label'>,
  t: T,
): string {
  if (deadline.kind === 'custom') return deadline.label ?? ''
  return t(`deadlines.kinds.${deadline.kind}`)
}

/**
 * Time or distance left, from whichever decides the status: "in 12 days",
 * "3 days overdue", "1,200 km left", "300 km over". `short` gives "12d left".
 */
export function relativeDeadline(
  info: DeadlineInfo,
  t: T,
  distance: (km: number) => string,
  short = false,
): string {
  if (info.by === 'km' && info.kmLeft !== null) {
    return info.kmLeft < 0
      ? t('deadlines.kmOver', { distance: distance(-info.kmLeft) })
      : t('deadlines.kmLeft', { distance: distance(info.kmLeft) })
  }
  const days = info.days
  if (days === null) return t('deadlines.needsMileage')
  if (short) {
    return days < 0
      ? t('vehicleDetail.daysOverdue', { days: -days })
      : t('vehicleDetail.daysLeft', { days })
  }
  if (days < 0) return t('dashboard.table.relative.overdue', { count: -days })
  if (days === 0) return t('dashboard.table.relative.today')
  if (days === 1) return t('dashboard.table.relative.tomorrow')
  return t('dashboard.table.relative.inDays', { count: days })
}

/** Monthly cost of an amount paid per period. */
export function perMonth(amount: string | null, period: string): number {
  const value = Number(amount ?? 0)
  return period === 'year'
    ? value / 12
    : period === 'quarter'
      ? value / 3
      : value
}
