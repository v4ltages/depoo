import {
  Bin,
  Check,
  Gauge,
  Wrench,
  Plus,
  SquarePen,
  X,
} from '@keyline-icons/react'
import { useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDistanceUnit } from '#/lib/auth-context'
import {
  distanceInputToKm,
  formatDate,
  formatDistance,
  formatMoney,
  kmToDistanceInput,
  todayIso,
  useLocale,
} from '#/lib/dates'
import {
  createRecordSchema,
  recordIdSchema,
  updateRecordSchema,
} from '#/lib/schemas/record'
import { vehicleIdSchema } from '#/lib/schemas/vehicle'
import { fieldErrorMessage, serverErrorMessage } from '#/lib/zod-issues'
import { mileageJump } from '#/lib/mileage'
import { moneyToInput } from '#/lib/money'
import DocumentLinkField from './DocumentLinkField'
import type { LinkableDocument } from './DocumentLinkField'
import LeaveGuard, { DiscardDialog } from './LeaveGuard'
import DocThumb from './DocThumb'
import { downloadDocument } from '#/lib/document-url'
import ConfirmDialog from './ConfirmDialog'
import FilePreviewModal, { isPreviewable } from './FilePreviewModal'
import OverflowMenu from './OverflowMenu'
import Skeleton from './Skeleton'
import { Field } from './form/fields'
import { Alert } from './ui/alert'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { EmptyState } from './ui/empty-state'
import { Checkbox, Input, SearchInput, Textarea, labelClass } from './ui/input'
import type { VehicleRecordEntry } from '#/lib/records'

const getVehicleRecords = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data }) => {
    const { getVehicleRecords: getRecords } = await import('#/lib/records')
    return getRecords(data)
  })

const getVehicleDocuments = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data }) => {
    const { getVehicleDocumentsWithUsage: getDocs } =
      await import('#/lib/documents')
    return getDocs(data)
  })

const createRecord = createServerFn({ method: 'POST' })
  .validator(createRecordSchema)
  .handler(async ({ data }) => {
    const { createRecord: create } = await import('#/lib/records')
    return create(data)
  })

const updateRecord = createServerFn({ method: 'POST' })
  .validator(updateRecordSchema)
  .handler(async ({ data }) => {
    const { updateRecord: update } = await import('#/lib/records')
    return update(data)
  })

const deleteRecord = createServerFn({ method: 'POST' })
  .validator(recordIdSchema)
  .handler(async ({ data }) => {
    const { deleteRecord: remove } = await import('#/lib/records')
    return remove(data)
  })

type DocLink = VehicleRecordEntry['documents'][number]

const FIELD_IDS = {
  description: 'record-description',
  performedOn: 'record-date',
  odometerKm: 'record-odometer',
  cost: 'record-cost',
} as const

function RecordCardSkeleton() {
  return (
    <div className="rounded-lg border border-border bg-card px-4 py-3">
      <div className="flex gap-3">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-3 w-16" />
        <Skeleton className="h-3 w-14" />
      </div>
      <Skeleton className="mt-2 h-4 w-3/4" />
      <div className="mt-2.5 flex gap-2">
        <Skeleton className="h-6 w-24 rounded-full" />
        <Skeleton className="h-6 w-20 rounded-full" />
      </div>
    </div>
  )
}

const FIELD_ORDER = [
  'description',
  'performedOn',
  'odometerKm',
  'cost',
] as const

type FieldKey = (typeof FIELD_ORDER)[number]
type FieldErrors = Partial<Record<FieldKey, string>>

export default function RecordManager({
  vehicleId,
  currentOdometerKm,
  serviceNeedsKm,
  startOpen = false,
  onStarted,
}: {
  vehicleId: string
  currentOdometerKm: number | null
  /** The service plan counts km, so a service needs its mileage. */
  serviceNeedsKm: boolean
  /** Open a new service record right away ("Log last service"). */
  startOpen?: boolean
  onStarted?: () => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const router = useRouter()
  const [records, setRecords] = useState<VehicleRecordEntry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [description, setDescription] = useState('')
  const [performedOn, setPerformedOn] = useState(todayIso())
  const [odometerKm, setOdometerKm] = useState('')
  const [cost, setCost] = useState('')
  const [updateVehicleOdometer, setUpdateVehicleOdometer] = useState(true)
  const [isService, setIsService] = useState(false)
  const [docOptions, setDocOptions] = useState<LinkableDocument[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [previewing, setPreviewing] = useState<DocLink | null>(null)
  const [query, setQuery] = useState('')
  const [saving, setSaving] = useState(false)
  // Typed or attached something since the form opened.
  const [dirty, setDirty] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  // Mileage the edited entry was stored with.
  const [originalKm, setOriginalKm] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<VehicleRecordEntry | null>(
    null,
  )
  const [odometerConfirmOpen, setOdometerConfirmOpen] = useState(false)
  const [pendingFocus, setPendingFocus] = useState<
    'add' | 'description' | null
  >(null)
  const addButtonRef = useRef<HTMLButtonElement>(null)
  const descriptionRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (pendingFocus === 'add') {
      if (addButtonRef.current) {
        addButtonRef.current.focus()
        setPendingFocus(null)
      }
      return
    }
    if (pendingFocus === 'description' && descriptionRef.current) {
      descriptionRef.current.focus()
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
    setRecords(await getVehicleRecords({ data: vehicleId }))
  }

  useEffect(() => {
    if (loaded) return
    getVehicleRecords({ data: vehicleId })
      .then((result) => {
        setRecords(result)
        setLoaded(true)
      })
      .catch((err) => {
        setError(serverErrorMessage(err, t) ?? t('records.loadError'))
      })
  }, [loaded, vehicleId, t])

  // A record opened from the overview: bring it into view.
  useEffect(() => {
    const id = window.location.hash.slice(1)
    if (!loaded || !id.startsWith('record-')) return
    const row = document.getElementById(id)
    row?.scrollIntoView({ block: 'center' })
    row?.focus({ preventScroll: true })
  }, [loaded])

  const loadDocOptions = async () => {
    try {
      const docs = await getVehicleDocuments({ data: vehicleId })
      setDocOptions(docs)
      const available = new Set(docs.map((doc) => doc.id))
      setSelectedIds((prev) => prev.filter((id) => available.has(id)))
    } catch (err) {
      setDocOptions([])
      setError(serverErrorMessage(err, t) ?? t('documents.loadError'))
    }
  }

  const resetForm = () => {
    setDirty(false)
    setOriginalKm(null)
    setEditingId(null)
    setDescription('')
    setPerformedOn(todayIso())
    setOdometerKm('')
    setCost('')
    setUpdateVehicleOdometer(true)
    setIsService(false)
    setSelectedIds([])
    setFieldErrors({})
  }

  const openCreate = async () => {
    setError('')
    resetForm()
    setOdometerKm(kmToDistanceInput(currentOdometerKm, unit))
    setOriginalKm(currentOdometerKm)
    setFormOpen(true)
    setPendingFocus('description')
    await loadDocOptions()
  }

  const start = useEffectEvent(() => {
    onStarted?.()
    // Keep what is already typed in an open form.
    if (formOpen) {
      setPendingFocus('description')
      return
    }
    void openCreate()
    setIsService(true)
  })
  useEffect(() => {
    if (startOpen) start()
  }, [startOpen])

  const openEdit = async (record: VehicleRecordEntry) => {
    setError('')
    setEditingId(record.id)
    setDescription(record.description)
    setPerformedOn(record.performedOn ?? '')
    setOdometerKm(kmToDistanceInput(record.odometerKm, unit))
    setOriginalKm(record.odometerKm)
    setDirty(false)
    setCost(moneyToInput(record.cost, locale))
    setDocOptions(record.documents)
    setSelectedIds(record.documents.map((doc) => doc.id))
    // The mileage noted back then, not today's reading.
    setUpdateVehicleOdometer(false)
    setIsService(record.isService)
    setFieldErrors({})
    setFormOpen(true)
    setPendingFocus('description')
    await loadDocOptions()
  }

  const closeForm = () => {
    setFormOpen(false)
    resetForm()
    setPendingFocus('add')
  }

  const changeDocs = (ids: string[]) => {
    setDirty(true)
    setSelectedIds(ids)
  }

  const handleDocUploaded = (doc: LinkableDocument) => {
    setDocOptions((prev) =>
      prev.some((entry) => entry.id === doc.id) ? prev : [doc, ...prev],
    )
    setDirty(true)
    setSelectedIds((prev) => [...prev, doc.id])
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

    const parsed = createRecordSchema.safeParse({
      vehicleId,
      description,
      performedOn,
      odometerKm: distanceInputToKm(odometerKm, unit, originalKm) ?? '',
      cost,
      updateVehicleOdometer: updateVehicleOdometer && !lowerReading,
      isService,
      documentIds: selectedIds,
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
    if (isService && serviceNeedsKm && enteredKm === null) {
      setFieldErrors({ odometerKm: t('records.serviceNeedsKm') })
      document.getElementById(FIELD_IDS.odometerKm)?.focus()
      return
    }
    setFieldErrors({})

    if (
      !confirmed &&
      parsed.data.updateVehicleOdometer &&
      mileageJump(currentOdometerKm, Number(enteredKm)) === 'higher'
    ) {
      setOdometerConfirmOpen(true)
      return
    }

    setSaving(true)
    try {
      const payload = {
        description: parsed.data.description,
        performedOn: parsed.data.performedOn ?? '',
        odometerKm: parsed.data.odometerKm ?? '',
        cost: parsed.data.cost ?? '',
        updateVehicleOdometer: parsed.data.updateVehicleOdometer,
        isService: parsed.data.isService,
        documentIds: parsed.data.documentIds,
      }
      if (editingId) {
        await updateRecord({ data: { id: editingId, ...payload } })
      } else {
        await createRecord({ data: { vehicleId, ...payload } })
      }
      // Records move deadlines, costs and the count on the tab.
      await router.invalidate()
      closeForm()
      await refresh()
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('records.saveError'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    setPendingDelete(null)
    setError('')
    try {
      await deleteRecord({ data: id })
      if (editingId === id) closeForm()
      else if (!formOpen) setPendingFocus('add')
      await router.invalidate()
      await refresh()
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('records.deleteError'))
    }
  }

  const handleDownload = async (doc: DocLink) => {
    setError('')
    try {
      await downloadDocument(doc.id)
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

  const normalizedQuery = query.trim().toLowerCase()
  const visibleRecords = normalizedQuery
    ? records.filter((record) =>
        record.description.toLowerCase().includes(normalizedQuery),
      )
    : records
  const totalCost = records.reduce(
    (sum, record) => sum + (record.cost ? Number(record.cost) : 0),
    0,
  )

  return (
    <div className="space-y-4">
      <Alert>{error}</Alert>

      {!formOpen && records.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          {records.length >= 8 && (
            <SearchInput
              id="record-search"
              label={t('records.searchPlaceholder')}
              value={query}
              onValueChange={setQuery}
            />
          )}
          <p className="text-sm text-muted-foreground tabular-nums">
            {normalizedQuery
              ? t('records.showingCount', {
                  shown: visibleRecords.length,
                  total: records.length,
                })
              : totalCost > 0 &&
                t('records.totalCost', {
                  amount: formatMoney(String(totalCost), locale),
                })}
          </p>
          <Button
            ref={addButtonRef}
            onClick={() => void openCreate()}
            className="ml-auto"
          >
            <Plus aria-hidden="true" />
            {t('records.add')}
          </Button>
        </div>
      )}

      {formOpen && (
        <form
          onSubmit={handleSave}
          onChange={() => setDirty(true)}
          className="space-y-5 rounded-lg border border-border bg-card p-4 sm:p-5"
        >
          <h2 className="text-lg">
            {editingId ? t('records.editTitle') : t('records.addTitle')}
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field
                id="record-description"
                label={t('records.description')}
                error={fieldErrors.description}
              >
                <Textarea
                  ref={descriptionRef}
                  id="record-description"
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value)
                    clearFieldError('description')
                  }}
                  placeholder={t('records.descriptionPlaceholder')}
                  aria-required="true"
                  {...fieldA11y('description')}
                />
              </Field>
              <label className="mt-2 flex cursor-pointer items-start gap-2 text-sm text-muted-foreground">
                <Checkbox
                  checked={isService}
                  onChange={(event) => setIsService(event.target.checked)}
                  className="mt-0.5"
                />
                <span>{t('records.isService')}</span>
              </label>
            </div>

            <Field
              id="record-date"
              label={t('records.date')}
              error={fieldErrors.performedOn}
            >
              <Input
                id="record-date"
                type="date"
                value={performedOn}
                onChange={(event) => {
                  setPerformedOn(event.target.value)
                  clearFieldError('performedOn')
                }}
                {...fieldA11y('performedOn')}
              />
            </Field>

            <div>
              <Field
                id="record-odometer"
                label={t('records.odometer', { unit })}
                error={fieldErrors.odometerKm}
              >
                <Input
                  id="record-odometer"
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
                <span>{t('records.updateVehicleOdometer')}</span>
              </label>
            </div>

            <Field
              id="record-cost"
              label={t('records.cost')}
              error={fieldErrors.cost}
            >
              <Input
                id="record-cost"
                type="text"
                inputMode="decimal"
                value={cost}
                onChange={(event) => {
                  setCost(event.target.value)
                  clearFieldError('cost')
                }}
                placeholder={t('placeholders.money')}
                {...fieldA11y('cost')}
              />
            </Field>

            <fieldset className="min-w-0 sm:col-span-2">
              <legend className={labelClass}>{t('records.documents')}</legend>
              <DocumentLinkField
                vehicleId={vehicleId}
                docs={docOptions}
                selectedIds={selectedIds}
                onChange={changeDocs}
                onUploaded={handleDocUploaded}
                onError={(message) => setError(message)}
              />
            </fieldset>
          </div>

          <div className="flex gap-2">
            <Button type="submit" loading={saving}>
              <Check aria-hidden="true" />
              {saving ? t('records.saving') : t('records.save')}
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
            <RecordCardSkeleton />
          </li>
          <li>
            <RecordCardSkeleton />
          </li>
          <li>
            <RecordCardSkeleton />
          </li>
        </ul>
      )}

      {loaded && records.length === 0 && !formOpen && (
        <EmptyState
          title={t('records.none')}
          action={
            <Button ref={addButtonRef} onClick={() => void openCreate()}>
              <Plus aria-hidden="true" />
              {t('records.add')}
            </Button>
          }
        />
      )}

      {loaded && records.length > 0 && visibleRecords.length === 0 && (
        <EmptyState
          icon={null}
          title={t('records.noResults')}
          action={
            <Button variant="outline" onClick={() => setQuery('')}>
              <X aria-hidden="true" />
              {t('records.clearSearch')}
            </Button>
          }
        />
      )}

      {!formOpen && visibleRecords.length > 0 && (
        <div className="space-y-5">
          {groupByYear(visibleRecords).map(
            ({ year, items, cost: yearCost }) => (
              <section key={year} aria-label={year}>
                <h3 className="mb-1.5 flex items-baseline gap-3 border-b border-border pb-1.5">
                  <span className="font-display text-base font-bold">
                    {year}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t('records.yearCount', { count: items.length })}
                  </span>
                  {yearCost > 0 && (
                    <span className="ml-auto font-mono text-xs font-medium tabular-nums text-muted-foreground">
                      {formatMoney(String(yearCost), locale)}
                    </span>
                  )}
                </h3>
                <ul className="divide-y divide-border">
                  {items.map((record) => (
                    <li
                      key={record.id}
                      id={`record-${record.id}`}
                      tabIndex={-1}
                      className="flex items-start gap-3 py-3 outline-none focus:bg-muted sm:gap-4"
                      title={t('records.createdAt', {
                        date: formatDate(String(record.createdAt), locale),
                      })}
                    >
                      <span className="w-[4.75rem] shrink-0 pt-0.5 font-mono text-xs tabular-nums text-muted-foreground sm:w-24">
                        {formatDate(
                          record.performedOn ?? String(record.createdAt),
                          locale,
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm leading-snug whitespace-pre-wrap text-foreground">
                          {record.isService && (
                            <Badge variant="quiet" className="mr-2 align-[1px]">
                              <Wrench aria-hidden="true" />
                              {t('records.serviceTag')}
                            </Badge>
                          )}
                          {record.description}
                        </p>
                        {record.odometerKm !== null && (
                          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                            <Gauge aria-hidden="true" className="size-3" />
                            {formatDistance(record.odometerKm, locale, unit)}
                          </p>
                        )}
                        {record.documents.length > 0 && (
                          <ul className="mt-2 flex flex-wrap gap-1.5">
                            {record.documents.map((doc) => {
                              const docName = doc.label || doc.originalName
                              const openLabel = isPreviewable(doc)
                                ? t('documents.viewFile', { name: docName })
                                : t('records.downloadDocument', {
                                    name: docName,
                                  })
                              return (
                                <li key={doc.id}>
                                  <button
                                    type="button"
                                    onClick={() => handleDocOpen(doc)}
                                    title={openLabel}
                                    aria-label={openLabel}
                                    className="group/doc flex max-w-[15rem] items-center gap-2 rounded border border-border bg-card py-1 pr-2.5 pl-1 text-xs text-muted-foreground transition hover:border-foreground/30 hover:text-foreground"
                                  >
                                    <span className="size-8 shrink-0 overflow-hidden rounded-sm">
                                      <DocThumb doc={doc} compact />
                                    </span>
                                    <span className="truncate">{docName}</span>
                                  </button>
                                </li>
                              )
                            })}
                          </ul>
                        )}
                      </div>
                      <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-start sm:gap-3">
                        <span className="text-right font-mono text-sm font-medium tabular-nums">
                          {record.cost !== null
                            ? formatMoney(record.cost, locale)
                            : ''}
                        </span>
                        <OverflowMenu
                          className="-my-1.5 sm:-my-2"
                          label={t('records.actionsMenu', {
                            description: record.description,
                          })}
                          items={[
                            {
                              key: 'edit',
                              label: t('common.edit'),
                              Icon: SquarePen,
                              onClick: () => void openEdit(record),
                            },
                            {
                              key: 'delete',
                              label: t('common.delete'),
                              Icon: Bin,
                              destructive: true,
                              onClick: () => setPendingDelete(record),
                            },
                          ]}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ),
          )}
        </div>
      )}

      {pendingDelete && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={t('records.deleteConfirm', {
            description: pendingDelete.description,
          })}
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

// Records arrive newest first; keep that order and bucket them by year with
// a per-year cost subtotal.
function groupByYear(records: VehicleRecordEntry[]) {
  const groups: Array<{
    year: string
    items: VehicleRecordEntry[]
    cost: number
  }> = []
  for (const record of records) {
    const year = (
      record.performedOn ?? new Date(record.createdAt).toISOString()
    ).slice(0, 4)
    let group = groups.find((g) => g.year === year)
    if (!group) {
      group = { year, items: [], cost: 0 }
      groups.push(group)
    }
    group.items.push(record)
    group.cost += Number(record.cost ?? 0)
  }
  return groups
}
