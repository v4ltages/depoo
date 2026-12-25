import { Plus, Upload, X } from '@keyline-icons/react'
import { createFileRoute, Link, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { and, eq, inArray } from 'drizzle-orm'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { db } from '#/db/index'
import { issues, vehicles } from '#/db/schema'
import { formatDate, formatDistance, formatMoney, useLocale } from '#/lib/dates'
import { loadDeadlineData } from '#/lib/deadline-data'
import { perMonth } from '#/lib/deadlines'
import type { ActiveIssue } from '#/lib/issue-types'
import { useDistanceUnit } from '../lib/auth-context'
import VehicleTable, {
  bayStateTone,
  deadlineInfo,
  deadlineName,
  deadlinesOf,
  dueText,
  matchesSearch,
  relativeDeadline,
  urgencyOf,
  vehicleBayState,
} from '../components/VehicleTable'
import type { VehicleRow } from '../components/VehicleTable'
import BayIcon from '../components/BayIcon'
import type { BayState } from '../components/BayIcon'
import LicensePlate from '../components/LicensePlate'
import ConfirmEmailNotice from '../components/ConfirmEmailNotice'
import PageMeta from '../components/PageMeta'
import Skeleton from '../components/Skeleton'
import { Button, buttonVariants } from '../components/ui/button'
import { EmptyState } from '../components/ui/empty-state'
import { SearchInput } from '../components/ui/input'
import { Segmented } from '../components/ui/segmented'

const checkAuth = createServerFn({ method: 'GET' }).handler(async () => {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  return session.data.userId ?? null
})

const getFleet = createServerFn({ method: 'GET' }).handler(async () => {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  const userId = session.data.userId
  if (!userId) return { vehicles: [], activeIssues: [] }

  const [vehicleList, activeIssues] = await Promise.all([
    db.query.vehicles.findMany({ where: eq(vehicles.userId, userId) }),
    db
      .select({
        id: issues.id,
        vehicleId: issues.vehicleId,
        title: issues.title,
        severity: issues.severity,
        status: issues.status,
        reportedOn: issues.reportedOn,
      })
      .from(issues)
      .innerJoin(vehicles, eq(vehicles.id, issues.vehicleId))
      .where(
        and(
          eq(vehicles.userId, userId),
          inArray(issues.status, ['open', 'in_progress']),
        ),
      ),
  ])
  const data = await loadDeadlineData(vehicleList)
  return {
    vehicles: vehicleList.map((vehicle) => ({
      ...vehicle,
      ...data.get(vehicle.id),
    })),
    activeIssues: activeIssues,
  }
})

export const Route = createFileRoute('/')({
  beforeLoad: async () => {
    const userId = await checkAuth()
    if (!userId) throw redirect({ to: '/login' })
  },
  loader: async () => await getFleet(),
  component: Dashboard,
  pendingComponent: DashboardSkeleton,
})

function DashboardSkeleton() {
  const { t } = useTranslation()
  return (
    <main className="page-wrap px-4 pt-8 pb-12">
      <PageMeta title={t('dashboard.heading')} description={t('meta.home')} />
      <p className="sr-only">{t('common.loading')}</p>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <Skeleton className="h-10 w-48" />
          <Skeleton className="mt-3 h-4 w-72" />
        </div>
        <Skeleton className="h-10 w-36" />
      </div>
      <Skeleton className="mb-8 h-24 w-full" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {[0, 1, 2, 3].map((tile) => (
          <Skeleton key={tile} className="h-40" />
        ))}
      </div>
    </main>
  )
}

type View = 'board' | 'table'
const BOARD_STATES = [
  'overdue',
  'issue',
  'soon',
  'service',
  'open',
  'ok',
] as const
/** Shown only when a vehicle is in this state, to keep the strip short. */
const OPTIONAL_STATES: ReadonlySet<BayState> = new Set(['issue', 'open'])
const NO_ISSUES: ActiveIssue[] = []

/** View, search and tile, kept while the app is open: going to a vehicle and
 * back shows the same list. Written in the browser only. */
let lastFilters: { view: View; query: string; state: BayState | null } = {
  view: 'board',
  query: '',
  state: null,
}

function Dashboard() {
  const { vehicles: fleet, activeIssues } = Route.useLoaderData()
  const { t } = useTranslation()
  const locale = useLocale()
  const [view, setView] = useState(lastFilters.view)
  const [query, setQuery] = useState(lastFilters.query)
  const [stateFilter, setStateFilter] = useState(lastFilters.state)
  useEffect(() => {
    lastFilters = { view, query, state: stateFilter }
  }, [view, query, stateFilter])

  const issuesByVehicle = useMemo(() => {
    const map = new Map<string, ActiveIssue[]>()
    for (const issue of activeIssues)
      map.set(issue.vehicleId, [...(map.get(issue.vehicleId) ?? []), issue])
    return map
  }, [activeIssues])
  const issuesOf = useCallback(
    (vehicle: VehicleRow) => issuesByVehicle.get(vehicle.id) ?? NO_ISSUES,
    [issuesByVehicle],
  )
  const stateOf = useCallback(
    (vehicle: VehicleRow) => vehicleBayState(vehicle, issuesOf(vehicle)),
    [issuesOf],
  )

  const counts = Object.fromEntries(
    BOARD_STATES.map((state) => [
      state,
      fleet.filter((vehicle) => stateOf(vehicle) === state).length,
    ]),
  ) as Record<(typeof BOARD_STATES)[number], number>

  const leasingTotal = fleet.reduce(
    // Normalised to a monthly figure, whatever period each lease is paid in.
    (sum, vehicle) =>
      sum + perMonth(vehicle.leasingAmount, vehicle.leasingAmountPeriod),
    0,
  )

  const shown = fleet.filter(
    (vehicle) =>
      matchesSearch(vehicle, query) &&
      (stateFilter === null || stateOf(vehicle) === stateFilter),
  )
  const filtering = query.trim() !== '' || stateFilter !== null

  return (
    <main className="page-wrap px-4 pt-8 pb-12">
      <PageMeta title={t('dashboard.heading')} description={t('meta.home')} />
      <ConfirmEmailNotice />
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-3xl sm:text-4xl">
          {t('dashboard.heading')}
        </h1>
        {fleet.length > 0 && (
          <SearchInput
            id="vehicle-search"
            label={t('dashboard.table.search')}
            value={query}
            onValueChange={setQuery}
            className="max-sm:order-last"
          />
        )}
        <Link to="/vehicles/new" className={buttonVariants()}>
          <Plus aria-hidden="true" className="size-4" />
          {t('dashboard.addVehicle')}
        </Link>
      </div>

      {fleet.length === 0 ? (
        <EmptyDepot />
      ) : (
        <>
          <section
            aria-label={t('dashboard.board.status')}
            className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none"
          >
            {BOARD_STATES.filter(
              (state) =>
                counts[state] > 0 ||
                stateFilter === state ||
                !OPTIONAL_STATES.has(state),
            ).map((state) => {
              const active = stateFilter === state
              const count = counts[state]
              return (
                <button
                  key={state}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStateFilter(active ? null : state)}
                  className={`group flex items-center gap-4 px-5 py-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-lg:last:odd:col-span-2 ${active ? 'bg-muted' : 'bg-card hover:bg-muted'}`}
                >
                  <BayIcon
                    state={state}
                    className={`size-10 ${count === 0 ? 'text-faint' : 'text-foreground'}`}
                  />
                  <span>
                    <span
                      className={`block font-display text-3xl leading-none font-extrabold tabular-nums ${count > 0 && (state === 'overdue' || state === 'soon' || state === 'issue') ? bayStateTone[state] : 'text-foreground'}`}
                    >
                      {count}
                    </span>
                    <span className="mt-1.5 block text-sm text-muted-foreground">
                      {t(`dashboard.board.${state}`)}
                    </span>
                  </span>
                  {active && (
                    <X
                      aria-hidden="true"
                      className="ml-auto size-4 self-start text-muted-foreground"
                    />
                  )}
                </button>
              )
            })}
          </section>

          {/* Follows the tiles and search, so both act on what is on screen. */}
          <AttentionPanel fleet={shown} issuesOf={issuesOf} />

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="text-xl">{t('dashboard.fleetHeading')}</h2>
            <p className="mr-auto text-sm text-muted-foreground tabular-nums">
              {filtering
                ? t('dashboard.table.showingCount', {
                    shown: shown.length,
                    total: fleet.length,
                  })
                : fleet.length}
              {!filtering && leasingTotal > 0 && (
                <>
                  {' · '}
                  {t('dashboard.leasingLine', {
                    amount: formatMoney(String(leasingTotal), locale),
                  })}
                </>
              )}
            </p>
            <Segmented
              label={t('dashboard.views.label')}
              value={view}
              onValueChange={setView}
              options={(['board', 'table'] as const).map((value) => ({
                value,
                label: t(`dashboard.views.${value}`),
              }))}
              className="hidden sm:flex"
            />
          </div>

          {shown.length === 0 ? (
            <EmptyState
              icon={null}
              title={t('dashboard.table.noResults')}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery('')
                    setStateFilter(null)
                  }}
                >
                  <X aria-hidden="true" />
                  {t('dashboard.table.clearSearch')}
                </Button>
              }
            />
          ) : view === 'board' ? (
            <BayBoard fleet={shown} stateOf={stateOf} issuesOf={issuesOf} />
          ) : (
            <VehicleTable data={shown} stateOf={stateOf} />
          )}
        </>
      )}
    </main>
  )
}

function EmptyDepot() {
  const { t } = useTranslation()
  return (
    <EmptyState
      icon={
        <>
          <BayIcon state="open" className="size-12" />
          <BayIcon state="open" className="size-12" />
          <BayIcon state="open" className="size-12" />
        </>
      }
      title={t('dashboard.noVehicles')}
      description={t('dashboard.noVehiclesDesc')}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <Link to="/vehicles/new" className={buttonVariants({ size: 'lg' })}>
            <Plus aria-hidden="true" />
            {t('dashboard.addVehicle')}
          </Link>
          <Link
            to="/data"
            className={buttonVariants({ variant: 'outline', size: 'lg' })}
          >
            <Upload aria-hidden="true" />
            {t('dashboard.importInstead')}
          </Link>
        </div>
      }
    />
  )
}

// The depot board: one bay per vehicle, its door showing the vehicle's state.
function BayBoard({
  fleet,
  stateOf,
  issuesOf,
}: {
  fleet: VehicleRow[]
  stateOf: (vehicle: VehicleRow) => BayState
  issuesOf: (vehicle: VehicleRow) => ActiveIssue[]
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const distance = (km: number) => formatDistance(km, locale, unit)
  const sorted = [...fleet].sort((a, b) => a.name.localeCompare(b.name, locale))

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {sorted.map((vehicle) => {
        const state = stateOf(vehicle)
        const upcoming = deadlinesOf(vehicle)
        // The worst issue leads: a fault matters more than a date.
        const vehicleIssues = [...issuesOf(vehicle)].sort(
          (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity],
        )
        const issue = vehicleIssues.at(0)
        const shown = upcoming.slice(0, BOARD_LINES - (issue ? 1 : 0))
        const more =
          upcoming.length -
          shown.length +
          vehicleIssues.length -
          (issue ? 1 : 0)
        const facts = [
          vehicle.odometerKm !== null ? distance(vehicle.odometerKm) : null,
          vehicle.year ? String(vehicle.year) : null,
        ].filter(Boolean)
        return (
          <li key={vehicle.id} className="min-w-0">
            <Link
              to="/vehicles/$vehicleId"
              params={{ vehicleId: vehicle.id }}
              className="group flex h-full flex-col rounded-lg border border-border bg-card p-4 no-underline transition hover:border-input hover:shadow-md"
            >
              <div className="flex items-start gap-3">
                <BayIcon
                  state={state}
                  className="size-10 shrink-0 text-foreground"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate font-display text-lg leading-tight font-bold text-foreground">
                      {vehicle.name}
                    </p>
                    <span
                      className={`shrink-0 text-xs font-semibold ${bayStateTone[state]}`}
                    >
                      {t(`dashboard.board.${state}`)}
                    </span>
                  </div>
                  <div className="mt-1.5">
                    <LicensePlate
                      value={vehicle.licensePlate}
                      country={vehicle.country}
                      size="sm"
                    />
                  </div>
                </div>
              </div>

              <ul className="mt-4 space-y-1.5 border-t border-border pt-3 text-sm">
                {issue && (
                  <li className="flex items-baseline justify-between gap-3">
                    <span className="truncate font-medium text-foreground">
                      {issue.title}
                    </span>
                    <span
                      className={`shrink-0 font-semibold ${issue.status === 'in_progress' || issue.severity === 'low' ? 'text-muted-foreground' : 'text-destructive'}`}
                    >
                      {issue.status === 'in_progress'
                        ? t('issues.statuses.in_progress')
                        : t(`issues.severities.${issue.severity}`)}
                    </span>
                  </li>
                )}
                {shown.length === 0 && !issue && (
                  <li className="text-muted-foreground">
                    {t('dashboard.board.noDeadlines')}
                  </li>
                )}
                {shown.map((deadline, index) => {
                  const info = deadlineInfo(deadline, vehicle.odometerKm)
                  return (
                    <li
                      key={`${deadline.kind}-${index}`}
                      className="flex items-baseline justify-between gap-3"
                    >
                      <span className="truncate text-muted-foreground">
                        {deadlineName(deadline, t)}
                      </span>
                      <span
                        className={`shrink-0 tabular-nums ${info.status === 'ok' ? 'text-foreground' : `font-semibold ${bayStateTone[info.status === 'overdue' ? 'overdue' : 'soon']}`}`}
                        title={
                          deadline.date
                            ? formatDate(deadline.date, locale)
                            : undefined
                        }
                      >
                        {relativeDeadline(info, t, distance)}
                      </span>
                    </li>
                  )
                })}
                {more > 0 && (
                  <li className="text-xs text-muted-foreground">
                    {t('dashboard.board.more', { count: more })}
                  </li>
                )}
              </ul>

              {facts.length > 0 && (
                <p className="mt-auto pt-3 text-xs text-muted-foreground tabular-nums">
                  {facts.join(' · ')}
                </p>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

const ATTENTION_LIMIT = 6
/** Lines on each bay card: the worst issue, then deadlines. */
const BOARD_LINES = 3

const SEVERITY_RANK = { critical: 0, high: 1, medium: 2, low: 3 } as const

interface AttentionItem {
  key: string
  vehicle: VehicleRow
  state: BayState
  title: string
  when: string
  note: string
  issue: boolean
  /** Lower comes first. */
  rank: number
}

// The fleet's to-do list: deadlines that are overdue or due soon, and open
// issues. Overdue and critical first, then serious issues, then the rest.
function AttentionPanel({
  fleet,
  issuesOf,
}: {
  fleet: VehicleRow[]
  issuesOf: (vehicle: VehicleRow) => ActiveIssue[]
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const [expanded, setExpanded] = useState(false)
  const distance = (km: number) => formatDistance(km, locale, unit)

  const items = fleet
    .flatMap((vehicle): AttentionItem[] => [
      ...deadlinesOf(vehicle).flatMap((deadline, index) => {
        const info = deadlineInfo(deadline, vehicle.odometerKm)
        if (info.status !== 'overdue' && info.status !== 'soon') return []
        return {
          key: `${vehicle.id}-${deadline.kind}-${index}`,
          vehicle,
          state: info.status,
          title: deadlineName(deadline, t),
          when: dueText(deadline, info, locale, distance),
          note: relativeDeadline(info, t, distance),
          issue: false,
          rank: urgencyOf(info),
        }
      }),
      ...issuesOf(vehicle).map((issue) => ({
        key: issue.id,
        vehicle,
        state:
          issue.status === 'in_progress'
            ? ('service' as const)
            : ('issue' as const),
        title: issue.title,
        when: formatDate(issue.reportedOn, locale),
        note:
          issue.status === 'in_progress'
            ? t('issues.statuses.in_progress')
            : t('dashboard.attention.severity', {
                severity: t(`issues.severities.${issue.severity}`),
              }),
        issue: true,
        // Critical goes above overdue dates, high right below them, the
        // others after the deadlines that are due soon.
        rank: [-2e6, -1e3, 1e3, 2e3][SEVERITY_RANK[issue.severity]],
      })),
    ])
    .sort((a, b) => a.rank - b.rank)

  if (items.length === 0) return null
  const shown = expanded ? items : items.slice(0, ATTENTION_LIMIT)

  return (
    <section aria-labelledby="attention-heading" className="mb-8">
      <div className="mb-3 flex items-baseline gap-3">
        <h2 id="attention-heading" className="text-xl">
          {t('dashboard.attention.heading')}
        </h2>
        <span className="text-sm text-muted-foreground tabular-nums">
          {items.length}
        </span>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {shown.map((item) => (
          <li key={item.key}>
            <Link
              to="/vehicles/$vehicleId"
              params={{ vehicleId: item.vehicle.id }}
              search={item.issue ? { tab: 'issues' } : {}}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-sm text-foreground no-underline transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:flex-nowrap sm:px-5"
            >
              <BayIcon state={item.state} className="size-5 text-foreground" />
              <span className="min-w-0 truncate font-semibold max-sm:flex-1 sm:w-56 sm:shrink-0">
                {item.title}
              </span>
              <span className="flex min-w-0 items-center gap-2 max-sm:w-full max-sm:pl-9 sm:flex-1">
                <span className="truncate text-muted-foreground">
                  {item.vehicle.name}
                </span>
                <LicensePlate
                  value={item.vehicle.licensePlate}
                  country={item.vehicle.country}
                  size="sm"
                />
              </span>
              <span className="flex items-baseline gap-4 tabular-nums max-sm:w-full max-sm:pl-9">
                <span className="text-muted-foreground">{item.when}</span>
                <span
                  className={`ml-auto text-right font-semibold sm:w-36 ${bayStateTone[item.state]}`}
                >
                  {item.note}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > ATTENTION_LIMIT && (
        <Button
          variant="ghost"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-2"
        >
          {expanded
            ? t('dashboard.attention.less')
            : t('dashboard.attention.all', { count: items.length })}
        </Button>
      )}
    </section>
  )
}
