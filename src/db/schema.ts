import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { ISSUE_SEVERITIES, ISSUE_STATUSES } from '#/lib/issue-types'

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text().notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    // An account is either a company or a private person; the CHECKs below
    // guarantee exactly the matching name fields are filled.
    accountType: text('account_type').notNull().default('company'),
    companyName: text('company_name'),
    // Capitals without spaces, starting with the country: EE123456789.
    vatNumber: text('vat_number'),
    firstName: text('first_name'),
    lastName: text('last_name'),
    // Derived by Postgres, so it can never drift from the source fields.
    displayName: text('display_name')
      .notNull()
      .generatedAlwaysAs(
        sql`case when account_type = 'company' then company_name else first_name || ' ' || last_name end`,
      ),
    distanceUnit: text('distance_unit').notNull().default('km'),
    // The language emails are written in: the last one used in the app.
    language: text('language').notNull().default('en'),
    // Set once a link sent to the address was opened. Reminders wait for it.
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    // How long before a deadline to send a reminder; null is never.
    deadlineNoticeDays: integer('deadline_notice_days').default(30),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    check('users_email_normalized', sql`${t.email} = lower(trim(${t.email}))`),
    check('users_distance_unit', sql`${t.distanceUnit} in ('km', 'mi')`),
    check('users_language', sql`${t.language} in ('en', 'et')`),
    check(
      'users_deadline_notice_days',
      sql`${t.deadlineNoticeDays} is null or ${t.deadlineNoticeDays} in (7, 30)`,
    ),
    check('users_account_type', sql`${t.accountType} in ('company', 'person')`),
    check(
      'users_vat_number',
      sql`${t.vatNumber} is null or (${t.accountType} = 'company'
          and ${t.vatNumber} ~ '^[A-Z]{2}[A-Z0-9+*]{2,14}$')`,
    ),
    check(
      'users_name_by_account_type',
      sql`(${t.accountType} = 'company'
          and btrim(coalesce(${t.companyName}, '')) <> ''
          and ${t.firstName} is null and ${t.lastName} is null)
        or (${t.accountType} = 'person'
          and btrim(coalesce(${t.firstName}, '')) <> ''
          and btrim(coalesce(${t.lastName}, '')) <> ''
          and ${t.companyName} is null)`,
    ),
  ],
)

/** One row per signed-in browser. Deleting it signs that browser out. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    // For the list of signed-in devices, e.g. "Chrome, Windows".
    device: text('device'),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  },
  (t) => [index('sessions_user_id_idx').on(t.userId)],
)

export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    licensePlate: text('license_plate').notNull(),
    licensePlateKey: text('license_plate_key')
      .notNull()
      .generatedAlwaysAs(
        () => sql`upper(regexp_replace(license_plate, '[^A-Z0-9]', '', 'g'))`,
      ),
    country: text('country').notNull(),
    vehicleType: text('vehicle_type').notNull().default('car'),
    year: integer('year'),
    odometerKm: integer('odometer_km'),
    leasingAmount: numeric('leasing_amount', { precision: 10, scale: 2 }),
    leasingAmountPeriod: text('leasing_amount_period')
      .notNull()
      .default('month'),
    leasingEnd: date('leasing_end'),
    residualValue: numeric('residual_value', { precision: 10, scale: 2 }),
    // Service plan: due every N km and/or N months after the last service
    // record (vehicle_records.is_service). Next service is computed.
    serviceIntervalKm: integer('service_interval_km'),
    serviceIntervalMonths: integer('service_interval_months'),
    notes: text('notes'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('vehicles_user_id_idx').on(t.userId),
    unique('vehicles_user_id_license_plate_key_unique').on(
      t.userId,
      t.licensePlateKey,
    ),
    check(
      'vehicles_license_plate_normalized',
      sql`${t.licensePlate} = upper(regexp_replace(trim(${t.licensePlate}), '\\s+', ' ', 'g'))`,
    ),
    check('vehicles_country_code', sql`${t.country} ~ '^[A-Z]{2}$'`),
    check(
      'vehicles_service_interval_positive',
      sql`(${t.serviceIntervalKm} is null or ${t.serviceIntervalKm} > 0) and (${t.serviceIntervalMonths} is null or ${t.serviceIntervalMonths} > 0)`,
    ),
    check(
      // db:push only notices a changed check by its name: rename it with the list.
      'vehicles_type_valid_v2',
      sql`${t.vehicleType} in ('car', 'van', 'truck', 'bus', 'trailer')`,
    ),
    check(
      'vehicles_year_range',
      sql`${t.year} is null or ${t.year} between 1900 and 2099`,
    ),
    check(
      'vehicles_odometer_positive',
      sql`${t.odometerKm} is null or ${t.odometerKm} >= 0`,
    ),
    check(
      'vehicles_leasing_amount_positive',
      sql`${t.leasingAmount} is null or ${t.leasingAmount} >= 0`,
    ),
    check(
      'vehicles_residual_value_positive',
      sql`${t.residualValue} is null or ${t.residualValue} >= 0`,
    ),
    check(
      'vehicles_leasing_amount_period_valid',
      sql`${t.leasingAmountPeriod} in ('year', 'quarter', 'month')`,
    ),
  ],
)

export const documents = pgTable(
  'documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    filename: text('filename').notNull(),
    originalName: text('original_name').notNull(),
    mimeType: text('mime_type').notNull(),
    size: integer('size').notNull(),
    label: text('label'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('documents_vehicle_id_idx').on(t.vehicleId),
    check('documents_size_positive', sql`${t.size} >= 0`),
  ],
)

/** Insurance policies: one row per policy (kasko, traffic) and vehicle. */
export const insurancePolicies = pgTable(
  'insurance_policies',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    amount: numeric('amount', { precision: 10, scale: 2 }),
    period: text('period').notNull().default('year'),
    expiresOn: date('expires_on'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    unique('insurance_policies_vehicle_kind_unique').on(t.vehicleId, t.kind),
    check(
      'insurance_policies_kind_valid',
      sql`${t.kind} in ('kasko', 'traffic')`,
    ),
    check(
      'insurance_policies_period_valid',
      sql`${t.period} in ('year', 'quarter', 'month')`,
    ),
    check(
      'insurance_policies_amount_positive',
      sql`${t.amount} is null or ${t.amount} >= 0`,
    ),
    check(
      'insurance_policies_has_data',
      sql`${t.amount} is not null or ${t.expiresOn} is not null`,
    ),
  ],
)

/**
 * Every dated obligation of a vehicle except insurance (on its policy) and the
 * lease end (on the vehicle): inspection, recertification, a fixed service
 * appointment, tachograph calibration, ADR approval, vehicle tax, warranty,
 * fire extinguisher or a custom one. Due by a date, a mileage, or whichever
 * comes first. One row per kind, except custom.
 */
export const vehicleDeadlines = pgTable(
  'vehicle_deadlines',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    label: text('label'),
    dueDate: date('due_date'),
    dueKm: integer('due_km'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('vehicle_deadlines_vehicle_id_idx').on(t.vehicleId),
    uniqueIndex('vehicle_deadlines_vehicle_kind_unique')
      .on(t.vehicleId, t.kind)
      .where(sql`${t.kind} <> 'custom'`),
    check(
      'vehicle_deadlines_kind_valid',
      sql`${t.kind} in ('inspection', 'recertification', 'service', 'tachograph', 'adr', 'vehicleTax', 'warranty', 'fireExtinguisher', 'custom')`,
    ),
    check(
      'vehicle_deadlines_due_set',
      sql`${t.dueDate} is not null or ${t.dueKm} is not null`,
    ),
    check(
      'vehicle_deadlines_custom_label',
      sql`${t.kind} <> 'custom' or length(trim(coalesce(${t.label}, ''))) > 0`,
    ),
    check(
      'vehicle_deadlines_due_km_positive',
      sql`${t.dueKm} is null or ${t.dueKm} >= 0`,
    ),
  ],
)

/**
 * Reminders already emailed, so each deadline is announced once when it comes
 * near and once when it is overdue. `due` holds the date and mileage it was
 * due at: moving a deadline starts over.
 */
export const deadlineNotices = pgTable(
  'deadline_notices',
  {
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    label: text('label').notNull().default(''),
    due: text('due').notNull(),
    stage: text('stage', { enum: ['soon', 'overdue'] }).notNull(),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({
      columns: [t.vehicleId, t.kind, t.label, t.due, t.stage],
    }),
  ],
)

export const vehicleRecords = pgTable(
  'vehicle_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    description: text('description').notNull(),
    performedOn: date('performed_on'),
    odometerKm: integer('odometer_km'),
    cost: numeric('cost', { precision: 10, scale: 2 }),
    /** A regular service; the latest one anchors the next-service estimate. */
    isService: boolean('is_service').notNull().default(false),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('vehicle_records_vehicle_id_idx').on(t.vehicleId),
    index('vehicle_records_vehicle_performed_on_idx').on(
      t.vehicleId,
      t.performedOn,
    ),
    check(
      'vehicle_records_description_not_blank',
      sql`length(trim(${t.description})) > 0`,
    ),
    check(
      'vehicle_records_cost_positive',
      sql`${t.cost} is null or ${t.cost} >= 0`,
    ),
    check(
      'vehicle_records_odometer_positive',
      sql`${t.odometerKm} is null or ${t.odometerKm} >= 0`,
    ),
  ],
)

export const recordDocuments = pgTable(
  'record_documents',
  {
    recordId: uuid('record_id')
      .notNull()
      .references(() => vehicleRecords.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.recordId, t.documentId] }),
    index('record_documents_document_id_idx').on(t.documentId),
  ],
)

export const issues = pgTable(
  'issues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    status: text('status', { enum: ISSUE_STATUSES }).notNull().default('open'),
    severity: text('severity', { enum: ISSUE_SEVERITIES })
      .notNull()
      .default('medium'),
    reportedOn: date('reported_on')
      .notNull()
      .default(sql`current_date`),
    resolvedOn: date('resolved_on'),
    odometerKm: integer('odometer_km'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('issues_vehicle_id_idx').on(t.vehicleId),
    index('issues_vehicle_status_idx').on(t.vehicleId, t.status),
    check(
      'issues_status_valid',
      sql`${t.status} in ('open', 'in_progress', 'resolved', 'dismissed')`,
    ),
    check(
      'issues_severity_valid',
      sql`${t.severity} in ('low', 'medium', 'high', 'critical')`,
    ),
    check('issues_title_not_blank', sql`length(trim(${t.title})) > 0`),
    check(
      'issues_description_not_blank',
      sql`${t.description} is null or length(trim(${t.description})) > 0`,
    ),
    check(
      'issues_resolved_state',
      sql`(${t.status} = 'resolved') = (${t.resolvedOn} is not null)`,
    ),
    check(
      'issues_resolved_on_order',
      sql`${t.resolvedOn} is null or ${t.resolvedOn} >= ${t.reportedOn}`,
    ),
    check(
      'issues_odometer_positive',
      sql`${t.odometerKm} is null or ${t.odometerKm} >= 0`,
    ),
  ],
)

export const issueDocuments = pgTable(
  'issue_documents',
  {
    issueId: uuid('issue_id')
      .notNull()
      .references(() => issues.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.issueId, t.documentId] }),
    index('issue_documents_document_id_idx').on(t.documentId),
  ],
)

export const issueRecords = pgTable(
  'issue_records',
  {
    issueId: uuid('issue_id')
      .notNull()
      .references(() => issues.id, { onDelete: 'cascade' }),
    recordId: uuid('record_id')
      .notNull()
      .references(() => vehicleRecords.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.issueId, t.recordId] }),
    index('issue_records_record_id_idx').on(t.recordId),
  ],
)
