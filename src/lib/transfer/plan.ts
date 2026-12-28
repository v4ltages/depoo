import type { DistanceUnit } from '#/lib/auth-context'
import type { ImportIssue } from '#/lib/schemas/issue'
import { importIssueSchema } from '#/lib/schemas/issue'
import type { ImportRecord } from '#/lib/schemas/record'
import { importRecordSchema } from '#/lib/schemas/record'
import { vehicleFormSchema } from '#/lib/schemas/vehicle'
import type { DeadlineRowInput, VehicleFormInput } from '#/lib/schemas/vehicle'
import { fieldErrorMessage } from '#/lib/zod-issues'
import { todayIso } from '#/lib/dates'
import {
  COLUMN_KINDS,
  TRANSFER_FIELDS,
  TRANSFER_KINDS,
  inAllLanguages,
  normalizeHeading,
  plateKey,
} from './fields'
import type { TransferField, TransferKind } from './fields'
import type { FileTable } from './read-file'
import { cellText, detectDateOrder, readCell } from './values'
import type { Cell } from './values'

type Translate = (key: string, options?: Record<string, unknown>) => string

export interface SheetSetup {
  name: string
  /** What the rows are; null leaves the sheet out. */
  kind: TransferKind | null
  headings: string[]
  /** Data rows with their row number in the file. */
  rows: Array<{ number: number; cells: Cell[] }>
  /** Field key per column, '' when the column is left out. */
  columns: string[]
  unit: DistanceUnit
}

/* Recognising sheets and columns -------------------------------------- */

const cellsAt = (rows: SheetSetup['rows'], column: number) =>
  rows
    .map((row) => row.cells[column] as Cell | undefined)
    .filter((cell): cell is Cell => cellText(cell) !== '')

/** Too common to go by alone: "VIN number" is not a registration. */
const GENERIC_WORDS = new Set([
  ...['number', 'name', 'nimetus', 'title', 'date'],
  ...['vehicle', 'soiduk', 'auto', 'masin', 'service', 'hooldus'],
])

/** How well a heading and its values fit a field; 0 is not at all. */
function fit(field: TransferField, heading: string, sample: Cell[]): number {
  const names = [...inAllLanguages(field.label), ...(field.aliases ?? [])]
  let score = 0
  if (inAllLanguages(field.label).includes(heading)) score = 200
  else if (names.includes(heading)) score = 100
  // "MOT expiry date" still means the MOT. Free text only when it is needed.
  else if (field.type !== 'text' || field.required)
    for (const name of names)
      if (
        name.length >= 4 &&
        !(field.type === 'text' && GENERIC_WORDS.has(name)) &&
        ` ${heading} `.includes(` ${name} `)
      )
        score = Math.max(score, name.length)
  if (score === 0 || field.type === 'text' || sample.length === 0) return score
  const options = { dateOrder: detectDateOrder(sample), unit: 'km' } as const
  const readable = sample.filter(
    (cell) => readCell(cell, field.type, options) !== null,
  )
  return readable.length * 2 >= sample.length ? score : 0
}

/** The best field for every column, each field used once. */
export function guessColumns(
  kind: TransferKind,
  headings: string[],
  rows: SheetSetup['rows'],
): string[] {
  const candidates = headings.flatMap((heading, column) => {
    const name = normalizeHeading(heading)
    if (name === '') return []
    const sample = cellsAt(rows, column).slice(0, 50)
    return TRANSFER_FIELDS[kind].map((field) => ({
      column,
      key: field.key,
      score: fit(field, name, sample),
    }))
  })
  const columns = headings.map(() => '')
  for (const { column, key, score } of candidates.sort(
    (a, b) => b.score - a.score,
  ))
    if (score > 0 && columns[column] === '' && !columns.includes(key))
      columns[column] = key
  return columns
}

/** Sheets of a full export that are not imported, though they have registrations. */
const EXPORT_ONLY = ['transfer.files.title', 'transfer.reminders.title']

function guessKind(
  table: FileTable,
  headings: string[],
  rows: SheetSetup['rows'],
): TransferKind | null {
  const name = normalizeHeading(table.name)
  const named = TRANSFER_KINDS.find((kind) =>
    inAllLanguages(`transfer.kinds.${kind}`).includes(name),
  )
  if (named) return named
  if (EXPORT_ONLY.some((key) => inAllLanguages(key).includes(name))) return null
  const scores = TRANSFER_KINDS.map((kind) => {
    const columns = guessColumns(kind, headings, rows)
    const required = TRANSFER_FIELDS[kind].filter((field) => field.required)
    return {
      kind,
      complete: required.every((field) => columns.includes(field.key)),
      matched: columns.filter(Boolean).length,
    }
  }).filter((entry) => entry.complete)
  if (scores.length === 0) return null
  return scores.reduce((best, entry) =>
    entry.matched > best.matched ? entry : best,
  ).kind
}

/** Titles above a table are common: the heading row is the one we recognise. */
function findHeadingRow(rows: Cell[][]): number {
  const known = new Set(
    TRANSFER_KINDS.flatMap((kind) =>
      TRANSFER_FIELDS[kind].flatMap((field) => [
        ...inAllLanguages(field.label),
        ...(field.aliases ?? []),
      ]),
    ),
  )
  let best = 0
  let bestScore = -1
  rows.slice(0, 15).forEach((row, index) => {
    const texts = row.map((cell) => normalizeHeading(cellText(cell)))
    const matched = texts.filter((text) => known.has(text)).length
    const filled = texts.filter(Boolean).length
    const score =
      matched * 100 + (index === 0 || matched ? 0 : -1) + filled / 100
    if (score > bestScore) {
      best = index
      bestScore = score
    }
  })
  return best
}

/** "Mileage (km)" says the unit; other sheets of the file follow it. */
function namedUnit(table: FileTable): DistanceUnit | null {
  const text = table.rows
    .slice(0, 15)
    .flat()
    .map(cellText)
    .join(' ')
    .toLowerCase()
  if (/\((mi|miles)\)/.test(text)) return 'mi'
  return /\(km\)/.test(text) ? 'km' : null
}

export function setUpSheets(
  tables: FileTable[],
  unit: DistanceUnit,
): SheetSetup[] {
  const units = tables.map(namedUnit)
  const shared = units.find((item) => item !== null) ?? unit
  return tables.map((table, index) => setUpSheet(table, units[index] ?? shared))
}

function setUpSheet(table: FileTable, unit: DistanceUnit): SheetSetup {
  const headingRow = findHeadingRow(table.rows)
  const width = Math.max(...table.rows.map((row) => row.length))
  const headings = Array.from({ length: width }, (_, column) =>
    cellText(table.rows[headingRow][column]),
  )
  const rows = table.rows
    .map((cells, index) => ({ number: index + 1, cells }))
    .slice(headingRow + 1)
    .filter((row) => row.cells.some((cell) => cellText(cell) !== ''))
  const kind = guessKind(table, headings, rows)
  return {
    name: table.name,
    kind,
    headings,
    rows,
    columns: kind ? guessColumns(kind, headings, rows) : headings.map(() => ''),
    unit,
  }
}

/* From rows to what will be saved ------------------------------------- */

export interface KnownVehicle {
  name: string
  licensePlate: string
  country: string
}

export interface ImportNote {
  sheet: string
  row: number
  message: string
}

export interface PreviewRow {
  row: number
  state: 'new' | 'existing' | 'left-out'
  /** Values as they will be saved, by field key. */
  values: Record<string, string>
}

export interface ImportPlan {
  payload: {
    vehicles: VehicleFormInput[]
    records: ImportRecord[]
    issues: ImportIssue[]
  }
  /** Vehicles that Depoo already has: left as they are. */
  existing: number
  /** Vehicles waiting for a country to be chosen. */
  withoutCountry: number
  /** Rows that cannot be saved, with the reason. */
  leftOut: ImportNote[]
  /** Values that could not be read; the rest of the row is saved. */
  unread: ImportNote[]
  previews: Array<{ sheet: number; kind: TransferKind; rows: PreviewRow[] }>
}

interface PlanOptions {
  known: KnownVehicle[]
  /** For vehicles without a country of their own. */
  country: string
  vehicleType: string
  /** Adds the columns that are left out to the vehicle's notes. */
  keepRest: boolean
  t: Translate
}

export function planImport(
  sheets: SheetSetup[],
  { known, country, vehicleType, keepRest, t }: PlanOptions,
): ImportPlan {
  const plan: ImportPlan = {
    payload: { vehicles: [], records: [], issues: [] },
    existing: 0,
    withoutCountry: 0,
    leftOut: [],
    unread: [],
    previews: [],
  }
  const { payload } = plan

  const existing = new Map(
    known.map((item) => [plateKey(item.licensePlate), item.licensePlate]),
  )
  const existingRows = new Set<string>()
  const added = new Map<string, { form: VehicleFormInput; row: number }>()
  // Logs often name the vehicle instead of its registration.
  const byName = new Map<string, string | null>()
  const addName = (name: string, licensePlate: string) => {
    const key = normalizeHeading(name)
    byName.set(key, byName.has(key) ? null : licensePlate)
  }
  known.forEach((item) => addName(item.name, item.licensePlate))
  const findPlate = (text: string): string | null => {
    const key = plateKey(text)
    return (
      added.get(key)?.form.licensePlate ??
      existing.get(key) ??
      byName.get(normalizeHeading(text)) ??
      null
    )
  }

  // Vehicles first: the other sheets refer to them.
  const ordered = sheets
    .map((sheet, index) => ({ sheet, index }))
    .filter(
      (
        entry,
      ): entry is {
        sheet: SheetSetup & { kind: TransferKind }
        index: number
      } => entry.sheet.kind !== null,
    )
    .sort(
      (a, b) =>
        TRANSFER_KINDS.indexOf(a.sheet.kind) -
        TRANSFER_KINDS.indexOf(b.sheet.kind),
    )

  for (const { sheet, index } of ordered) {
    const { kind } = sheet
    const fields = TRANSFER_FIELDS[kind]
    const rows: PreviewRow[] = []
    plan.previews.push({ sheet: index, kind, rows })
    const missing = fields.filter(
      (field) => field.required && !sheet.columns.includes(field.key),
    )
    // The page asks for these columns before anything else.
    if (missing.length > 0) continue

    const mapped = fields.flatMap((field) => {
      const column = sheet.columns.indexOf(field.key)
      if (column === -1) return []
      const dateOrder = detectDateOrder(cellsAt(sheet.rows, column))
      return [{ field, column, options: { dateOrder, unit: sheet.unit } }]
    })
    const rest = sheet.headings.flatMap((heading, column) =>
      sheet.columns[column] === '' && heading !== ''
        ? [{ heading, column }]
        : [],
    )

    for (const { number, cells } of sheet.rows) {
      const values: Record<string, string> = {}
      for (const { field, column, options } of mapped) {
        const cell = cells[column] as Cell | undefined
        const value = readCell(cell, field.type, options)
        values[field.key] = value ?? ''
        if (value === null)
          plan.unread.push({
            sheet: sheet.name,
            row: number,
            message: t('transfer.problems.unread', {
              field: t(field.label),
              value: cellText(cell),
            }),
          })
      }
      const get = (key: string) =>
        Object.hasOwn(values, key) ? values[key] : ''
      const leaveOut = (message: string) => {
        plan.leftOut.push({ sheet: sheet.name, row: number, message })
        rows.push({ row: number, state: 'left-out', values })
      }

      const empty = fields.find(
        (field) => field.required && get(field.key) === '',
      )
      if (empty) {
        leaveOut(t('transfer.problems.missing', { field: t(empty.label) }))
        continue
      }
      const fail = (issues: ReadonlyArray<{ path: PropertyKey[] }>) => {
        const [issue] = issues
        const key = String(issue.path[0] ?? '')
        const field = fields.find((item) => item.key === key)
        const message = fieldErrorMessage([issue], t) ?? t('validation.invalid')
        leaveOut(field ? `${t(field.label)}: ${message}` : message)
      }

      if (kind === 'vehicles') {
        const key = plateKey(get('plate'))
        if (key === '') {
          leaveOut(t('transfer.problems.plate', { plate: get('plate') }))
          continue
        }
        const twin = added.get(key)
        if (twin) {
          leaveOut(t('transfer.problems.twice', { row: twin.row }))
          continue
        }
        if (existing.has(key)) {
          existingRows.add(key)
          rows.push({ row: number, state: 'existing', values })
          continue
        }
        const notes = [
          get('notes'),
          ...(keepRest
            ? rest.flatMap(({ heading, column }) => {
                const text = cellText(cells[column])
                return text ? [`${heading}: ${text}`] : []
              })
            : []),
        ]
        const deadlines: DeadlineRowInput[] = COLUMN_KINDS.map((item) => ({
          kind: item,
          label: '',
          dueDate: get(`due.${item}`),
          dueKm: get(`dueKm.${item}`) === '0' ? '' : get(`dueKm.${item}`),
        }))
        const interval = (value: string) => (value === '0' ? '' : value)
        const form: VehicleFormInput = {
          name:
            [get('name'), get('model')].filter(Boolean).join(' ') ||
            get('plate'),
          licensePlate: get('plate'),
          country: get('country') || country,
          vehicleType: get('vehicleType') || vehicleType,
          year: get('year'),
          odometerKm: get('odometerKm'),
          leasingAmount: get('leasingAmount'),
          leasingAmountPeriod: get('leasingAmountPeriod') || 'month',
          leasingEnd: get('leasingEnd'),
          residualValue: get('residualValue'),
          serviceIntervalKm: interval(get('serviceIntervalKm')),
          serviceIntervalMonths: interval(get('serviceIntervalMonths')),
          kaskoAmount: get('kaskoAmount'),
          kaskoPeriod: get('kaskoPeriod') || 'year',
          kaskoExpiry: get('kaskoExpiry'),
          trafficAmount: get('trafficAmount'),
          trafficPeriod: get('trafficPeriod') || 'year',
          trafficExpiry: get('trafficExpiry'),
          deadlines: deadlines.filter((item) => item.dueDate || item.dueKm),
          notes: notes.filter(Boolean).join('\n'),
        }
        if (form.country === '') {
          plan.withoutCountry++
          rows.push({ row: number, state: 'new', values })
          continue
        }
        const parsed = vehicleFormSchema.safeParse(form)
        if (!parsed.success) {
          fail(parsed.error.issues)
          continue
        }
        payload.vehicles.push(form)
        added.set(key, { form, row: number })
        addName(form.name, form.licensePlate)
        if (get('lastServiceOn'))
          payload.records.push({
            plate: form.licensePlate,
            description: t('vehicleForm.service.last'),
            performedOn: get('lastServiceOn'),
            odometerKm: get('lastServiceKm'),
            cost: '',
            isService: true,
          })
        rows.push({
          row: number,
          state: 'new',
          values: {
            ...values,
            name: form.name,
            country: form.country,
            vehicleType: form.vehicleType,
          },
        })
        continue
      }

      const licensePlate = findPlate(get('plate'))
      if (!licensePlate) {
        leaveOut(t('transfer.problems.unknownVehicle', { plate: get('plate') }))
        continue
      }
      const shown: Record<string, string> = { ...values, plate: licensePlate }

      if (kind === 'deadlines') {
        const vehicle = added.get(plateKey(licensePlate))
        if (!vehicle) {
          rows.push({ row: number, state: 'existing', values: shown })
          continue
        }
        const deadline = {
          kind: 'custom',
          label: get('label'),
          dueDate: get('dueDate'),
          dueKm: get('dueKm') === '0' ? '' : get('dueKm'),
        }
        if (!deadline.dueDate && !deadline.dueKm) {
          leaveOut(t('validation.deadlineNeedsDue'))
          continue
        }
        vehicle.form.deadlines.push(deadline)
      } else if (kind === 'records') {
        const record: ImportRecord = {
          plate: licensePlate,
          description: get('description'),
          performedOn: get('performedOn'),
          odometerKm: get('odometerKm'),
          cost: get('cost'),
          // Without a date it cannot say when the next service is.
          isService: get('isService') === 'yes' && get('performedOn') !== '',
        }
        const parsed = importRecordSchema.safeParse(record)
        if (!parsed.success) {
          fail(parsed.error.issues)
          continue
        }
        payload.records.push(record)
        if (get('isService') === 'yes' && !record.isService)
          plan.unread.push({
            sheet: sheet.name,
            row: number,
            message: t('transfer.problems.serviceNoDate'),
          })
      } else {
        const resolvedOn = get('resolvedOn')
        const status = (get('status') ||
          (resolvedOn ? 'resolved' : 'open')) as ImportIssue['status']
        const reportedOn = get('reportedOn') || resolvedOn || todayIso()
        const issue: ImportIssue = {
          plate: licensePlate,
          title: get('title'),
          description: get('description'),
          severity: (get('severity') || 'medium') as ImportIssue['severity'],
          status,
          reportedOn,
          resolvedOn: status === 'resolved' ? resolvedOn || reportedOn : '',
          odometerKm: get('odometerKm'),
        }
        const parsed = importIssueSchema.safeParse(issue)
        if (!parsed.success) {
          fail(parsed.error.issues)
          continue
        }
        payload.issues.push(issue)
        shown.status = status
        shown.reportedOn = reportedOn
      }
      rows.push({ row: number, state: 'new', values: shown })
    }
  }
  plan.existing = existingRows.size
  return plan
}
