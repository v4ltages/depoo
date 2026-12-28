import { asc, desc, eq } from 'drizzle-orm'
import { db } from '#/db/index'
import {
  deadlineNotices,
  documents,
  issueDocuments,
  issues,
  recordDocuments,
  sessions,
  users,
  vehicleRecords,
  vehicles,
} from '#/db/schema'
import type { DistanceUnit } from '#/lib/auth-context'
import { KM_PER_MILE, todayIso, toIsoDate } from '#/lib/dates'
import { deadlineName } from '#/lib/deadlines'
import type { DeadlineKind } from '#/lib/deadlines'
import { i18n } from '#/lib/i18n'
import type { Lang } from '#/lib/i18n'
import { getStorage } from '#/lib/storage'
import { fleetSheets, linesById } from './export-fleet'
import { writeSpreadsheet } from './spreadsheet'
import type { Sheet, SheetCell, SpreadsheetFormat } from './spreadsheet'
import { zip } from './zip'

const text = (value: string | null): SheetCell =>
  value ? { type: 'text', value } : null
const day = (value: Date | null): SheetCell =>
  value && { type: 'date', value: toIsoDate(value) }

/** Who the account belongs to and its settings, as one row. */
async function accountSheet(userId: string, lang: Lang): Promise<Sheet> {
  const t = i18n.getFixedT(lang)
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) })
  if (!user) throw new Error('Not found')
  const names: Array<[string, SheetCell]> =
    user.accountType === 'company'
      ? [
          [t('auth.register.companyName'), text(user.companyName)],
          [t('account.company.vatNumber'), text(user.vatNumber)],
        ]
      : [
          [t('auth.register.firstName'), text(user.firstName)],
          [t('auth.register.lastName'), text(user.lastName)],
        ]
  const cells: Array<[string, SheetCell]> = [
    [
      t('auth.register.accountType'),
      text(t(`auth.register.${user.accountType as 'company' | 'person'}`)),
    ],
    ...names,
    [t('auth.register.email'), text(user.email)],
    [t('transfer.account.confirmed'), day(user.emailVerifiedAt)],
    [t('transfer.account.created'), day(user.createdAt)],
    [t('common.language'), text(user.language)],
    [t('account.distanceUnit'), text(user.distanceUnit)],
    [
      t('account.reminders.title'),
      text(
        user.deadlineNoticeDays === null
          ? t('account.reminders.off')
          : t('account.reminders.days', { days: user.deadlineNoticeDays }),
      ),
    ],
  ]
  return {
    name: t('transfer.account.title'),
    columns: cells.map(([heading]) => ({
      heading,
      width: Math.max(heading.length + 3, 24),
    })),
    rows: [cells.map(([, cell]) => cell)],
  }
}

/** Where the account is signed in, sign-ins that have run out included. */
async function devicesSheet(userId: string, lang: Lang): Promise<Sheet> {
  const t = i18n.getFixedT(lang)
  const rows = await db.query.sessions.findMany({
    where: eq(sessions.userId, userId),
    columns: { device: true, lastUsedAt: true, expiresAt: true },
    orderBy: desc(sessions.expiresAt),
  })
  return {
    name: t('account.devices.title'),
    columns: [
      { heading: t('transfer.devices.device'), width: 28 },
      { heading: t('transfer.devices.lastUsed'), width: 20 },
      { heading: t('transfer.devices.until'), width: 20 },
    ],
    rows: rows.map((row) => [
      text(row.device ?? t('account.devices.unknown')),
      day(row.lastUsedAt),
      day(row.expiresAt),
    ]),
  }
}

/** The deadline reminders emailed so far. */
async function remindersSheet(
  userId: string,
  lang: Lang,
  unit: DistanceUnit,
): Promise<Sheet> {
  const t = i18n.getFixedT(lang)
  const rows = await db
    .select({
      plate: vehicles.licensePlate,
      kind: deadlineNotices.kind,
      label: deadlineNotices.label,
      due: deadlineNotices.due,
      stage: deadlineNotices.stage,
      sentAt: deadlineNotices.sentAt,
    })
    .from(deadlineNotices)
    .innerJoin(vehicles, eq(deadlineNotices.vehicleId, vehicles.id))
    .where(eq(vehicles.userId, userId))
    .orderBy(desc(deadlineNotices.sentAt), asc(vehicles.licensePlate))
  return {
    name: t('transfer.reminders.title'),
    columns: [
      { heading: t('transfer.fields.plate'), width: 22 },
      { heading: t('transfer.fields.deadlineName'), width: 28 },
      { heading: t('vehicleForm.dueDate'), width: 14 },
      { heading: `${t('transfer.fields.dueKm')} (${unit})`, width: 24 },
      { heading: t('issues.status'), width: 20 },
      { heading: t('transfer.reminders.sent'), width: 14 },
    ],
    rows: rows.map((row) => {
      // Stored as "2027-03-01|120000", either part may be empty.
      const [date, km] = row.due.split('|')
      const kind = row.kind as DeadlineKind
      return [
        text(row.plate),
        text(deadlineName({ kind, label: row.label }, t)),
        date ? { type: 'date', value: date.slice(0, 10) } : null,
        km
          ? {
              type: 'number',
              value: Math.round(Number(km) / (unit === 'mi' ? KM_PER_MILE : 1)),
            }
          : null,
        text(t(`dashboard.board.${row.stage}`)),
        day(row.sentAt),
      ]
    }),
  }
}

/** Every uploaded file, with what it is attached to. */
async function loadFiles(userId: string) {
  const [files, ofRecords, ofIssues] = await Promise.all([
    db
      .select({
        id: documents.id,
        key: documents.filename,
        originalName: documents.originalName,
        label: documents.label,
        createdAt: documents.createdAt,
        plate: vehicles.licensePlate,
      })
      .from(documents)
      .innerJoin(vehicles, eq(documents.vehicleId, vehicles.id))
      .where(eq(vehicles.userId, userId))
      .orderBy(asc(vehicles.name), asc(documents.createdAt)),
    db
      .select({
        documentId: recordDocuments.documentId,
        name: vehicleRecords.description,
      })
      .from(recordDocuments)
      .innerJoin(
        vehicleRecords,
        eq(recordDocuments.recordId, vehicleRecords.id),
      )
      .innerJoin(vehicles, eq(vehicleRecords.vehicleId, vehicles.id))
      .where(eq(vehicles.userId, userId)),
    db
      .select({ documentId: issueDocuments.documentId, name: issues.title })
      .from(issueDocuments)
      .innerJoin(issues, eq(issueDocuments.issueId, issues.id))
      .innerJoin(vehicles, eq(issues.vehicleId, vehicles.id))
      .where(eq(vehicles.userId, userId)),
  ])
  const links = linesById(
    [...ofRecords, ...ofIssues].map((row) => [row.documentId, row.name]),
  )
  return files.map((file) => ({
    ...file,
    attachedTo: links.get(file.id) ?? null,
  }))
}

/** A name that works as one file or folder on any computer. */
function safeName(name: string): string {
  const safe = name
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_')
    .replace(/^[\s.]+|[\s.]+$/g, '')
  return Array.from(safe).slice(0, 120).join('') || '_'
}

/** Splits "invoice.pdf" into "invoice" and ".pdf". */
function splitName(name: string): [string, string] {
  const extension = /\.[A-Za-z0-9]{1,12}$/.exec(name)?.[0] ?? ''
  return [name.slice(0, name.length - extension.length), extension]
}

/** Gives files paths such as files/123 ABC/invoice (2).pdf, none twice. */
function pathMaker() {
  const taken = new Set<string>()
  return (plate: string, originalName: string, label: string | null) => {
    const [base, extension] = splitName(originalName)
    // A renamed file may have lost its extension.
    const name =
      label && splitName(label)[1] === extension
        ? splitName(label)[0]
        : (label ?? base)
    const start = `files/${safeName(plate)}/${safeName(name)}`
    let path = start + extension
    for (let n = 2; taken.has(path.toLowerCase()); n++)
      path = `${start} (${n})${extension}`
    taken.add(path.toLowerCase())
    return path
  }
}

/**
 * All there is of an account in one zip: a spreadsheet, and every uploaded
 * file the way it was uploaded.
 */
export async function exportEverything(
  userId: string,
  format: SpreadsheetFormat,
  lang: Lang,
  unit: DistanceUnit,
) {
  const t = i18n.getFixedT(lang)
  const [account, devices, reminders, fleet, files, storage] =
    await Promise.all([
      accountSheet(userId, lang),
      devicesSheet(userId, lang),
      remindersSheet(userId, lang, unit),
      fleetSheets(userId, lang, unit, { links: true }),
      loadFiles(userId),
      getStorage(),
    ])
  const stem = `depoo-${todayIso()}`

  async function* entries() {
    const pathFor = pathMaker()
    const rows: SheetCell[][] = []
    for (const file of files) {
      const body = await storage.get(file.key)
      const name = pathFor(file.plate, file.originalName, file.label)
      if (body) yield { name, body, date: file.createdAt }
      rows.push([
        text(file.plate),
        text(body ? name : t('transfer.files.missing', { name })),
        day(file.createdAt),
        text(file.attachedTo),
      ])
    }
    const list: Sheet = {
      name: t('transfer.files.title'),
      columns: [
        { heading: t('transfer.fields.plate'), width: 15 },
        { heading: t('transfer.files.path'), width: 48 },
        { heading: t('transfer.files.added'), width: 14 },
        { heading: t('transfer.files.attachedTo'), width: 40 },
      ],
      rows,
    }
    // Last, since only now it is known whether every file was there.
    yield {
      name: `${stem}.${format}`,
      body: await writeSpreadsheet(
        format,
        [account, devices, ...fleet, reminders, list],
        lang,
      ),
    }
  }

  return { name: `${stem}.zip`, type: 'application/zip', body: zip(entries()) }
}
