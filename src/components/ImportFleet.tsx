import {
  CircleAlert,
  Download,
  FileSpreadsheet,
  Upload,
} from '@keyline-icons/react'
import { Link, useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useDistanceUnit } from '#/lib/auth-context'
import type { DistanceUnit } from '#/lib/auth-context'
import { getCountryName, getCountryOptions } from '#/lib/countries'
import { formatDate, formatDistance, formatMoney, useLocale } from '#/lib/dates'
import { VEHICLE_TYPES } from '#/lib/deadlines'
import { IMPORT_LIMITS, importFleetSchema } from '#/lib/schemas/transfer'
import { TRANSFER_FIELDS, TRANSFER_KINDS } from '#/lib/transfer/fields'
import type { TransferField, TransferKind } from '#/lib/transfer/fields'
import type { ImportResult } from '#/lib/transfer/import-fleet'
import { guessColumns, planImport, setUpSheets } from '#/lib/transfer/plan'
import type {
  ImportNote,
  ImportPlan,
  KnownVehicle,
  SheetSetup,
} from '#/lib/transfer/plan'
import { FileProblem, readTables } from '#/lib/transfer/read-file'
import { cellText } from '#/lib/transfer/values'
import { serverErrorMessage } from '#/lib/zod-issues'
import LeaveGuard from './LeaveGuard'
import { Field } from './form/fields'
import { Alert } from './ui/alert'
import { Badge } from './ui/badge'
import { Button, buttonVariants } from './ui/button'
import { Checkbox, Select } from './ui/input'

const saveImport = createServerFn({ method: 'POST' })
  .validator(importFleetSchema)
  .handler(async ({ data }): Promise<ImportResult> => {
    const { requireUserId } = await import('#/lib/documents')
    const { importFleet } = await import('#/lib/transfer/import-fleet')
    return importFleet(await requireUserId(), data)
  })

function mostCommon(values: string[]): string | undefined {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1]).at(0)?.[0]
}

const PREVIEW_ROWS = 5
const NOTES_SHOWN = 8

/**
 * Brings a spreadsheet into Depoo: choose a file, check which column is what,
 * look at the result, import. The file is read in the browser; only the rows
 * on the preview are sent, and only after "Import".
 */
export default function ImportFleet({ known }: { known: KnownVehicle[] }) {
  const { t, i18n } = useTranslation()
  const unit = useDistanceUnit()
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [error, setError] = useState('')
  const [fileName, setFileName] = useState('')
  const [sheets, setSheets] = useState<SheetSetup[]>([])
  const [result, setResult] = useState<ImportResult | null>(null)
  const [country, setCountry] = useState(
    () =>
      mostCommon(known.map((vehicle) => vehicle.country)) ??
      (i18n.language.startsWith('et') ? 'EE' : ''),
  )
  const [vehicleType, setVehicleType] = useState('car')
  const [keepRest, setKeepRest] = useState(false)

  const open = sheets.length > 0
  const plan = useMemo(
    () => planImport(sheets, { known, country, vehicleType, keepRest, t }),
    [sheets, known, country, vehicleType, keepRest, t],
  )

  // The next step takes the focus, so it is read out and Tab continues there.
  useEffect(() => {
    if (open) headingRef.current?.focus()
  }, [open])
  useEffect(() => {
    if (result) resultRef.current?.focus()
  }, [result])

  const readFile = async (file: File | undefined) => {
    if (!file) return
    setError('')
    setResult(null)
    setReading(true)
    try {
      const tables = await readTables(file)
      setSheets(setUpSheets(tables, unit))
      setFileName(file.name)
    } catch (err) {
      setError(
        t(
          err instanceof FileProblem
            ? err.message
            : 'transfer.errors.unreadable',
        ),
      )
    } finally {
      setReading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const change = (index: number, next: Partial<SheetSetup>) =>
    setSheets((current) =>
      current.map((sheet, i) => (i === index ? { ...sheet, ...next } : sheet)),
    )
  const close = () => {
    setSheets([])
    setError('')
  }

  const { vehicles, records, issues } = plan.payload
  const total = vehicles.length + records.length + issues.length
  const missing = sheets.flatMap((sheet) =>
    sheet.kind
      ? TRANSFER_FIELDS[sheet.kind]
          .filter(
            (field) => field.required && !sheet.columns.includes(field.key),
          )
          .map((field) => ({ sheet: sheet.name, field: t(field.label) }))
      : [],
  )
  const hasVehicles = sheets.some((sheet) => sheet.kind === 'vehicles')
  const tooMany =
    vehicles.length > IMPORT_LIMITS.vehicles ||
    records.length > IMPORT_LIMITS.records ||
    issues.length > IMPORT_LIMITS.issues

  const submit = async () => {
    setError('')
    setSaving(true)
    try {
      const saved = await saveImport({ data: plan.payload })
      setSheets([])
      setResult(saved)
      await router.invalidate()
    } catch (err) {
      setError(serverErrorMessage(err, t) ?? t('transfer.errors.save'))
    } finally {
      setSaving(false)
    }
  }

  const counts = (from: {
    vehicles: number
    records: number
    issues: number
  }) =>
    [
      from.vehicles && t('transfer.count.vehicles', { count: from.vehicles }),
      from.records && t('transfer.count.records', { count: from.records }),
      from.issues && t('transfer.count.issues', { count: from.issues }),
    ]
      .filter(Boolean)
      .join(', ')

  if (!open)
    return (
      <div className="space-y-4">
        <Alert>{error}</Alert>
        {result && (
          <div ref={resultRef} tabIndex={-1} className="outline-none">
            <Alert variant="success">
              {counts(result)
                ? t('transfer.done', { what: counts(result) })
                : t('transfer.nothingNew')}
              {result.duplicates > 0 &&
                ` ${t('transfer.duplicates', { count: result.duplicates })}`}{' '}
              <Link
                to="/"
                className="font-semibold underline underline-offset-4"
              >
                {t('transfer.seeVehicles')}
              </Link>
            </Alert>
          </div>
        )}
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragOver(false)
            void readFile(event.dataTransfer.files[0])
          }}
          className={`flex flex-col items-center gap-4 rounded-lg border border-dashed px-4 py-8 text-center transition-colors ${dragOver ? 'border-foreground bg-muted' : 'border-input'}`}
        >
          <FileSpreadsheet
            aria-hidden="true"
            className="size-8 text-muted-foreground"
          />
          <p
            id="import-hint"
            className="max-w-lg text-sm text-muted-foreground"
          >
            {t('transfer.import.hint')}
          </p>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.ods,.csv,.tsv,.txt"
            className="hidden"
            tabIndex={-1}
            aria-label={t('transfer.import.choose')}
            onChange={(event) => void readFile(event.target.files?.[0])}
          />
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              loading={reading}
              aria-describedby="import-hint"
              onClick={() => inputRef.current?.click()}
            >
              <Upload aria-hidden="true" />
              {t('transfer.import.choose')}
            </Button>
            <a
              href="/api/export?template"
              download
              className={buttonVariants({ variant: 'outline' })}
            >
              <Download aria-hidden="true" className="size-4" />
              {t('transfer.import.template')}
            </a>
          </div>
        </div>
      </div>
    )

  return (
    <div className="space-y-8">
      <LeaveGuard dirty={!saving} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="min-w-0 font-display text-lg font-bold wrap-anywhere outline-none"
        >
          {t('transfer.import.check', { file: fileName })}
        </h3>
        <Button variant="outline" onClick={close} className="ml-auto">
          {t('transfer.import.otherFile')}
        </Button>
      </div>

      {sheets.map((sheet, index) => (
        <SheetCard
          key={`${sheet.name}-${index}`}
          sheet={sheet}
          preview={plan.previews.find((entry) => entry.sheet === index)}
          onChange={(next) => change(index, next)}
        />
      ))}

      {hasVehicles && (
        <fieldset className="min-w-0">
          <legend className="font-display text-base font-bold">
            {t('transfer.defaults.title')}
          </legend>
          <p className="mt-1 mb-3 text-sm text-muted-foreground">
            {t('transfer.defaults.hint')}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              id="import-country"
              label={t('vehicle.fields.country')}
              error={
                plan.withoutCountry > 0
                  ? t('transfer.needCountry', { count: plan.withoutCountry })
                  : undefined
              }
            >
              <Select
                id="import-country"
                aria-invalid={plan.withoutCountry > 0 || undefined}
                aria-describedby={
                  plan.withoutCountry > 0 ? 'import-country-error' : undefined
                }
                value={country}
                onChange={(event) => setCountry(event.target.value)}
              >
                <CountryOptions />
              </Select>
            </Field>
            <Field id="import-type" label={t('vehicleForm.fields.type')}>
              <Select
                id="import-type"
                value={vehicleType}
                onChange={(event) => setVehicleType(event.target.value)}
              >
                {VEHICLE_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`vehicleForm.types.${type}`)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <label className="mt-4 flex min-h-6 cursor-pointer items-start gap-2 text-sm">
            <Checkbox
              checked={keepRest}
              onChange={(event) => setKeepRest(event.target.checked)}
              className="mt-0.5"
            />
            {t('transfer.defaults.keepRest')}
          </label>
        </fieldset>
      )}

      <NoteList
        title={t('transfer.leftOut', { count: plan.leftOut.length })}
        notes={plan.leftOut}
        urgent
      />
      <NoteList
        title={t('transfer.unread', { count: plan.unread.length })}
        notes={plan.unread}
      />

      <div className="space-y-3 border-t border-border pt-5">
        <Alert>{error}</Alert>
        <div role="status" className="space-y-1 text-sm">
          {missing.map(({ sheet, field }) => (
            <p
              key={`${sheet}-${field}`}
              className="font-medium text-destructive"
            >
              {t('transfer.missingColumn', { sheet, field })}
            </p>
          ))}
          {tooMany && (
            <p className="font-medium text-destructive">
              {t('transfer.errors.tooMany')}
            </p>
          )}
          <p className="font-medium">
            {total > 0
              ? t('transfer.ready', {
                  what: counts({
                    vehicles: vehicles.length,
                    records: records.length,
                    issues: issues.length,
                  }),
                })
              : t('transfer.nothingReady')}
          </p>
          {plan.existing > 0 && (
            <p className="text-muted-foreground">
              {t('transfer.existing', { count: plan.existing })}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="lg"
            loading={saving}
            disabled={
              total === 0 ||
              missing.length > 0 ||
              plan.withoutCountry > 0 ||
              tooMany
            }
            onClick={() => void submit()}
          >
            <Upload aria-hidden="true" />
            {saving ? t('transfer.import.saving') : t('transfer.import.submit')}
          </Button>
          <Button size="lg" variant="outline" disabled={saving} onClick={close}>
            {t('common.cancel')}
          </Button>
        </div>
      </div>
    </div>
  )
}

function CountryOptions() {
  const { t, i18n } = useTranslation()
  const { eu, other } = getCountryOptions(i18n.language)
  const group = (items: typeof eu) =>
    items.map(({ code, name }) => (
      <option key={code} value={code}>
        {name}
      </option>
    ))
  return (
    <>
      <option value="">{t('vehicleForm.countries.select')}</option>
      <optgroup label={t('vehicleForm.countries.eu')}>{group(eu)}</optgroup>
      <optgroup label={t('vehicleForm.countries.other')}>
        {group(other)}
      </optgroup>
    </>
  )
}

/** One sheet: what it holds, which column is which, and its first rows. */
function SheetCard({
  sheet,
  preview,
  onChange,
}: {
  sheet: SheetSetup
  preview: ImportPlan['previews'][number] | undefined
  onChange: (next: Partial<SheetSetup>) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const fields = sheet.kind ? TRANSFER_FIELDS[sheet.kind] : []
  const hasDistance = fields.some(
    (field) => field.type === 'distance' && sheet.columns.includes(field.key),
  )
  const chooseColumn = (column: number, key: string) =>
    onChange({
      // Each field comes from one column: choosing it here frees the other.
      columns: sheet.columns.map((current, i) =>
        i === column ? key : current === key ? '' : current,
      ),
    })
  const example = (column: number) =>
    cellText(
      sheet.rows.find((row) => cellText(row.cells[column]))?.cells[column],
    )

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-lg border border-border bg-card"
    >
      <div className="flex flex-wrap items-end gap-4 border-b border-border p-4">
        <div className="mr-auto min-w-0">
          <h4
            id={`${id}-title`}
            className="font-display text-base font-bold wrap-anywhere"
          >
            {sheet.name}
          </h4>
          <p className="text-sm text-muted-foreground">
            {t('transfer.count.rows', { count: sheet.rows.length })}
          </p>
        </div>
        <Field
          id={`${id}-kind`}
          label={t('transfer.sheet.kind')}
          className="w-full sm:w-52"
        >
          <Select
            id={`${id}-kind`}
            value={sheet.kind ?? ''}
            onChange={(event) => {
              const kind = (event.target.value || null) as TransferKind | null
              onChange({
                kind,
                columns: kind
                  ? guessColumns(kind, sheet.headings, sheet.rows)
                  : sheet.headings.map(() => ''),
              })
            }}
          >
            <option value="">{t('transfer.sheet.skip')}</option>
            {TRANSFER_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {t(`transfer.kinds.${kind}`)}
              </option>
            ))}
          </Select>
        </Field>
        {hasDistance && (
          <Field
            id={`${id}-unit`}
            label={t('transfer.sheet.unit')}
            className="w-full sm:w-44"
          >
            <Select
              id={`${id}-unit`}
              value={sheet.unit}
              onChange={(event) =>
                onChange({ unit: event.target.value as DistanceUnit })
              }
            >
              <option value="km">{t('account.km')}</option>
              <option value="mi">{t('account.mi')}</option>
            </Select>
          </Field>
        )}
      </div>

      {!sheet.kind && (
        <p className="p-4 text-sm text-muted-foreground">
          {t('transfer.sheet.skipped')}
        </p>
      )}
      {sheet.kind && (
        <div className="p-4">
          <p className="mb-3 text-sm text-muted-foreground">
            {t('transfer.sheet.columnsHint')}
          </p>
          <ul className="grid gap-x-8 lg:grid-cols-2">
            {sheet.headings.map((heading, column) => {
              const sample = example(column)
              if (heading === '' && sample === '') return null
              const name =
                heading || t('transfer.sheet.unnamed', { number: column + 1 })
              const control = `${id}-column-${column}`
              return (
                <li
                  key={column}
                  className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-center gap-3 sm:grid-cols-2 border-b border-border py-2"
                >
                  <div className="min-w-0 text-sm">
                    <label
                      htmlFor={control}
                      className="block font-medium wrap-anywhere"
                    >
                      {name}
                    </label>
                    {sample && (
                      <span
                        id={`${control}-example`}
                        className="block truncate text-muted-foreground"
                      >
                        {t('transfer.sheet.example', { value: sample })}
                      </span>
                    )}
                  </div>
                  <Select
                    id={control}
                    aria-describedby={sample ? `${control}-example` : undefined}
                    value={sheet.columns[column]}
                    onChange={(event) =>
                      chooseColumn(column, event.target.value)
                    }
                  >
                    <option value="">{t('transfer.sheet.skip')}</option>
                    {fields.map((field) => (
                      <option key={field.key} value={field.key}>
                        {t(field.label)}
                        {field.required ? ' *' : ''}
                      </option>
                    ))}
                  </Select>
                </li>
              )
            })}
          </ul>
          {preview && preview.rows.length > 0 && (
            <PreviewTable
              sheet={sheet.name}
              rows={preview.rows.slice(0, PREVIEW_ROWS)}
              fields={fields.filter(
                (field) =>
                  // The model is already part of the name shown.
                  field.key !== 'model' && sheet.columns.includes(field.key),
              )}
            />
          )}
        </div>
      )}
    </section>
  )
}

function PreviewTable({
  sheet,
  rows,
  fields,
}: {
  sheet: string
  rows: ImportPlan['previews'][number]['rows']
  fields: TransferField[]
}) {
  const { t, i18n } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const captionId = useId()

  const show = (field: TransferField, value: string): ReactNode => {
    if (value === '') return ''
    switch (field.type) {
      case 'date':
        return formatDate(value, locale)
      case 'distance':
        return formatDistance(Number(value), locale, unit)
      case 'money':
        return formatMoney(value, locale)
      case 'country':
        return getCountryName(value, i18n.language)
      case 'vehicleType':
        return t(`vehicleForm.types.${value}`)
      case 'period':
        return t(`transfer.periods.${value}`)
      case 'yesNo':
        return t(`transfer.${value}`)
      case 'severity':
        return t(`issues.severities.${value}`)
      case 'status':
        return t(`issues.statuses.${value}`)
      default:
        return value
    }
  }

  return (
    // Scrolls sideways, so it can be reached and scrolled by keyboard.
    <section
      aria-labelledby={captionId}
      tabIndex={0}
      className="mt-5 overflow-x-auto rounded border border-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <table className="w-full border-collapse text-left text-sm">
        <caption
          id={captionId}
          className="px-3 pt-3 pb-2 text-left font-medium text-foreground"
        >
          {t('transfer.preview', { sheet })}
        </caption>
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="px-3 py-2 font-medium">
              {t('transfer.row')}
            </th>
            {fields.map((field) => (
              <th
                key={field.key}
                scope="col"
                className="px-3 py-2 font-medium whitespace-nowrap"
              >
                {t(field.label)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.row}
              className="border-b border-border last:border-b-0"
            >
              <th
                scope="row"
                className="px-3 py-2 font-normal whitespace-nowrap"
              >
                {row.row}
                {row.state !== 'new' && (
                  <Badge
                    variant={row.state === 'existing' ? 'quiet' : 'accent'}
                    className="ml-2"
                  >
                    {t(`transfer.states.${row.state}`)}
                  </Badge>
                )}
              </th>
              {fields.map((field) => (
                <td
                  key={field.key}
                  className="max-w-64 truncate px-3 py-2 tabular-nums"
                >
                  {show(
                    field,
                    Object.hasOwn(row.values, field.key)
                      ? row.values[field.key]
                      : '',
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function NoteList({
  title,
  notes,
  urgent = false,
}: {
  title: string
  notes: ImportNote[]
  urgent?: boolean
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  if (notes.length === 0) return null
  const shown = expanded ? notes : notes.slice(0, NOTES_SHOWN)
  return (
    <section aria-labelledby={id}>
      <h4
        id={id}
        className="flex items-center gap-2 font-display text-base font-bold"
      >
        <CircleAlert
          aria-hidden="true"
          className={`size-4 shrink-0 ${urgent ? 'text-destructive' : 'text-muted-foreground'}`}
        />
        {title}
      </h4>
      <ul className="mt-2 space-y-1 text-sm text-muted-foreground">
        {shown.map((note, index) => (
          <li key={index} className="wrap-anywhere">
            <span className="font-medium text-foreground">
              {t('transfer.place', { sheet: note.sheet, row: note.row })}
            </span>{' '}
            {note.message}
          </li>
        ))}
      </ul>
      {notes.length > NOTES_SHOWN && (
        <Button
          variant="ghost"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="mt-1 -ml-3.5"
        >
          {expanded
            ? t('dashboard.attention.less')
            : t('dashboard.attention.all', { count: notes.length })}
        </Button>
      )}
    </section>
  )
}
