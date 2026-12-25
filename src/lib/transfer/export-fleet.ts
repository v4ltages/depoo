import { asc, eq, inArray, sql } from 'drizzle-orm'
import { db } from '#/db/index'
import {
  insurancePolicies,
  issueRecords,
  issues,
  vehicleDeadlines,
  vehicleRecords,
  vehicles,
} from '#/db/schema'
import type { DistanceUnit } from '#/lib/auth-context'
import { getCountryName } from '#/lib/countries'
import { kmToDistanceInput, todayIso } from '#/lib/dates'
import { i18n } from '#/lib/i18n'
import type { Lang } from '#/lib/i18n'
import type { ExportQuery } from '#/lib/schemas/transfer'
import { TRANSFER_FIELDS, TRANSFER_KINDS } from './fields'
import type { TransferField, TransferKind } from './fields'
import { SPREADSHEET_TYPES, writeSpreadsheet } from './spreadsheet'
import type { Sheet, SheetCell } from './spreadsheet'

type Value = string | number | null
type Row = Record<string, Value>

async function loadRows(userId: string): Promise<Record<TransferKind, Row[]>> {
  const fleet = await db
    .select()
    .from(vehicles)
    .where(eq(vehicles.userId, userId))
    .orderBy(asc(vehicles.name))
  const ids = fleet.map((vehicle) => vehicle.id)
  if (ids.length === 0)
    return { vehicles: [], deadlines: [], records: [], issues: [] }

  const [policies, deadlines, records, issueRows] = await Promise.all([
    db
      .select()
      .from(insurancePolicies)
      .where(inArray(insurancePolicies.vehicleId, ids)),
    db
      .select()
      .from(vehicleDeadlines)
      .where(inArray(vehicleDeadlines.vehicleId, ids)),
    db
      .select()
      .from(vehicleRecords)
      .where(inArray(vehicleRecords.vehicleId, ids))
      .orderBy(
        sql`coalesce(${vehicleRecords.performedOn}, ${vehicleRecords.createdAt}::date)`,
      ),
    db
      .select()
      .from(issues)
      .where(inArray(issues.vehicleId, ids))
      .orderBy(asc(issues.reportedOn)),
  ])
  const plates = new Map(fleet.map((item) => [item.id, item.licensePlate]))
  const plateOf = (row: { vehicleId: string }) =>
    plates.get(row.vehicleId) ?? null

  return {
    vehicles: fleet.map((vehicle) => {
      const own = deadlines.filter((row) => row.vehicleId === vehicle.id)
      const policy = (kind: string) =>
        policies.find(
          (row) => row.vehicleId === vehicle.id && row.kind === kind,
        )
      const [kasko, traffic] = [policy('kasko'), policy('traffic')]
      return {
        ...vehicle,
        createdAt: null,
        updatedAt: null,
        plate: vehicle.licensePlate,
        leasingAmountPeriod:
          vehicle.leasingAmount === null ? null : vehicle.leasingAmountPeriod,
        ...Object.fromEntries(
          own.flatMap((row) => [
            [`due.${row.kind}`, row.dueDate],
            [`dueKm.${row.kind}`, row.dueKm],
          ]),
        ),
        kaskoAmount: kasko?.amount ?? null,
        kaskoPeriod: kasko?.amount ? kasko.period : null,
        kaskoExpiry: kasko?.expiresOn ?? null,
        trafficAmount: traffic?.amount ?? null,
        trafficPeriod: traffic?.amount ? traffic.period : null,
        trafficExpiry: traffic?.expiresOn ?? null,
      }
    }),
    deadlines: deadlines
      .filter((row) => row.kind === 'custom')
      .map((row) => ({
        plate: plateOf(row),
        label: row.label,
        dueDate: row.dueDate,
        dueKm: row.dueKm,
      })),
    records: records.map((row) => ({
      plate: plateOf(row),
      performedOn: row.performedOn,
      description: row.description,
      odometerKm: row.odometerKm,
      cost: row.cost,
      isService: row.isService ? 'yes' : 'no',
    })),
    issues: issueRows.map((row) => ({
      id: row.id,
      plate: plateOf(row),
      title: row.title,
      description: row.description,
      severity: row.severity,
      status: row.status,
      reportedOn: row.reportedOn,
      resolvedOn: row.resolvedOn,
      odometerKm: row.odometerKm,
    })),
  }
}

/** Puts the texts that belong together under each other. */
export function linesById(rows: Array<[string, string]>): Map<string, string> {
  const lines = new Map<string, string>()
  for (const [id, text] of rows) {
    const before = lines.get(id)
    lines.set(id, before === undefined ? text : `${before}\n${text}`)
  }
  return lines
}

/** What was done about each issue. Only shown: an import cannot read it. */
async function loadIssueLinks(userId: string): Promise<Map<string, string>> {
  const rows = await db
    .select({
      issueId: issueRecords.issueId,
      description: vehicleRecords.description,
      performedOn: vehicleRecords.performedOn,
    })
    .from(issueRecords)
    .innerJoin(vehicleRecords, eq(issueRecords.recordId, vehicleRecords.id))
    .innerJoin(vehicles, eq(vehicleRecords.vehicleId, vehicles.id))
    .where(eq(vehicles.userId, userId))
  return linesById(
    rows.map((row) => [
      row.issueId,
      [row.performedOn, row.description].filter(Boolean).join(' '),
    ]),
  )
}

const ISSUE_LINKS: TransferField = {
  key: 'repairs',
  type: 'text',
  label: 'transfer.fields.repairs',
}

interface SheetOptions {
  /** Only the headings, to fill in. */
  template?: boolean
  /** Adds which records belong to an issue. */
  links?: boolean
}

/** The lists as sheets, in the reader's language and distance unit. */
export async function fleetSheets(
  userId: string,
  lang: Lang,
  unit: DistanceUnit,
  { template = false, links = false }: SheetOptions = {},
): Promise<Sheet[]> {
  const t = i18n.getFixedT(lang)
  const empty = { vehicles: [], deadlines: [], records: [], issues: [] }
  const rows: Record<TransferKind, Row[]> = template
    ? empty
    : await loadRows(userId)
  if (links) {
    const repairs = await loadIssueLinks(userId)
    for (const row of rows.issues)
      row.repairs = repairs.get(String(row.id)) ?? null
  }

  const heading = (field: TransferField) =>
    field.type === 'distance'
      ? `${t(field.label)} (${unit})`
      : field.type === 'money'
        ? `${t(field.label)} (€)`
        : t(field.label)

  /** Numbers stay numbers and codes become words. */
  const read = (field: TransferField, row: Row): Value => {
    const value = Object.hasOwn(row, field.key) ? row[field.key] : null
    if (value === null || value === '') return null
    switch (field.type) {
      case 'distance':
        return Number(kmToDistanceInput(Number(value), unit))
      case 'money':
        return Number(value)
      case 'country':
        return getCountryName(String(value), lang)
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

  const cell = (field: TransferField, row: Row): SheetCell => {
    const value = read(field, row)
    if (value === null) return null
    if (typeof value === 'number') return { type: 'number', value }
    return { type: field.type === 'date' ? 'date' : 'text', value }
  }

  return TRANSFER_KINDS.map((kind) => {
    const fields = TRANSFER_FIELDS[kind].filter((field) => !field.importOnly)
    if (links && kind === 'issues') fields.push(ISSUE_LINKS)
    return {
      name: t(`transfer.kinds.${kind}`),
      columns: fields.map((field) => ({
        heading: heading(field),
        width: Math.max(
          heading(field).length + 3,
          field.type === 'text' && field.key !== 'plate' ? 28 : 12,
        ),
      })),
      rows: rows[kind].map((row) => fields.map((field) => cell(field, row))),
    }
  })
}

function writeCsv({ columns, rows }: Sheet, lang: Lang): string {
  // Excel in Estonian expects ; between values and a decimal comma.
  const separator = lang === 'et' ? ';' : ','
  const plain = (cell: SheetCell) => {
    if (cell === null) return ''
    if (cell.type === 'number')
      return lang === 'et'
        ? String(cell.value).replace('.', ',')
        : String(cell.value)
    // Text starting like this would run as a formula when opened.
    const text = /^[=+\-@\t\r]/.test(cell.value) ? `'${cell.value}` : cell.value
    return /["\r\n;,\t]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const headings = columns.map(({ heading }): SheetCell => ({
    type: 'text',
    value: heading,
  }))
  const lines = [headings, ...rows].map((row) => row.map(plain).join(separator))
  // The mark at the start tells Excel the file is UTF-8.
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

/** The whole fleet as a file. */
export async function exportFleet(
  userId: string,
  { format, kind, template }: ExportQuery,
  lang: Lang,
  unit: DistanceUnit,
) {
  const t = i18n.getFixedT(lang)
  const sheets = await fleetSheets(userId, lang, unit, { template })
  const stem = template ? t('transfer.templateFile') : `depoo-${todayIso()}`
  if (format !== 'csv')
    return {
      name: `${stem}.${format}`,
      type: SPREADSHEET_TYPES[format],
      body: await writeSpreadsheet(format, sheets, lang),
    }
  const list = sheets[TRANSFER_KINDS.indexOf(kind)]
  return {
    name: `${stem}-${list.name.toLowerCase().replace(/\s+/g, '-')}.csv`,
    type: 'text/csv; charset=utf-8',
    body: new TextEncoder().encode(writeCsv(list, lang)),
  }
}
