import {
  Bin,
  Calendar,
  Check,
  CircleCheck,
  Gauge,
  Plus,
  SlidersHorizontal,
  SquarePen,
  X,
} from '@keyline-icons/react'
import { useRouter } from '@tanstack/react-router'
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  filterFn_equalsString,
  globalFilteringFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import type { Row } from '@tanstack/react-table'
import { createServerFn } from '@tanstack/react-start'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDistanceUnit } from '#/lib/auth-context'
import {
  distanceInputToKm,
  formatDate,
  formatDistance,
  kmToDistanceInput,
  todayIso,
  useLocale,
} from '#/lib/dates'
import { ISSUE_SEVERITIES, ISSUE_STATUSES } from '#/lib/issue-types'
import type { VehicleIssueEntry } from '#/lib/issues'
import {
  createIssueSchema,
  issueIdInputSchema,
  updateIssueSchema,
} from '#/lib/schemas/issue'
import { vehicleIdSchema } from '#/lib/schemas/vehicle'
import { fieldErrorMessage, serverErrorMessage } from '#/lib/zod-issues'
import { mileageJump } from '#/lib/mileage'
import RecordLinkField from './RecordLinkField'
import DocumentLinkField from './DocumentLinkField'
import type { LinkableDocument } from './DocumentLinkField'
import LeaveGuard, { DiscardDialog } from './LeaveGuard'
import ConfirmDialog from './ConfirmDialog'
import FilePreviewModal, { isPreviewable } from './FilePreviewModal'
import OverflowMenu from './OverflowMenu'
import DocThumb from './DocThumb'
import { downloadDocument } from '#/lib/document-url'
import Skeleton from './Skeleton'
import { Field } from './form/fields'
import { Alert } from './ui/alert'
import { Badge, CountBadge } from './ui/badge'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { EmptyState } from './ui/empty-state'
import {
  Checkbox,
  Input,
  SearchInput,
  Select,
  Textarea,
  labelClass,
} from './ui/input'
import { Segmented } from './ui/segmented'
import type { BadgeVariant } from './ui/badge'

const getVehicleIssues = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data }) => {
    const { getVehicleIssues: getIssues } = await import('#/lib/issues')
    return getIssues(data)
  })

const getVehicleDocuments = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data }) => {
    const { getVehicleDocumentsWithUsage: getDocs } =
      await import('#/lib/documents')
    return getDocs(data)
  })

const getVehicleRecords = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data }) => {
    const { getVehicleRecords: getRecords } = await import('#/lib/records')
    return getRecords(data)
  })

const createIssue = createServerFn({ method: 'POST' })
  .validator(createIssueSchema)
  .handler(async ({ data }) => {
    const { createIssue: create } = await import('#/lib/issues')
    return create(data)
  })

const updateIssue = createServerFn({ method: 'POST' })
  .validator(updateIssueSchema)
  .handler(async ({ data }) => {
    const { updateIssue: update } = await import('#/lib/issues')
    return update(data)
  })

const deleteIssue = createServerFn({ method: 'POST' })
  .validator(issueIdInputSchema)
  .handler(async ({ data }) => {
    const { deleteIssue: remove } = await import('#/lib/issues')
    return remove(data)
  })

type DocLink = VehicleIssueEntry['documents'][number]

// Severity is filled and status outlined, so the two never look alike.
const STATUS_BADGES: Record<string, BadgeVariant> = {
  open: 'accent',
  in_progress: 'outline',
  resolved: 'quiet',
  dismissed: 'quiet',
}

const SEVERITY_BADGES: Record<string, BadgeVariant> = {
  low: 'neutral',
  medium: 'neutral',
  high: 'neutral',
  critical: 'solid',
}

const issueFeatures = tableFeatures({
  columnFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  globalFilteringFeature,
  filterFns: { equalsString: filterFn_equalsString },
})

const issueColumnHelper = createColumnHelper<
  typeof issueFeatures,
  VehicleIssueEntry
>()

const issueColumns = issueColumnHelper.columns([
  issueColumnHelper.accessor('status', {
    id: 'status',
    filterFn: 'equalsString',
  }),
  issueColumnHelper.accessor('severity', {
    id: 'severity',
    filterFn: 'equalsString',
  }),
])

function issueSearchFilterFn(
  row: Row<typeof issueFeatures, VehicleIssueEntry>,
  _columnId: string,
  filterValue: unknown,
): boolean {
  const query = String(filterValue ?? '')
    .trim()
    .toLowerCase()
  if (!query) return true
  const issue = row.original
  return (
    issue.title.toLowerCase().includes(query) ||
    (issue.description ?? '').toLowerCase().includes(query)
  )
}

function IssueCardSkeleton() {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex gap-2">
        <Skeleton className="h-5 w-16 rounded-full" />
        <Skeleton className="h-5 w-14 rounded-full" />
      </div>
      <Skeleton className="mt-2.5 h-4 w-2/3" />
      <Skeleton className="mt-2 h-3 w-full" />
      <Skeleton className="mt-1.5 h-3 w-4/5" />
    </div>
  )
}

function FilterChips({
  label,
  allLabel,
  value,
  onValueChange,
  options,
}: {
  label: string
  allLabel: string
  value: string
  onValueChange: (value: string) => void
  options: Array<{ value: string; label: string }>
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-1.5"
    >
      <span className="mr-1 text-sm text-muted-foreground">{label}</span>
      {[{ value: '', label: allLabel }, ...options].map((option) => (
        <Button
          key={option.value}
          variant={option.value === value ? 'default' : 'outline'}
          aria-pressed={option.value === value}
          onClick={() => onValueChange(option.value)}
          className="rounded-full px-3 font-medium"
        >
          {option.label}
        </Button>
      ))}
    </div>
  )
}

const FIELD_IDS = {
  title: 'issue-title',
  description: 'issue-description',
  severity: 'issue-severity',
  status: 'issue-status',
  reportedOn: 'issue-reported-on',
  resolvedOn: 'issue-resolved-on',
  odometerKm: 'issue-odometer',
} as const

const FIELD_ORDER = [
  'title',
  'description',
  'severity',
  'status',
  'reportedOn',
  'resolvedOn',
  'odometerKm',
] as const

type FieldKey = (typeof FIELD_ORDER)[number]
type FieldErrors = Partial<Record<FieldKey, string>>

export default function IssueManager({
  vehicleId,
  currentOdometerKm,
  startOpen = false,
  onStarted,
}: {
  vehicleId: string
  currentOdometerKm: number | null
  /** Open a new issue right away ("Report issue" on the vehicle page). */
  startOpen?: boolean
  onStarted?: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const router = useRouter()
  const [entries, setEntries] = useState<VehicleIssueEntry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formOpen, setFormOpen] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [severity, setSeverity] = useState('medium')
  const [status, setStatus] = useState('open')
  const [issueView, setIssueView] = useState<'active' | 'closed' | 'all'>(
    'active',
  )
  const [reportedOn, setReportedOn] = useState(todayIso())
  const [resolvedOn, setResolvedOn] = useState('')
  const [odometerKm, setOdometerKm] = useState('')
  const [updateVehicleOdometer, setUpdateVehicleOdometer] = useState(true)
  const [docOptions, setDocOptions] = useState<LinkableDocument[]>([])
  const [recordOptions, setRecordOptions] = useState<
    Awaited<ReturnType<typeof getVehicleRecords>>
  >([])
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([])
  const [selectedRecordIds, setSelectedRecordIds] = useState<string[]>([])
  const [previewing, setPreviewing] = useState<DocLink | null>(null)
  const [saving, setSaving] = useState(false)
  // Typed or attached something since the form opened.
  const [dirty, setDirty] = useState(false)
  const [odometerConfirmOpen, setOdometerConfirmOpen] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  // Mileage the edited entry was stored with.
  const [originalKm, setOriginalKm] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<VehicleIssueEntry | null>(
    null,
  )
  const [pendingResolve, setPendingResolve] =
    useState<VehicleIssueEntry | null>(null)
  const [pendingFocus, setPendingFocus] = useState<'add' | 'title' | null>(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (pendingFocus === 'add') {
      if (addButtonRef.current) {
        addButtonRef.current.focus()
        setPendingFocus(null)
      }
      return
    }
    if (pendingFocus === 'title' && titleRef.current) {
      titleRef.current.focus()
      setPendingFocus(null)
    }
  }, [pendingFocus])

  const clearFieldError = (key: FieldKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const fieldA11y = (key: FieldKey) => ({
    'aria-invalid': fieldErrors[key] ? true : undefined,
    'aria-describedby': fieldErrors[key]
      ? `${FIELD_IDS[key]}-error`
      : undefined,
  })

  const refresh = async () => {
    setEntries(await getVehicleIssues({ data: vehicleId }))
  }

  useEffect(() => {
    if (loaded) return
    getVehicleIssues({ data: vehicleId })
      .then((result) => {
        setEntries(result)
        setLoaded(true)
      })
      .catch((err) => {
        setError(serverErrorMessage(err, t) ?? t('issues.loadError'))
      })
  }, [loaded, vehicleId, t])

  const loadOptions = async () => {
    try {
      const [docs, records] = await Promise.all([
        getVehicleDocuments({ data: vehicleId }),
        getVehicleRecords({ data: vehicleId }),
      ])
      setDocOptions(docs)
      setRecordOptions(records)
      const availableDocs = new Set(docs.map((doc) => doc.id))
      const availableRecords = new Set(records.map((record) => record.id))
      setSelectedDocIds((prev) => prev.filter((id) => availableDocs.has(id)))
      setSelectedRecordIds((prev) =>
        prev.filter((id) => availableRecords.has(id)),
      )
    } catch (err) {
      setDocOptions([])
      setRecordOptions([])
      setError(serverErrorMessage(err, t) ?? t('documents.loadError'))
    }
  }

  const resetForm = () => {
    setDirty(false)
    setOriginalKm(null)
    setEditingId(null)
    setTitle('')
    setDescription('')
    setSeverity('medium')
    setStatus('open')
    setReportedOn(todayIso())
    setResolvedOn('')
    setOdometerKm('')
    setUpdateVehicleOdometer(true)
    setSelectedDocIds([])
    setSelectedRecordIds([])
    setFieldErrors({})
  }

  const openCreate = async () => {
    setError('')
    resetForm()
    setOdometerKm(kmToDistanceInput(currentOdometerKm, unit))
    setOriginalKm(currentOdometerKm)
    setFormOpen(true)
    setPendingFocus('title')
    await loadOptions()
  }

  const start = useEffectEvent(() => {
    onStarted?.()
    // Keep what is already typed in an open form.
    if (formOpen) {
      setPendingFocus('title')
      return
    }
    void openCreate()
  })
  useEffect(() => {
    if (startOpen) start()
  }, [startOpen])

  const openEdit = async (issue: VehicleIssueEntry) => {
    setError('')
    setEditingId(issue.id)
    setTitle(issue.title)
    setDescription(issue.description ?? '')
    setSeverity(issue.severity)
    setStatus(issue.status)
    setReportedOn(issue.reportedOn)
    setResolvedOn(issue.resolvedOn ?? '')
    setOdometerKm(kmToDistanceInput(issue.odometerKm, unit))
    setOriginalKm(issue.odometerKm)
    setDirty(false)
    // The mileage noted back then, not today's reading.
    setUpdateVehicleOdometer(false)
    setDocOptions(issue.documents)
    setSelectedDocIds(issue.documents.map((doc) => doc.id))
    setSelectedRecordIds(issue.records.map((record) => record.id))
    setFieldErrors({})
    setFormOpen(true)
    setPendingFocus('title')
    await loadOptions()
  }

  const closeForm = () => {
    setFormOpen(false)
    resetForm()
    setPendingFocus('add')
  }

  const changeDocs = (ids: string[]) => {
    setDirty(true)
    setSelectedDocIds(ids)
  }

  const handleDocUploaded = (doc: LinkableDocument) => {
    setDocOptions((prev) =>
      prev.some((entry) => entry.id === doc.id) ? prev : [doc, ...prev],
    )
    setDirty(true)
    setSelectedDocIds((prev) => [...prev, doc.id])
  }

  const changeRecords = (ids: string[]) => {
    setDirty(true)
    setSelectedRecordIds(ids)
  }

  // An older, lower reading never moves the vehicle's mileage back.
  const enteredKm = distanceInputToKm(odometerKm, unit, originalKm)
  const lowerReading =
    enteredKm !== null &&
    currentOdometerKm !== null &&
    Number(enteredKm) < currentOdometerKm

  const handleSave = async (event: React.FormEvent, confirmed = false) => {
    event.preventDefault()
    if (saving) return
    setError('')

    const parsed = createIssueSchema.safeParse({
      vehicleId,
      title,
      description,
      severity,
      status,
      reportedOn,
      resolvedOn,
      odometerKm: distanceInputToKm(odometerKm, unit, originalKm) ?? '',
      updateVehicleOdometer: updateVehicleOdometer && !lowerReading,
      documentIds: selectedDocIds,
      recordIds: selectedRecordIds,
    })
    if (!parsed.success) {
      const next: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0]
        if (typeof key !== 'string' || !(key in FIELD_IDS)) continue
        const field = key as FieldKey
        if (next[field]) continue
        next[field] = fieldErrorMessage([issue], t) ?? t('validation.invalid')
      }
      setFieldErrors(next)
      const firstInvalid = FIELD_ORDER.find((key) => next[key])
      if (firstInvalid) {
        document.getElementById(FIELD_IDS[firstInvalid])?.focus()
      }
      return
    }
    setFieldErrors({})
    if (
      !confirmed &&
      parsed.data.updateVehicleOdometer &&
      enteredKm !== null &&
      mileageJump(currentOdometerKm, Number(enteredKm)) === 'higher'
    ) {
      setOdometerConfirmOpen(true)
      return
    }

    setSaving(true)
    try {
      const payload = {
        title: parsed.data.title,
        description: parsed.data.description ?? '',
        severity: parsed.data.severity,
        status: parsed.data.status,
        reportedOn: parsed.data.reportedOn ?? '',
        resolvedOn: parsed.data.resolvedOn ?? '',
        odometerKm:
          parsed.data.odometerKm === null ? '' : String(parsed.data.odometerKm),
        updateVehicleOdometer: parsed.data.updateVehicleOdometer,
        documentIds: parsed.data.documentIds,
        recordIds: parsed.data.recordIds,
      }
      if (editingId) {
        await updateIssue({ data: { id: editingId, ...payload } })
      } else {
        await createIssue({ data: { vehicleId, ...payload } })
      }
      // Issues decide the vehicle's status and the count on the tab.
      await router.invalidate()
      closeForm()
      await refresh()
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('issues.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    setPendingDelete(null)
    setError('')
    try {
      await deleteIssue({ data: { id } })
      if (editingId === id) closeForm()
      else if (!formOpen) setPendingFocus('add')
      await router.invalidate()
      await refresh()
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('issues.deleteError'))
    }
  }

  const handleResolve = async (issue: VehicleIssueEntry) => {
    setPendingResolve(null)
    setError('')
    try {
      const today = todayIso()
      await updateIssue({
        data: {
          id: issue.id,
          title: issue.title,
          description: issue.description ?? '',
          severity: issue.severity,
          status: 'resolved',
          reportedOn: issue.reportedOn,
          resolvedOn: issue.reportedOn > today ? issue.reportedOn : today,
          odometerKm: issue.odometerKm === null ? '' : String(issue.odometerKm),
          updateVehicleOdometer: false,
          documentIds: issue.documents.map((doc) => doc.id),
          recordIds: issue.records.map((record) => record.id),
        },
      })
      await router.invalidate()
      await refresh()
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('issues.saveError'))
    }
  }

  const handleDownload = async (doc: DocLink) => {
    setError('')
    try {
      downloadDocument(doc.id)
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('documents.downloadError'))
    }
  }

  const handleDocOpen = (doc: DocLink) => {
    if (isPreviewable(doc)) {
      setPreviewing(doc)
      return
    }
    void handleDownload(doc)
  }

  const openCount = entries.filter((entry) =>
    isActiveIssue(entry.status),
  ).length
  const closedCount = entries.length - openCount

  const table = useTable({
    features: issueFeatures,
    columns: issueColumns,
    data: entries,
    globalFilterFn: issueSearchFilterFn,
  })

  const statusColumn = table.getColumn('status')
  const severityColumn = table.getColumn('severity')
  const filteredRows = table.getRowModel().rows
  // Open work first: resolved/dismissed issues are one click away, not mixed in.
  const rows = filteredRows.filter((row) =>
    issueView === 'all'
      ? true
      : (issueView === 'active') === isActiveIssue(row.original.status),
  )
  const globalFilter = String(table.state.globalFilter ?? '')
  const statusFilter = String(statusColumn?.getFilterValue() ?? '')
  const severityFilter = String(severityColumn?.getFilterValue() ?? '')
  const filtersActive =
    globalFilter.trim() !== '' || statusFilter !== '' || severityFilter !== ''
  const activeFilterCount =
    (statusFilter !== '' ? 1 : 0) + (severityFilter !== '' ? 1 : 0)

  const showFilters = entries.length >= 8

  const clearFilters = () => {
    table.resetColumnFilters()
    table.resetGlobalFilter()
  }

  const filterChips = (
    <>
      <FilterChips
        label={t('issues.status')}
        allLabel={t('issues.filters.all')}
        value={statusFilter}
        onValueChange={(value) => statusColumn?.setFilterValue(value)}
        options={ISSUE_STATUSES.map((value) => ({
          value,
          label: t(`issues.statuses.${value}`),
        }))}
      />
      <FilterChips
        label={t('issues.severity')}
        allLabel={t('issues.filters.all')}
        value={severityFilter}
        onValueChange={(value) => severityColumn?.setFilterValue(value)}
        options={ISSUE_SEVERITIES.map((value) => ({
          value,
          label: t(`issues.severities.${value}`),
        }))}
      />
    </>
  )

  return (
    <div className="space-y-4">
      <Alert>{error}</Alert>

      {!formOpen && entries.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label={t('issues.views.label')}
              value={issueView}
              onValueChange={setIssueView}
              options={(
                [
                  ['active', openCount],
                  ['closed', closedCount],
                  ['all', entries.length],
                ] as const
              ).map(([value, count]) => ({
                value,
                count,
                label: t(`issues.views.${value}`),
              }))}
              className="w-full sm:w-auto"
            />
            {showFilters && (
              <>
                <SearchInput
                  id="issue-search"
                  label={t('issues.filters.search')}
                  value={globalFilter}
                  onValueChange={(value) => table.setGlobalFilter(value)}
                  className="w-auto flex-1 sm:w-72 sm:flex-none"
                />
                <Button
                  variant="outline"
                  onClick={() => setFiltersOpen(true)}
                  className="sm:hidden"
                >
                  <SlidersHorizontal aria-hidden="true" />
                  {t('issues.filters.open')}
                  {activeFilterCount > 0 && (
                    <CountBadge>{activeFilterCount}</CountBadge>
                  )}
                </Button>
              </>
            )}
            <Button
              ref={addButtonRef}
              onClick={() => void openCreate()}
              className="ml-auto hidden sm:inline-flex"
            >
              <Plus aria-hidden="true" />
              {t('issues.add')}
            </Button>
          </div>
          {showFilters && (
            <div className="hidden flex-wrap gap-x-6 gap-y-2 sm:flex">
              {filterChips}
            </div>
          )}
          {filtersActive && (
            <p className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              {t('issues.filters.showingCount', {
                shown: rows.length,
                total: entries.length,
              })}
              <Button variant="ghost" onClick={clearFilters}>
                <X aria-hidden="true" />
                {t('issues.filters.clear')}
              </Button>
            </p>
          )}
        </div>
      )}

      {filtersOpen && (
        <Dialog
          sheet
          label={t('issues.filters.open')}
          onClose={() => setFiltersOpen(false)}
          className="space-y-4 px-4 pt-5 pb-6"
        >
          {filterChips}
          <div className="flex gap-3 pt-2">
            {filtersActive && (
              <Button
                variant="outline"
                onClick={clearFilters}
                className="flex-1"
              >
                <X aria-hidden="true" />
                {t('issues.filters.clear')}
              </Button>
            )}
            <Button onClick={() => setFiltersOpen(false)} className="flex-1">
              {t('issues.filters.done')}
            </Button>
          </div>
        </Dialog>
      )}

      {formOpen && (
        <form
          onSubmit={handleSave}
          onChange={() => setDirty(true)}
          className="space-y-5 rounded-lg border border-border bg-card p-4 sm:p-5"
        >
          <h2 className="text-lg">
            {editingId ? t('issues.editTitle') : t('issues.addTitle')}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              className="sm:col-span-2"
              id="issue-title"
              label={t('issues.title')}
              error={fieldErrors.title}
            >
              <Input
                ref={titleRef}
                id="issue-title"
                type="text"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value)
                  clearFieldError('title')
                }}
                placeholder={t('issues.titlePlaceholder')}
                aria-required="true"
                {...fieldA11y('title')}
              />
            </Field>

            <Field
              className="sm:col-span-2"
              id="issue-description"
              label={t('issues.description')}
              error={fieldErrors.description}
            >
              <Textarea
                id="issue-description"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value)
                  clearFieldError('description')
                }}
                placeholder={t('issues.descriptionPlaceholder')}
                {...fieldA11y('description')}
              />
            </Field>

            <Field
              id="issue-severity"
              label={t('issues.severity')}
              error={fieldErrors.severity}
            >
              <Select
                id="issue-severity"
                value={severity}
                onChange={(event) => {
                  setSeverity(event.target.value)
                  clearFieldError('severity')
                }}
                {...fieldA11y('severity')}
              >
                <option value="low">{t('issues.severities.low')}</option>
                <option value="medium">{t('issues.severities.medium')}</option>
                <option value="high">{t('issues.severities.high')}</option>
                <option value="critical">
                  {t('issues.severities.critical')}
                </option>
              </Select>
            </Field>

            {editingId && (
              <Field
                id="issue-status"
                label={t('issues.status')}
                error={fieldErrors.status}
              >
                <Select
                  id="issue-status"
                  value={status}
                  onChange={(event) => {
                    const next = event.target.value
                    setStatus(next)
                    clearFieldError('status')
                    clearFieldError('resolvedOn')
                    if (next !== 'resolved') {
                      setResolvedOn('')
                    } else {
                      setResolvedOn((prev) => prev || todayIso())
                    }
                  }}
                  {...fieldA11y('status')}
                >
                  <option value="open">{t('issues.statuses.open')}</option>
                  <option value="in_progress">
                    {t('issues.statuses.in_progress')}
                  </option>
                  <option value="resolved">
                    {t('issues.statuses.resolved')}
                  </option>
                  <option value="dismissed">
                    {t('issues.statuses.dismissed')}
                  </option>
                </Select>
              </Field>
            )}

            <Field
              id="issue-reported-on"
              label={t('issues.reportedOn')}
              error={fieldErrors.reportedOn}
            >
              <Input
                id="issue-reported-on"
                type="date"
                value={reportedOn}
                onChange={(event) => {
                  setReportedOn(event.target.value)
                  clearFieldError('reportedOn')
                }}
                {...fieldA11y('reportedOn')}
              />
            </Field>

            {status === 'resolved' && (
              <Field
                id="issue-resolved-on"
                label={t('issues.resolvedOn')}
                error={fieldErrors.resolvedOn}
              >
                <Input
                  id="issue-resolved-on"
                  type="date"
                  value={resolvedOn}
                  onChange={(event) => {
                    setResolvedOn(event.target.value)
                    clearFieldError('resolvedOn')
                  }}
                  {...fieldA11y('resolvedOn')}
                />
              </Field>
            )}

            <div>
              <Field
                id="issue-odometer"
                label={t('issues.odometer', { unit })}
                error={fieldErrors.odometerKm}
              >
                <Input
                  id="issue-odometer"
                  type="number"
                  min={0}
                  step={1}
                  inputMode="numeric"
                  value={odometerKm}
                  onChange={(event) => {
                    setOdometerKm(event.target.value)
                    clearFieldError('odometerKm')
                  }}
                  placeholder={t('placeholders.odometer')}
                  {...fieldA11y('odometerKm')}
                />
              </Field>
              <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm text-muted-foreground">
                <Checkbox
                  checked={updateVehicleOdometer && !lowerReading}
                  disabled={lowerReading}
                  onChange={(event) =>
                    setUpdateVehicleOdometer(event.target.checked)
                  }
                  className="mt-0.5"
                />
                <span>{t('issues.updateVehicleOdometer')}</span>
              </label>
            </div>

            <fieldset className="min-w-0 sm:col-span-2">
              <legend className={labelClass}>{t('issues.documents')}</legend>
              <DocumentLinkField
                vehicleId={vehicleId}
                docs={docOptions}
                selectedIds={selectedDocIds}
                onChange={changeDocs}
                onUploaded={handleDocUploaded}
                onError={(message) => setError(message)}
              />
            </fieldset>

            {editingId && (
              <fieldset className="min-w-0 sm:col-span-2">
                <legend className={labelClass}>{t('issues.records')}</legend>
                <RecordLinkField
                  records={recordOptions}
                  selectedIds={selectedRecordIds}
                  onChange={changeRecords}
                />
              </fieldset>
            )}
          </div>

          <div className="flex gap-2">
            <Button type="submit" loading={saving}>
              <Check aria-hidden="true" />
              {saving ? t('issues.saving') : t('issues.save')}
            </Button>
            <Button
              variant="outline"
              onClick={() => (dirty ? setDiscarding(true) : closeForm())}
            >
              {t('common.cancel')}
            </Button>
          </div>
        </form>
      )}

      {!loaded && !formOpen && (
        <ul className="space-y-2">
          <li>
            <IssueCardSkeleton />
          </li>
          <li>
            <IssueCardSkeleton />
          </li>
          <li>
            <IssueCardSkeleton />
          </li>
        </ul>
      )}

      {loaded && entries.length === 0 && !formOpen && (
        <EmptyState
          title={t('issues.none')}
          action={
            <Button ref={addButtonRef} onClick={() => void openCreate()}>
              <Plus aria-hidden="true" />
              {t('issues.add')}
            </Button>
          }
        />
      )}

      {loaded && entries.length > 0 && rows.length === 0 && !formOpen && (
        <EmptyState
          icon={null}
          title={
            filtersActive
              ? t('issues.filters.noResults')
              : t(`issues.noneIn.${issueView}`)
          }
          action={
            filtersActive ? (
              <Button variant="outline" onClick={clearFilters}>
                <X aria-hidden="true" />
                {t('issues.filters.clear')}
              </Button>
            ) : (
              <Button variant="outline" onClick={() => setIssueView('all')}>
                {t('issues.showAll')}
              </Button>
            )
          }
        />
      )}

      {!formOpen && rows.length > 0 && (
        <ul className="space-y-2">
          {rows.map((row) => {
            const issue = row.original
            return (
              <li
                key={issue.id}
                className="rounded-lg border border-border bg-card px-4 py-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Badge variant={SEVERITY_BADGES[issue.severity]}>
                        {t(`issues.severities.${issue.severity}`)}
                      </Badge>
                      <Badge variant={STATUS_BADGES[issue.status]}>
                        {t(`issues.statuses.${issue.status}`)}
                      </Badge>
                      <span className="text-xs font-medium text-muted-foreground">
                        <Calendar
                          aria-hidden="true"
                          className="mr-1 inline size-3.5"
                        />
                        {formatDate(issue.reportedOn, locale)}
                        {issue.resolvedOn &&
                          ` → ${formatDate(issue.resolvedOn, locale)}`}
                      </span>
                      {issue.odometerKm !== null && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          <Gauge aria-hidden="true" className="size-3.5" />
                          {formatDistance(issue.odometerKm, locale, unit)}
                        </span>
                      )}
                    </p>
                    <p className="mt-1.5 text-sm font-semibold text-foreground">
                      {issue.title}
                    </p>
                    {issue.description && (
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                        {issue.description}
                      </p>
                    )}

                    {issue.records.length > 0 && (
                      <div className="mt-2.5">
                        <p className="text-xs font-semibold text-muted-foreground">
                          {t('issues.resolvedBy')}
                        </p>
                        <ul className="mt-1 space-y-1">
                          {issue.records.map((record) => (
                            <li
                              key={record.id}
                              className="text-xs text-muted-foreground"
                            >
                              <CircleCheck
                                aria-hidden="true"
                                className="mr-1 inline size-3.5 text-ok"
                              />
                              {record.description}
                              {record.performedOn &&
                                ` · ${formatDate(record.performedOn, locale)}`}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {issue.documents.length > 0 && (
                      <ul className="mt-2.5 flex flex-wrap gap-2">
                        {issue.documents.map((doc) => {
                          const docName = doc.label || doc.originalName
                          const openLabel = isPreviewable(doc)
                            ? t('documents.viewFile', { name: docName })
                            : t('issues.downloadDocument', { name: docName })
                          return (
                            <li key={doc.id}>
                              <button
                                type="button"
                                onClick={() => handleDocOpen(doc)}
                                title={openLabel}
                                aria-label={openLabel}
                                className="block size-20 overflow-hidden rounded border border-border bg-muted transition hover:border-foreground/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              >
                                <DocThumb doc={doc} />
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isActiveIssue(issue.status) && (
                      <Button
                        variant="outline"
                        onClick={() => setPendingResolve(issue)}
                        className="hidden sm:inline-flex"
                      >
                        <Check aria-hidden="true" />
                        {t('issues.markResolved')}
                      </Button>
                    )}
                    <OverflowMenu
                      className="-my-1.5 -mr-2"
                      label={t('issues.actionsMenu', { title: issue.title })}
                      items={[
                        {
                          key: 'edit',
                          label: t('common.edit'),
                          Icon: SquarePen,
                          onClick: () => void openEdit(issue),
                        },
                        {
                          key: 'delete',
                          label: t('common.delete'),
                          Icon: Bin,
                          destructive: true,
                          onClick: () => setPendingDelete(issue),
                        },
                      ]}
                    />
                  </div>
                </div>
                {isActiveIssue(issue.status) && (
                  <Button
                    variant="outline"
                    onClick={() => setPendingResolve(issue)}
                    className="mt-3 w-full sm:hidden"
                  >
                    <Check aria-hidden="true" />
                    {t('issues.markResolved')}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {pendingResolve && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('issues.resolveConfirm', { title: pendingResolve.title })}
          confirmLabel={t('issues.markResolved')}
          destructive={false}
          onConfirm={() => void handleResolve(pendingResolve)}
          onCancel={() => setPendingResolve(null)}
        />
      )}

      {pendingDelete && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('issues.deleteConfirm', { title: pendingDelete.title })}
          onConfirm={() => void handleDelete(pendingDelete.id)}
          onCancel={() => setPendingDelete(null)}
        />
      )}

      {odometerConfirmOpen && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('records.odometerConfirm')}
          confirmLabel={t('common.save')}
          destructive={false}
          onConfirm={() => {
            setOdometerConfirmOpen(false)
            void handleSave(
              new Event('submit') as unknown as React.FormEvent,
              true,
            )
          }}
          onCancel={() => setOdometerConfirmOpen(false)}
        />
      )}

      <LeaveGuard dirty={formOpen && dirty && !saving} />
      {discarding && (
        <DiscardDialog
          onConfirm={() => {
            setDiscarding(false)
            closeForm()
          }}
          onCancel={() => setDiscarding(false)}
        />
      )}

      {previewing && (
        <FilePreviewModal
          doc={previewing}
          onClose={() => setPreviewing(null)}
        />
      )}
    </div>
  )
}

function isActiveIssue(status: string) {
  return status === 'open' || status === 'in_progress'
}
