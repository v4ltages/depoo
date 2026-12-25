import {
  CaretDown,
  CaretRight,
  CaretUp,
  ChevronsUpDown,
  Eye,
  SquarePen,
} from '@keyline-icons/react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { vehicles } from '#/db/schema'
import { useDistanceUnit } from '#/lib/auth-context'
import { formatDate, formatDistance, formatMoney, useLocale } from '#/lib/dates'
import {
  deadlineInfo,
  deadlineName,
  deadlinesOf,
  nextDeadline,
  perMonth,
  dueText,
  relativeDeadline,
  urgencyOf,
} from '#/lib/deadlines'
import type { Deadline, DeadlineKind } from '#/lib/deadlines'
import type { DeadlineData } from '#/lib/deadline-data'
import type { ActiveIssue } from '#/lib/issue-types'
import BayIcon from './BayIcon'
import type { BayState } from './BayIcon'
import LicensePlate from './LicensePlate'
import OverflowMenu from './OverflowMenu'

export type VehicleRow = typeof vehicles.$inferSelect & Partial<DeadlineData>

/** A vehicle's deadline of one kind (e.g. its next service), if any. */
function dueOf(row: VehicleRow, kind: DeadlineKind): Deadline | undefined {
  return deadlinesOf(row).find((deadline) => deadline.kind === kind)
}

/** Sort key of one kind of deadline, most urgent first. */
function dueSortKey(row: VehicleRow, kind: DeadlineKind): number | undefined {
  const deadline = dueOf(row, kind)
  if (!deadline) return undefined
  const info = deadlineInfo(deadline, row.odometerKm)
  return urgencyOf(info)
}

/** A deadline cell: date (or mileage), coloured only when due soon/overdue. */
function DueBadge({ row, kind }: { row: VehicleRow; kind: DeadlineKind }) {
  const locale = useLocale()
  const unit = useDistanceUnit()
  const deadline = dueOf(row, kind)
  if (!deadline) return <span className="text-muted-foreground">-</span>
  const info = deadlineInfo(deadline, row.odometerKm)
  const tone =
    info.status === 'overdue'
      ? 'font-bold text-destructive'
      : info.status === 'soon'
        ? 'font-semibold text-warning'
        : 'text-foreground'
  const distance = (km: number) => formatDistance(km, locale, unit)
  const main = dueText(deadline, info, locale, distance)
  const note =
    deadline.date && deadline.km !== null
      ? info.by === 'km'
        ? formatDate(deadline.date, locale)
        : distance(deadline.km)
      : deadline.estimatedDate
        ? `≈ ${formatDate(deadline.estimatedDate, locale)}`
        : undefined
  return (
    <span className="flex flex-col">
      <span className={`font-mono whitespace-nowrap tabular-nums ${tone}`}>
        {main}
      </span>
      {note && (
        <span className="mt-0.5 text-xs font-normal whitespace-nowrap text-muted-foreground">
          {note}
        </span>
      )}
    </span>
  )
}

function insuranceMonthly(row: VehicleRow): number | undefined {
  const policies = (row.policies ?? []).filter((policy) => policy.amount)
  if (policies.length === 0) return undefined
  return policies.reduce(
    (sum, policy) => sum + perMonth(policy.amount, policy.period),
    0,
  )
}

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
})

const columnHelper = createColumnHelper<typeof features, VehicleRow>()

const SEPARATORS = /[\s-]+/g

export function matchesSearch(vehicle: VehicleRow, raw: string): boolean {
  const words = raw.toLowerCase().split(SEPARATORS).filter(Boolean)
  const fields = [vehicle.name, vehicle.licensePlate, vehicle.notes ?? ''].map(
    (text) => text.toLowerCase(),
  )
  const text = fields.join(' ')
  // "452FPX" finds 452 FPX; "sprinter mercedes" finds Mercedes Sprinter.
  return (
    words.every((word) => text.includes(word)) ||
    fields.some((field) =>
      field.replace(SEPARATORS, '').includes(words.join('')),
    )
  )
}

export {
  deadlinesOf,
  deadlineInfo,
  deadlineName,
  dueText,
  nextDeadline,
  relativeDeadline,
  urgencyOf,
} from '#/lib/deadlines'

// One status per vehicle, shown as the state of its depot bay door.
// Minor issues are listed but leave the vehicle ready.
export function vehicleBayState(
  row: VehicleRow,
  activeIssues: ReadonlyArray<Pick<ActiveIssue, 'status' | 'severity'>>,
): BayState {
  const deadline = nextDeadline(row)
  const status = deadline
    ? deadlineInfo(deadline, row.odometerKm).status
    : 'none'
  if (status === 'overdue') return 'overdue'
  if (activeIssues.some((issue) => issue.status === 'in_progress'))
    return 'service'
  if (activeIssues.some((issue) => issue.severity !== 'low')) return 'issue'
  if (status === 'soon') return 'soon'
  // A mileage deadline says nothing until the mileage is known.
  return status === 'ok' ? 'ok' : 'open'
}

export const bayStateTone: Record<BayState, string> = {
  overdue: 'text-destructive',
  soon: 'text-warning',
  issue: 'text-destructive',
  service: 'text-foreground',
  ok: 'text-muted-foreground',
  open: 'text-muted-foreground',
}

function RowActions({ vehicle }: { vehicle: VehicleRow }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const params = { vehicleId: vehicle.id }
  return (
    <OverflowMenu
      label={t('dashboard.table.actions')}
      className="relative z-10"
      items={[
        {
          key: 'view',
          label: t('dashboard.table.viewDetails'),
          Icon: Eye,
          onClick: () => void navigate({ to: '/vehicles/$vehicleId', params }),
        },
        {
          key: 'edit',
          label: t('common.edit'),
          Icon: SquarePen,
          onClick: () =>
            void navigate({ to: '/vehicles/$vehicleId/edit', params }),
        },
      ]}
    />
  )
}

/** Kept while the app is open, so coming back shows the same order. */
let lastSorting = [{ id: 'name', desc: false }]

export default function VehicleTable({
  data,
  stateOf,
}: {
  data: VehicleRow[]
  stateOf: (vehicle: VehicleRow) => BayState
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()

  const columns = useMemo(
    () =>
      columnHelper.columns([
        columnHelper.display({
          id: 'status',
          header: () => (
            <span className="sr-only">{t('dashboard.board.status')}</span>
          ),
          cell: (info) => {
            const state = stateOf(info.row.original)
            return (
              <BayIcon
                state={state}
                className="size-6 text-foreground"
                title={t(`dashboard.board.${state}`)}
              />
            )
          },
        }),
        columnHelper.accessor('name', {
          header: t('dashboard.table.vehicle'),
          cell: (info) => (
            <div className="flex min-w-44 flex-col items-start gap-1.5">
              <Link
                to="/vehicles/$vehicleId"
                params={{ vehicleId: info.row.original.id }}
                className="font-display text-base font-bold text-foreground no-underline after:absolute after:inset-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                {info.getValue()}
              </Link>
              <LicensePlate
                value={info.row.original.licensePlate}
                country={info.row.original.country}
                size="sm"
              />
            </div>
          ),
        }),
        columnHelper.accessor((row) => row.year ?? undefined, {
          id: 'year',
          header: t('dashboard.table.year'),
          cell: (info) => info.row.original.year ?? '-',
          sortUndefined: 'last',
        }),
        columnHelper.accessor((row) => row.odometerKm ?? undefined, {
          id: 'odometerKm',
          header: t('dashboard.table.totalKm'),
          cell: (info) => (
            <span className="whitespace-nowrap tabular-nums">
              {formatDistance(info.row.original.odometerKm, locale, unit)}
            </span>
          ),
          sortUndefined: 'last',
        }),
        columnHelper.accessor(
          (row) => {
            const deadline = nextDeadline(row)
            return deadline
              ? urgencyOf(deadlineInfo(deadline, row.odometerKm))
              : undefined
          },
          {
            id: 'nextDeadline',
            header: t('dashboard.table.nextDeadline'),
            cell: (info) => {
              const vehicle = info.row.original
              const deadline = nextDeadline(vehicle)
              if (!deadline)
                return <span className="text-muted-foreground">-</span>
              const status = deadlineInfo(deadline, vehicle.odometerKm)
              const note = `${deadlineName(deadline, t)} · ${relativeDeadline(status, t, (km) => formatDistance(km, locale, unit))}`
              const tone =
                status.status === 'overdue'
                  ? 'font-bold text-destructive'
                  : status.status === 'soon'
                    ? 'font-semibold text-warning'
                    : 'text-foreground'
              return (
                <span className="flex flex-col">
                  <span
                    className={`font-mono whitespace-nowrap tabular-nums ${tone}`}
                  >
                    {dueText(deadline, status, locale, (km) =>
                      formatDistance(km, locale, unit),
                    )}
                  </span>
                  <span className="mt-0.5 text-xs whitespace-nowrap text-muted-foreground">
                    {note}
                  </span>
                </span>
              )
            },
            // The first click shows the most urgent on top.
            sortDescFirst: false,
            sortUndefined: 'last',
          },
        ),
        columnHelper.accessor(
          (row) =>
            row.leasingAmount === null ? undefined : Number(row.leasingAmount),
          {
            id: 'leasingAmount',
            header: t('dashboard.table.leasing'),
            cell: (info) => {
              const { leasingAmount, leasingAmountPeriod, leasingEnd } =
                info.row.original
              if (leasingAmount === null && leasingEnd === null)
                return <span className="text-muted-foreground">-</span>
              return (
                <span className="flex flex-col">
                  {leasingAmount !== null && (
                    <span className="whitespace-nowrap tabular-nums">
                      {formatMoney(leasingAmount, locale)}
                      <span className="ml-1 text-xs text-muted-foreground">
                        {leasingAmountPeriod === 'month'
                          ? t('vehicleDetail.perMonth')
                          : leasingAmountPeriod === 'quarter'
                            ? t('vehicleDetail.perQuarter')
                            : t('vehicleDetail.perYear')}
                      </span>
                    </span>
                  )}
                  {leasingEnd && (
                    <span className="mt-0.5 text-xs whitespace-nowrap text-muted-foreground">
                      {t('dashboard.table.until', {
                        date: formatDate(leasingEnd, locale),
                      })}
                    </span>
                  )}
                </span>
              )
            },
            sortUndefined: 'last',
          },
        ),
        columnHelper.accessor((row) => insuranceMonthly(row), {
          id: 'insurance',
          header: t('dashboard.table.insurance'),
          cell: (info) => {
            const value = info.getValue()
            if (value === undefined)
              return <span className="text-muted-foreground">-</span>
            return (
              <span className="flex flex-col">
                <span className="whitespace-nowrap tabular-nums">
                  {formatMoney(String(Math.round(value)), locale)}
                  <span className="ml-1 text-xs text-muted-foreground">
                    {t('vehicleDetail.perMonth')}
                  </span>
                </span>
                {/* The total is a sum: say what it is made of. */}
                {(info.row.original.policies ?? [])
                  .filter((policy) => policy.amount !== null)
                  .map((policy) => (
                    <span
                      key={policy.kind}
                      className="mt-0.5 text-xs whitespace-nowrap text-muted-foreground tabular-nums"
                    >
                      {t(`dashboard.table.policies.${policy.kind}`)}{' '}
                      {formatMoney(
                        String(
                          Math.round(perMonth(policy.amount, policy.period)),
                        ),
                        locale,
                      )}
                    </span>
                  ))}
              </span>
            )
          },
          sortUndefined: 'last',
        }),
        columnHelper.accessor((row) => dueSortKey(row, 'service'), {
          id: 'due-service',
          header: t('dashboard.table.nextService'),
          cell: (info) => <DueBadge row={info.row.original} kind="service" />,
          sortDescFirst: false,
          sortUndefined: 'last',
        }),
        columnHelper.display({
          id: 'actions',
          header: () => (
            <span className="sr-only">{t('dashboard.table.actions')}</span>
          ),
          cell: (info) => <RowActions vehicle={info.row.original} />,
        }),
      ]),
    [t, locale, unit, stateOf],
  )

  const visibleColumns = useMemo(() => {
    const has = (predicate: (row: VehicleRow) => boolean) =>
      data.some(predicate)
    const hidden = new Set<string>()
    if (!has((row) => row.year !== null)) hidden.add('year')
    if (!has((row) => row.odometerKm !== null)) hidden.add('odometerKm')
    if (!has((row) => nextDeadline(row) !== null)) hidden.add('nextDeadline')
    if (!has((row) => row.leasingAmount !== null || row.leasingEnd !== null))
      hidden.add('leasingAmount')
    if (!has((row) => insuranceMonthly(row) !== undefined))
      hidden.add('insurance')
    if (!has((row) => dueOf(row, 'service') !== undefined))
      hidden.add('due-service')
    return columns.filter((column) => !hidden.has(column.id ?? ''))
  }, [columns, data])

  const table = useTable({
    features,
    columns: visibleColumns,
    data,
    enableSortingRemoval: false,
    enableMultiSort: false,
    initialState: { sorting: lastSorting },
  })
  const { sorting } = table.state
  useEffect(() => {
    lastSorting = sorting
  }, [sorting])

  const rows = table.getRowModel().rows

  return (
    <>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card sm:hidden">
        {rows.map((row) => {
          const vehicle = row.original
          const state = stateOf(vehicle)
          const deadline = nextDeadline(vehicle)
          const status = deadline
            ? deadlineInfo(deadline, vehicle.odometerKm)
            : null
          return (
            <li key={row.id}>
              <Link
                to="/vehicles/$vehicleId"
                params={{ vehicleId: vehicle.id }}
                className="group flex items-center gap-3 p-3 no-underline transition-colors hover:bg-muted/60"
              >
                <BayIcon
                  state={state}
                  className="size-8 text-foreground"
                  title={t(`dashboard.board.${state}`)}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-display text-base font-bold text-foreground">
                      {vehicle.name}
                    </span>
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <LicensePlate
                      value={vehicle.licensePlate}
                      country={vehicle.country}
                      size="sm"
                    />
                    {deadline && status && (
                      <span className={bayStateTone[state]}>
                        {deadlineName(deadline, t)} ·{' '}
                        {relativeDeadline(status, t, (km) =>
                          formatDistance(km, locale, unit),
                        )}
                      </span>
                    )}
                  </span>
                </span>
                <CaretRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-faint transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </Link>
            </li>
          )
        })}
      </ul>

      <div className="relative hidden overflow-x-auto rounded-lg border border-border bg-card sm:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr
                key={headerGroup.id}
                className="border-b border-border text-left text-xs font-medium text-muted-foreground"
              >
                {headerGroup.headers.map((header, index) => {
                  const canSort = header.column.getCanSort()
                  const sorted = header.column.getIsSorted()
                  const ariaSort = !canSort
                    ? undefined
                    : sorted === 'asc'
                      ? 'ascending'
                      : sorted === 'desc'
                        ? 'descending'
                        : 'none'
                  return (
                    <th
                      key={header.id}
                      className={`py-3 font-medium ${index === 0 ? 'w-px pr-0 pl-5' : 'px-4'}`}
                      aria-sort={ariaSort}
                    >
                      {header.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="group inline-flex items-center gap-1 whitespace-nowrap hover:text-foreground"
                        >
                          <table.FlexRender header={header} />
                          <span
                            key={sorted || 'none'}
                            aria-hidden="true"
                            className={
                              sorted === 'asc' || sorted === 'desc'
                                ? 'animate-pop-in'
                                : undefined
                            }
                          >
                            {sorted === 'asc' ? (
                              <CaretUp className="size-3" />
                            ) : sorted === 'desc' ? (
                              <CaretDown className="size-3" />
                            ) : (
                              <ChevronsUpDown className="size-3 opacity-0 transition-opacity group-hover:opacity-40" />
                            )}
                          </span>
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  )
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="group relative border-b border-border transition-colors last:border-b-0 hover:bg-muted/60"
              >
                {row.getAllCells().map((cell, index) => (
                  <td
                    key={cell.id}
                    className={`py-3.5 ${index === 0 ? 'w-px pr-0 pl-5' : 'px-4'}`}
                  >
                    <table.FlexRender cell={cell} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
