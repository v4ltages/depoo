import {
  ArrowLeft,
  Bin,
  Calendar,
  ClipboardList,
  Gauge,
  Info,
  Plus,
  Receipt,
  SquarePen,
  StickyNote,
  TriangleAlert,
  Wrench,
} from '@keyline-icons/react'
import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
} from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { db } from '#/db/index'
import { documents, issues, vehicleRecords, vehicles } from '#/db/schema'
import { useDistanceUnit } from '#/lib/auth-context'
import { formatDate, formatDistance, useLocale } from '#/lib/dates'
import { ISSUE_SEVERITIES } from '#/lib/issue-types'
import type { ActiveIssue } from '#/lib/issue-types'
import { serverErrorMessage } from '#/lib/zod-issues'
import { vehicleIdSchema } from '#/lib/schemas/vehicle'
import { withDeadlineData } from '#/lib/deadline-data'
import {
  SUGGESTED_KINDS,
  deadlineInfo,
  deadlineName,
  deadlinesOf,
  dueText,
  relativeDeadline,
} from '#/lib/deadlines'
import type { Deadline, StoredKind, VehicleType } from '#/lib/deadlines'
import DocumentManager from '../../components/DocumentManager'
import VehicleCosts from '../../components/VehicleCosts'
import ConfirmDialog from '../../components/ConfirmDialog'
import IssueManager from '../../components/IssueManager'
import LicensePlate from '../../components/LicensePlate'
import {
  bayStateTone,
  nextDeadline,
  vehicleBayState,
} from '../../components/VehicleTable'
import BayIcon from '../../components/BayIcon'
import type { VehicleRow } from '../../components/VehicleTable'
import { DeadlineDialog, OdometerDialog } from '../../components/QuickEdit'
import RecordManager from '../../components/RecordManager'
import PageMeta from '../../components/PageMeta'
import OverflowMenu from '../../components/OverflowMenu'
import Skeleton from '../../components/Skeleton'
import { Alert } from '../../components/ui/alert'
import { CountBadge } from '../../components/ui/badge'
import { Button, buttonVariants } from '../../components/ui/button'
import { EmptyState } from '../../components/ui/empty-state'
import { SectionTitle } from '../../components/ui/section'
import { useTranslation } from 'react-i18next'
import { and, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm'
import { useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'

const checkAuth = createServerFn({ method: 'GET' }).handler(async () => {
  const { useAppSession } = await import('#/lib/session.server')
  const session = await useAppSession()
  return session.data.userId ?? null
})

const getVehicle = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data: id }) => {
    const { useAppSession } = await import('#/lib/session.server')
    const session = await useAppSession()
    if (!session.data.userId) return null

    const vehicle = await db.query.vehicles.findFirst({
      where: eq(vehicles.id, id),
    })

    if (!vehicle || vehicle.userId !== session.data.userId) return null
    return withDeadlineData(vehicle)
  })

const getVehicleStats = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data: id }) => {
    const { useAppSession } = await import('#/lib/session.server')
    const session = await useAppSession()
    if (!session.data.userId) return null

    const vehicle = await db.query.vehicles.findFirst({
      where: eq(vehicles.id, id),
      columns: { id: true, userId: true, odometerKm: true },
    })
    if (!vehicle || vehicle.userId !== session.data.userId) return null

    const [activeIssues, documentCount, lastOdometerRecord, recordRows] =
      await Promise.all([
        db
          .select({
            title: issues.title,
            status: issues.status,
            severity: issues.severity,
            reportedOn: issues.reportedOn,
          })
          .from(issues)
          .where(openIssuesFilter(id)),
        db.$count(documents, eq(documents.vehicleId, id)),
        db.query.vehicleRecords.findFirst({
          where: and(
            eq(vehicleRecords.vehicleId, id),
            isNotNull(vehicleRecords.odometerKm),
          ),
          columns: { performedOn: true, createdAt: true, odometerKm: true },
          orderBy: sql`coalesce(${vehicleRecords.performedOn}, ${vehicleRecords.createdAt}) desc`,
        }),
        db
          .select({
            id: vehicleRecords.id,
            description: sql<string>`left(${vehicleRecords.description}, 200)`,
            date: sql<string>`coalesce(${vehicleRecords.performedOn}, ${vehicleRecords.createdAt}::date)::text`,
            cost: vehicleRecords.cost,
          })
          .from(vehicleRecords)
          .where(eq(vehicleRecords.vehicleId, id))
          .orderBy(
            sql`coalesce(${vehicleRecords.performedOn}, ${vehicleRecords.createdAt}::date) desc`,
            desc(vehicleRecords.createdAt),
          ),
      ])

    return {
      activeIssues: activeIssues,
      records: recordRows,
      documents: documentCount,
      // Only when that record is where the current mileage comes from.
      lastOdometerAt:
        lastOdometerRecord &&
        lastOdometerRecord.odometerKm === vehicle.odometerKm
          ? (lastOdometerRecord.performedOn ??
            lastOdometerRecord.createdAt.toISOString())
          : null,
    }
  })

function openIssuesFilter(vehicleId: string) {
  return and(
    eq(issues.vehicleId, vehicleId),
    inArray(issues.status, ['open', 'in_progress']),
  )
}

const deleteVehicle = createServerFn({ method: 'POST' })
  .validator(vehicleIdSchema)
  .handler(async ({ data: id }) => {
    const { useAppSession } = await import('#/lib/session.server')
    const session = await useAppSession()
    if (!session.data.userId) throw new Error('Not authenticated')

    const vehicle = await db.query.vehicles.findFirst({
      where: eq(vehicles.id, id),
    })

    if (!vehicle || vehicle.userId !== session.data.userId) {
      throw new Error('Not found')
    }

    const { deleteVehicleCascade } = await import('#/lib/documents')
    await deleteVehicleCascade(id)
    return { success: true }
  })

const TAB_KEYS = ['info', 'records', 'issues', 'documents'] as const
type TabKey = (typeof TAB_KEYS)[number]

function isTabKey(value: unknown): value is TabKey {
  return (
    typeof value === 'string' && (TAB_KEYS as readonly string[]).includes(value)
  )
}

export const Route = createFileRoute('/vehicles/$vehicleId')({
  // `add` opens a new entry on the records or issues tab.
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: TabKey; add?: true } => ({
    ...(isTabKey(search.tab) ? { tab: search.tab } : {}),
    ...(search.add === true ? { add: true } : {}),
  }),
  beforeLoad: async ({ params }) => {
    const userId = await checkAuth()
    if (!userId) throw redirect({ to: '/login' })

    const parsedId = vehicleIdSchema.safeParse(params.vehicleId)
    if (!parsedId.success) throw redirect({ to: '/' })

    const vehicle = await getVehicle({ data: parsedId.data })
    if (!vehicle) throw redirect({ to: '/' })

    const stats = await getVehicleStats({ data: parsedId.data })

    return {
      vehicle,
      stats: stats ?? {
        activeIssues: [],
        records: [],
        documents: 0,
        lastOdometerAt: null,
      },
    }
  },
  component: VehicleDetailPage,
  pendingComponent: VehicleDetailSkeleton,
})

function VehicleDetailSkeleton() {
  const { t } = useTranslation()
  return (
    <main className="page-wrap px-4 pt-8 pb-12">
      <PageMeta title={t('common.loading')} description={t('meta.home')} />
      <p className="sr-only">{t('common.loading')}</p>
      <Skeleton className="mt-2 mb-8 h-5 w-28" />
      <div className="mb-8 flex items-center gap-4 sm:gap-5">
        <Skeleton className="size-14 sm:size-16" />
        <div>
          <Skeleton className="h-10 w-48" />
          <Skeleton className="mt-2 h-8 w-32" />
        </div>
      </div>
      <Skeleton className="mb-8 h-12 w-full" />
      <Skeleton className="mb-6 h-9 w-full" />
      <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Skeleton className="h-72" />
        <Skeleton className="h-48" />
      </div>
    </main>
  )
}

/** One deadline: bay state, name, due date or mileage, and time left. */
function DeadlineLine({
  deadline,
  odometerKm,
  onEdit,
}: {
  deadline: Deadline
  odometerKm: number | null
  /** Makes the row a button that changes the date. */
  onEdit?: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const distance = (km: number) => formatDistance(km, locale, unit)
  const info = deadlineInfo(deadline, odometerKm)
  const state =
    info.status === 'overdue'
      ? 'overdue'
      : info.status === 'soon'
        ? 'soon'
        : 'ok'
  const due = [
    deadline.date ? formatDate(deadline.date, locale) : null,
    deadline.km !== null ? distance(deadline.km) : null,
  ]
    .filter(Boolean)
    .join(` ${t('vehicleForm.service.or')} `)

  const content = (
    <>
      <BayIcon state={state} className="size-5 text-foreground" />
      <span className="min-w-0 text-sm font-medium text-foreground">
        {deadlineName(deadline, t)}
        {deadline.computed && (
          <span className="ml-2 text-xs font-normal text-muted-foreground max-sm:hidden">
            {t('vehicleDetail.fromPlan')}
          </span>
        )}
      </span>
      {/* Phone: due date wraps under the name; desktop: its own column. */}
      <span className="col-start-2 row-start-2 text-sm text-muted-foreground tabular-nums sm:col-start-3 sm:row-start-1 sm:text-right sm:text-foreground">
        {due}
        {onEdit && <span className="sr-only">, {t('common.edit')}</span>}
        {deadline.estimatedDate && info.by === 'km' && (
          <span className="ml-2 text-xs text-muted-foreground sm:ml-0 sm:block">
            ≈ {formatDate(deadline.estimatedDate, locale)}
          </span>
        )}
      </span>
      <span
        className={`col-start-3 row-start-1 text-right text-sm whitespace-nowrap tabular-nums sm:col-start-4 ${info.status === 'ok' ? 'text-muted-foreground' : `font-semibold ${bayStateTone[state]}`}`}
      >
        {relativeDeadline(info, t, distance, true)}
      </span>
      {onEdit && (
        <SquarePen
          aria-hidden="true"
          className="hidden size-4 text-faint transition-colors group-hover:text-foreground sm:block"
        />
      )}
    </>
  )
  const layout =
    'grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3 text-left sm:grid-cols-[auto_minmax(0,1fr)_auto_7rem_1rem]'

  return onEdit ? (
    <button
      type="button"
      onClick={onEdit}
      className={`group cursor-pointer transition-colors outline-none first:rounded-t-lg last:rounded-b-lg hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${layout}`}
    >
      {content}
    </button>
  ) : (
    <div className={layout}>{content}</div>
  )
}

/** Something not filled in yet, with the action that fills it. */
function MissingLine({
  label,
  action,
  onClick,
}: {
  label: ReactNode
  action: string
  onClick: () => void
}) {
  return (
    <div className="flex items-center gap-3 py-1.5 pr-1.5 pl-4">
      <BayIcon state="open" className="size-5 text-faint" />
      <span className="min-w-0 flex-1 text-sm text-muted-foreground">
        {label}
      </span>
      <Button variant="ghost" onClick={onClick} className="text-link">
        <Plus aria-hidden="true" />
        {action}
      </Button>
    </div>
  )
}

/** Last logged service, as history (not a deadline). */
function LastServiceLine({
  date,
  km,
  onOpen,
}: {
  date: string | null
  km: number | null
  /** Shows the service records. */
  onOpen: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition-colors outline-none last:rounded-b-lg hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <BayIcon state="open" className="size-5 text-faint" />
      <span className="min-w-0 flex-1 text-sm font-medium text-muted-foreground">
        {t('vehicleForm.service.last')}
      </span>
      <span className="ml-auto text-right text-sm text-muted-foreground tabular-nums">
        {[
          date ? formatDate(date, locale) : null,
          km !== null ? formatDistance(km, locale, unit) : null,
        ]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </button>
  )
}

const quickAction =
  'max-sm:h-14 max-sm:flex-col max-sm:gap-1 max-sm:px-1 max-sm:text-xs'

function QuickLabel({ short, full }: { short: string; full: string }) {
  return (
    <>
      <span className="sm:hidden">{short}</span>
      <span className="max-sm:hidden">{full}</span>
    </>
  )
}

function VehicleDetailPage() {
  const { vehicle, stats } = Route.useRouteContext()
  const { tab: tabParam, add = false } = Route.useSearch()
  const tab: TabKey = tabParam ?? 'info'
  const navigate = useNavigate({ from: Route.fullPath })
  const { t } = useTranslation()
  const [error, setError] = useState('')
  const [odometerOpen, setOdometerOpen] = useState(false)
  const [editingDeadline, setEditingDeadline] = useState<Deadline | null>(null)
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)

  const tabs: {
    key: TabKey
    label: string
    Icon: typeof Info
    count?: number
    accent?: boolean
  }[] = [
    { key: 'info', label: t('vehicle.tabs.info'), Icon: Info },
    {
      key: 'records',
      label: t('vehicle.tabs.records'),
      Icon: ClipboardList,
      count: stats.records.length,
    },
    {
      key: 'issues',
      label: t('vehicle.tabs.issues'),
      Icon: TriangleAlert,
      count: stats.activeIssues.length,
      accent: true,
    },
    {
      key: 'documents',
      label: t('vehicle.tabs.documents'),
      Icon: Receipt,
      count: stats.documents,
    },
  ]

  const selectTab = (key: TabKey) => {
    if (key === tab) return
    navigate({ search: { tab: key } })
  }
  const openServicePlan = () =>
    void navigate({
      to: '/vehicles/$vehicleId/edit',
      params: { vehicleId: vehicle.id },
      search: { focus: 'serviceIntervalKm' },
    })
  const startAdding = (key: 'records' | 'issues') =>
    void navigate({ search: { tab: key, add: true } })
  // Drop `add` once the form is open, so Back or a reload does not reopen it.
  const addStarted = () =>
    void navigate({ search: { tab }, replace: true, resetScroll: false })

  const handleTabKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    key: TabKey,
  ) => {
    const index = TAB_KEYS.indexOf(key)
    let next: number
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (index + 1) % TAB_KEYS.length
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (index - 1 + TAB_KEYS.length) % TAB_KEYS.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = TAB_KEYS.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    const target = TAB_KEYS[next]
    selectTab(target)
    document.getElementById(`tab-${target}`)?.focus()
  }

  const bayState = vehicleBayState(vehicle, stats.activeIssues)
  const hasLeasing =
    vehicle.leasingAmount !== null || vehicle.residualValue !== null
  const deadlines = deadlinesOf(vehicle)
  const present = new Set<string>(deadlines.map((item) => item.kind))
  const vehicleType = (
    vehicle.vehicleType in SUGGESTED_KINDS ? vehicle.vehicleType : 'car'
  ) as VehicleType
  const missingKinds: Array<StoredKind | 'kasko' | 'traffic'> = [
    ...SUGGESTED_KINDS[vehicleType].filter((kind) => !present.has(kind)),
    ...(['traffic'] as const).filter((kind) => !present.has(kind)),
  ]
  const hasServicePlan =
    !present.has('service') &&
    (vehicle.serviceIntervalKm !== null ||
      vehicle.serviceIntervalMonths !== null)
  // A plan without a logged service has nothing to count from yet.
  const planWaiting = hasServicePlan && !vehicle.lastService
  const hasDeadlines = deadlines.length > 0 || vehicle.lastService !== null
  const hasCosts =
    stats.records.length > 0 ||
    hasLeasing ||
    vehicle.policies.some((policy) => policy.amount !== null)
  const hasDetails =
    hasDeadlines || missingKinds.length > 0 || hasCosts || !!vehicle.notes
  const handleDelete = async () => {
    setConfirmDeleteOpen(false)
    setError('')
    try {
      await deleteVehicle({ data: vehicle.id })
      window.location.href = '/'
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('vehicleDetail.deleteError'))
    }
  }

  const overflowMenu = (
    <OverflowMenu
      variant="outline"
      label={t('vehicleDetail.menuLabel')}
      items={[
        {
          key: 'delete',
          label: t('common.delete'),
          Icon: Bin,
          destructive: true,
          onClick: () => setConfirmDeleteOpen(true),
        },
      ]}
    />
  )

  return (
    <main className="page-wrap px-4 pt-6 pb-12">
      <PageMeta
        title={`${vehicle.name}, ${vehicle.licensePlate}`}
        description={t('meta.vehicle', {
          name: vehicle.name,
          plate: vehicle.licensePlate,
        })}
      />
      <div>
        <div className="mb-3 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground no-underline transition hover:text-foreground"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            {t('common.backToFleet')}
          </Link>
          <div className="sm:hidden">{overflowMenu}</div>
        </div>

        <Alert className="mb-6">{error}</Alert>

        <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-4 sm:gap-5">
            <BayIcon
              state={bayState}
              className="size-14 text-foreground sm:size-16"
              title={t(`dashboard.board.${bayState}`)}
            />
            <div className="min-w-0">
              <h1 className="line-clamp-2 text-3xl wrap-anywhere sm:text-4xl">
                {vehicle.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <LicensePlate
                  value={vehicle.licensePlate}
                  country={vehicle.country}
                  size="lg"
                />
                <span
                  className={`text-sm font-semibold ${bayStateTone[bayState]}`}
                >
                  {t(`dashboard.board.${bayState}`)}
                </span>
              </div>
            </div>
          </div>
          {/* Phones: one row of four, icon above a short word. */}
          <div className="grid w-full grid-cols-4 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
            <Button
              variant="outline"
              onClick={() => startAdding('records')}
              aria-label={t('vehicleDetail.logService')}
              className={quickAction}
            >
              <Wrench aria-hidden="true" />
              <QuickLabel
                short={t('vehicleDetail.quick.service')}
                full={t('vehicleDetail.logService')}
              />
            </Button>
            <Button
              variant="outline"
              onClick={() => setOdometerOpen(true)}
              aria-label={t('vehicleDetail.updateOdometer')}
              className={quickAction}
            >
              <Gauge aria-hidden="true" />
              <QuickLabel
                short={t('vehicleDetail.quick.mileage')}
                full={t('vehicleDetail.updateOdometer')}
              />
            </Button>
            <Button
              variant="outline"
              onClick={() => startAdding('issues')}
              aria-label={t('issues.add')}
              className={quickAction}
            >
              <TriangleAlert aria-hidden="true" />
              <QuickLabel
                short={t('vehicleDetail.quick.issue')}
                full={t('issues.add')}
              />
            </Button>
            <Link
              to="/vehicles/$vehicleId/edit"
              params={{ vehicleId: vehicle.id }}
              className={buttonVariants({
                variant: 'outline',
                className: quickAction,
              })}
            >
              <SquarePen aria-hidden="true" className="size-4" />
              {t('common.edit')}
            </Link>
            <div className="hidden sm:block">{overflowMenu}</div>
          </div>
        </header>

        <VehicleFacts
          vehicle={vehicle}
          lastOdometerAt={stats.lastOdometerAt}
          activeIssues={stats.activeIssues}
          onAddOdometer={() => setOdometerOpen(true)}
        />

        <div
          className="-mx-4 mb-6 flex gap-1 overflow-x-auto px-4 shadow-[inset_0_-1px_0_var(--border)] sm:mx-0 sm:gap-6 sm:px-0"
          role="tablist"
          aria-label={t('vehicle.tabs.listLabel')}
        >
          {tabs.map(({ key, label, Icon, count, accent }) => {
            const active = key === tab
            return (
              <button
                key={key}
                type="button"
                role="tab"
                id={`tab-${key}`}
                aria-controls="vehicle-panel"
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                onClick={() => selectTab(key)}
                onKeyDown={(event) => handleTabKeyDown(event, key)}
                className={`flex shrink-0 cursor-pointer items-center gap-2 border-b-2 px-2 pt-1 pb-3 text-sm font-medium whitespace-nowrap max-sm:min-h-11 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-0 ${
                  active
                    ? 'border-brand text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                <Icon
                  aria-hidden="true"
                  className="size-4 shrink-0 max-sm:hidden"
                />
                {label}
                {count ? (
                  <CountBadge accent={accent}>{count}</CountBadge>
                ) : null}
              </button>
            )
          })}
        </div>

        <div
          role="tabpanel"
          id="vehicle-panel"
          aria-labelledby={`tab-${tab}`}
          tabIndex={tab === 'info' ? 0 : undefined}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {tab === 'info' && (
            <>
              {hasDetails ? (
                <div className="grid gap-x-10 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                  {(hasDeadlines || missingKinds.length > 0) && (
                    <section className="min-w-0">
                      <SectionTitle icon={<Calendar aria-hidden="true" />}>
                        {t('vehicleDetail.deadlines')}
                      </SectionTitle>
                      <div className="divide-y divide-border rounded-lg border border-border bg-card">
                        {deadlines.map((deadline, index) => (
                          <DeadlineLine
                            key={`${deadline.kind}-${index}`}
                            deadline={deadline}
                            odometerKm={vehicle.odometerKm}
                            // The computed service follows from its plan.
                            onEdit={
                              deadline.computed
                                ? openServicePlan
                                : () => setEditingDeadline(deadline)
                            }
                          />
                        ))}
                        {missingKinds.map((kind) => (
                          <MissingLine
                            key={kind}
                            label={deadlineName({ kind }, t)}
                            action={t('vehicleDetail.addDate')}
                            onClick={() =>
                              setEditingDeadline({ kind, date: null, km: null })
                            }
                          />
                        ))}
                        {vehicle.lastService && (
                          <LastServiceLine
                            date={vehicle.lastService.date}
                            km={vehicle.lastService.km}
                            onOpen={() => selectTab('records')}
                          />
                        )}
                        {!hasServicePlan &&
                          !present.has('service') &&
                          !vehicle.lastService && (
                            <MissingLine
                              label={t('vehicleForm.service.title')}
                              action={t('vehicleDetail.setPlan')}
                              onClick={openServicePlan}
                            />
                          )}
                        {planWaiting && (
                          <MissingLine
                            label={t('vehicleDetail.planWaiting')}
                            action={t('vehicleDetail.logService')}
                            onClick={() => startAdding('records')}
                          />
                        )}
                      </div>
                    </section>
                  )}

                  <div className="space-y-10">
                    {hasCosts && (
                      <VehicleCosts vehicle={vehicle} records={stats.records} />
                    )}

                    {vehicle.notes && (
                      <div className="flex gap-3 rounded-lg border border-border bg-card px-4 py-3">
                        <StickyNote
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-faint"
                        />
                        <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                          {vehicle.notes}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <EmptyState
                  title={t('vehicleDetail.noDetailsTitle')}
                  description={t('vehicleDetail.noDetailsDesc')}
                  action={
                    <Link
                      to="/vehicles/$vehicleId/edit"
                      params={{ vehicleId: vehicle.id }}
                      className={buttonVariants({ size: 'lg' })}
                    >
                      <SquarePen aria-hidden="true" />
                      {t('vehicleDetail.addDetails')}
                    </Link>
                  }
                />
              )}
            </>
          )}

          {tab === 'records' && (
            <RecordManager
              vehicleId={vehicle.id}
              currentOdometerKm={vehicle.odometerKm}
              startOpen={add}
              onStarted={addStarted}
              serviceNeedsKm={vehicle.serviceIntervalKm !== null}
            />
          )}
          {tab === 'issues' && (
            <IssueManager
              vehicleId={vehicle.id}
              currentOdometerKm={vehicle.odometerKm}
              startOpen={add}
              onStarted={addStarted}
            />
          )}
          {tab === 'documents' && <DocumentManager vehicleId={vehicle.id} />}
        </div>
      </div>

      {odometerOpen && (
        <OdometerDialog
          vehicleId={vehicle.id}
          odometerKm={vehicle.odometerKm}
          onClose={() => setOdometerOpen(false)}
        />
      )}
      {editingDeadline && (
        <DeadlineDialog
          vehicleId={vehicle.id}
          deadline={editingDeadline}
          onClose={() => setEditingDeadline(null)}
        />
      )}
      {confirmDeleteOpen && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('vehicleDetail.confirmDelete', {
            name: vehicle.name,
            plate: vehicle.licensePlate,
          })}
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmDeleteOpen(false)}
        />
      )}
    </main>
  )
}

type FactIssue = Pick<
  ActiveIssue,
  'title' | 'status' | 'severity' | 'reportedOn'
>
const SEVERITIES: readonly string[] = ISSUE_SEVERITIES
const factClass = 'flex min-w-0 flex-wrap items-baseline gap-x-2'

/** The worst open issue, the next deadline, the mileage and the year. */
function VehicleFacts({
  vehicle,
  lastOdometerAt,
  activeIssues,
  onAddOdometer,
}: {
  vehicle: VehicleRow
  lastOdometerAt: string | null | undefined
  activeIssues: FactIssue[]
  onAddOdometer: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const deadline = nextDeadline(vehicle)
  const info = deadline ? deadlineInfo(deadline, vehicle.odometerKm) : null
  const status = info?.status ?? 'none'
  const distance = (km: number) => formatDistance(km, locale, unit)
  const tone =
    status === 'overdue'
      ? 'text-destructive'
      : status === 'soon'
        ? 'text-warning'
        : 'text-foreground'

  const issue = [...activeIssues]
    .sort(
      (a, b) => SEVERITIES.indexOf(b.severity) - SEVERITIES.indexOf(a.severity),
    )
    .at(0)

  return (
    <dl className="mb-4 flex flex-wrap gap-x-10 gap-y-1.5 border-t border-border pt-3 text-sm max-sm:gap-x-6">
      {issue && (
        <div className={`${factClass} max-sm:w-full`}>
          <dt className="text-muted-foreground">
            {issue.status === 'in_progress'
              ? t('dashboard.board.service')
              : t('dashboard.attention.severity', {
                  severity: t(`issues.severities.${issue.severity}`),
                })}
          </dt>
          <dd className="min-w-0">
            <Link
              to="/vehicles/$vehicleId"
              params={{ vehicleId: vehicle.id }}
              search={{ tab: 'issues' }}
              className={`line-clamp-1 font-display text-base font-bold wrap-anywhere underline-offset-4 hover:underline ${issue.status !== 'in_progress' && issue.severity !== 'low' ? 'text-destructive' : 'text-foreground'}`}
            >
              {issue.title}
            </Link>
          </dd>
          {activeIssues.length > 1 && (
            <dd className="text-muted-foreground">
              {t('dashboard.board.more', { count: activeIssues.length - 1 })}
            </dd>
          )}
        </div>
      )}
      {deadline && info && (
        // Reads as a sentence: "Inspection in 7 days", then the date.
        <div className={`${factClass} max-sm:w-full`}>
          <dt className="text-muted-foreground">
            <span className="sr-only">
              {t('dashboard.table.nextDeadline')}:{' '}
            </span>
            {deadlineName(deadline, t)}
          </dt>
          <dd
            className={`font-display text-base font-bold tabular-nums ${tone}`}
          >
            {relativeDeadline(info, t, distance)}
          </dd>
          <dd className="text-muted-foreground tabular-nums">
            {dueText(deadline, info, locale, distance)}
          </dd>
        </div>
      )}
      <div className={factClass}>
        <dt className="text-muted-foreground">{t('vehicleDetail.odometer')}</dt>
        <dd className="font-display text-base font-bold tabular-nums">
          {vehicle.odometerKm === null ? (
            <button
              type="button"
              onClick={onAddOdometer}
              className="cursor-pointer font-sans text-sm font-medium text-link hover:underline"
            >
              {t('vehicleDetail.addOdometer')}
            </button>
          ) : (
            distance(vehicle.odometerKm)
          )}
        </dd>
        {lastOdometerAt && (
          <dd className="text-muted-foreground">
            {t('vehicleDetail.odometerAsOf', {
              date: formatDate(lastOdometerAt, locale),
            })}
          </dd>
        )}
      </div>
      {vehicle.year !== null && (
        <div className={factClass}>
          <dt className="text-muted-foreground">{t('vehicle.fields.year')}</dt>
          <dd className="font-display text-base font-bold tabular-nums">
            {vehicle.year}
          </dd>
        </div>
      )}
    </dl>
  )
}
