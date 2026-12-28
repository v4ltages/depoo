import { STORED_KINDS } from '#/lib/deadlines'
import { SUPPORTED_LANGUAGES, i18n } from '#/lib/i18n'

/**
 * Columns of the spreadsheets Depoo reads and writes. An export uses the same
 * columns as an import, so an exported file can always be read back.
 */
export const TRANSFER_KINDS = [
  'vehicles',
  'deadlines',
  'records',
  'issues',
] as const
export type TransferKind = (typeof TRANSFER_KINDS)[number]

export type FieldType =
  | 'text'
  | 'date'
  | 'year'
  | 'int'
  | 'distance'
  | 'money'
  | 'period'
  | 'country'
  | 'vehicleType'
  | 'yesNo'
  | 'severity'
  | 'status'

export interface TransferField {
  key: string
  type: FieldType
  /** Translation key of the column heading. */
  label: string
  required?: boolean
  /** Read from other people's files, but not written by an export. */
  importOnly?: boolean
  /** Other headings for it, lower case, without accents. */
  aliases?: string[]
}

const PLATE_ALIASES = [
  'registration',
  'registration number',
  'reg',
  'reg nr',
  'reg no',
  'regnr',
  'reg number',
  'license plate',
  'licence plate',
  'number plate',
  'plate',
  'plate number',
  'registrinumber',
  'registreerimisnumber',
  'registreerimismark',
  'riiklik number',
  'numbrimark',
  'auto number',
  'auto nr',
  'number',
]

const plate: TransferField = {
  key: 'plate',
  type: 'text',
  label: 'transfer.fields.plate',
  required: true,
  aliases: PLATE_ALIASES,
}

const VEHICLE_ALIASES = ['vehicle', 'soiduk', 'auto', 'masin', 'car']

/** Deadlines with a column of their own; custom ones have their own sheet. */
export const COLUMN_KINDS = STORED_KINDS.filter((kind) => kind !== 'custom')

const DUE_ALIASES: Partial<Record<string, string[]>> = {
  inspection: [
    'mot',
    'mot expiry',
    'inspection expiry',
    'inspection due',
    'technical inspection',
    'ulevaatus',
    'ulevaatus kehtib',
    'ulevaatuse aeg',
    'tehnoulevaatus kehtib',
  ],
  service: ['next service', 'service due', 'jargmine hooldus'],
  tachograph: [
    'tachograph',
    'tahhograaf',
    'soidumeerik',
    'soidumeeriku kalibreerimine',
  ],
  adr: ['adr'],
  vehicleTax: ['tax', 'road tax', 'automaks'],
  warranty: ['warranty until', 'garantii kuni'],
  fireExtinguisher: ['extinguisher', 'kustuti'],
}

export const TRANSFER_FIELDS: Record<TransferKind, TransferField[]> = {
  vehicles: [
    plate,
    {
      key: 'name',
      type: 'text',
      label: 'vehicle.fields.name',
      aliases: [
        'name',
        'nimi',
        'make',
        'brand',
        'make and model',
        'make model',
        'mark',
        'mark ja mudel',
        'mark mudel',
        ...VEHICLE_ALIASES,
      ],
    },
    {
      key: 'model',
      type: 'text',
      label: 'transfer.fields.model',
      importOnly: true,
      aliases: ['model', 'mudel'],
    },
    {
      key: 'country',
      type: 'country',
      label: 'vehicle.fields.country',
      aliases: ['country code', 'registration country', 'riigi kood'],
    },
    {
      key: 'vehicleType',
      type: 'vehicleType',
      label: 'vehicleForm.fields.type',
      aliases: ['type', 'category', 'tuup', 'liik', 'kategooria', 'body type'],
    },
    {
      key: 'year',
      type: 'year',
      label: 'vehicle.fields.year',
      aliases: [
        'model year',
        'year of manufacture',
        'first registration',
        'valjalaskeaasta',
        'esmane registreerimine',
        'esmaregistreerimine',
      ],
    },
    {
      key: 'odometerKm',
      type: 'distance',
      label: 'vehicleForm.fields.mileage',
      aliases: [
        'odometer',
        'odometer reading',
        'current mileage',
        'km',
        'miles',
        'kilometres',
        'kilometers',
        'odomeeter',
        'spidomeeter',
        'labisoidu nait',
      ],
    },
    ...COLUMN_KINDS.map((kind): TransferField => ({
      key: `due.${kind}`,
      type: 'date',
      label:
        kind === 'service'
          ? 'transfer.fields.nextService'
          : `deadlines.kinds.${kind}`,
      aliases: DUE_ALIASES[kind],
    })),
    {
      key: 'dueKm.service',
      type: 'distance',
      label: 'transfer.fields.nextServiceKm',
      aliases: ['next service km', 'jargmine hooldus km'],
    },
    {
      key: 'dueKm.warranty',
      type: 'distance',
      label: 'transfer.fields.warrantyKm',
    },
    {
      key: 'lastServiceOn',
      type: 'date',
      label: 'vehicleForm.service.last',
      importOnly: true,
      aliases: ['last serviced', 'service date', 'hooldus', 'hoolduse kuupaev'],
    },
    {
      key: 'lastServiceKm',
      type: 'distance',
      label: 'transfer.fields.lastServiceKm',
      importOnly: true,
      aliases: ['last service km', 'viimane hooldus km'],
    },
    {
      key: 'serviceIntervalKm',
      type: 'distance',
      label: 'transfer.fields.serviceIntervalKm',
      aliases: ['service interval', 'hooldusintervall', 'hooldusvalp'],
    },
    {
      key: 'serviceIntervalMonths',
      type: 'int',
      label: 'transfer.fields.serviceIntervalMonths',
    },
    {
      key: 'trafficExpiry',
      type: 'date',
      label: 'transfer.fields.trafficExpiry',
      aliases: [
        'third party insurance',
        // Heading of earlier exports, like the two below.
        'traffic insurance expires',
        'traffic insurance',
        'insurance',
        'insurance expiry',
        'insurance until',
        'liikluskindlustus',
        'liikluskindlustus kehtib',
        'kindlustus',
        'kindlustus kuni',
      ],
    },
    {
      key: 'trafficAmount',
      type: 'money',
      label: 'transfer.fields.trafficAmount',
      aliases: [
        'third party insurance',
        'traffic insurance premium',
        'traffic insurance',
        'insurance',
        'insurance cost',
        'liikluskindlustus',
        'kindlustus',
        'kindlustusmakse',
      ],
    },
    {
      key: 'trafficPeriod',
      type: 'period',
      label: 'transfer.fields.trafficPeriod',
      aliases: ['traffic insurance period'],
    },
    {
      key: 'kaskoExpiry',
      type: 'date',
      label: 'transfer.fields.kaskoExpiry',
      aliases: ['kasko', 'casco', 'kasko kehtib', 'comprehensive'],
    },
    {
      key: 'kaskoAmount',
      type: 'money',
      label: 'transfer.fields.kaskoAmount',
      aliases: ['kasko', 'casco', 'kaskomakse', 'comprehensive'],
    },
    {
      key: 'kaskoPeriod',
      type: 'period',
      label: 'transfer.fields.kaskoPeriod',
    },
    {
      key: 'leasingAmount',
      type: 'money',
      label: 'transfer.fields.leasingAmount',
      aliases: ['leasing', 'lease', 'lease payment', 'liising', 'kuumakse'],
    },
    {
      key: 'leasingAmountPeriod',
      type: 'period',
      label: 'transfer.fields.leasingPeriod',
    },
    {
      key: 'leasingEnd',
      type: 'date',
      label: 'deadlines.kinds.leasingEnd',
      aliases: [
        'leasing',
        'leasing end',
        'lease until',
        'liising',
        'liising kuni',
      ],
    },
    {
      key: 'residualValue',
      type: 'money',
      label: 'vehicleDetail.residualValue',
      aliases: ['residual', 'jaakmaksumus'],
    },
    {
      key: 'notes',
      type: 'text',
      label: 'vehicle.sections.notes',
      aliases: ['note', 'comment', 'comments', 'markus', 'kommentaar', 'info'],
    },
  ],
  deadlines: [
    { ...plate, aliases: [...PLATE_ALIASES, ...VEHICLE_ALIASES] },
    {
      key: 'label',
      type: 'text',
      label: 'transfer.fields.deadlineName',
      required: true,
      aliases: ['deadline', 'name', 'tahtaeg', 'nimetus'],
    },
    {
      key: 'dueDate',
      type: 'date',
      label: 'vehicleForm.dueDate',
      aliases: ['date', 'due', 'kuupaev'],
    },
    {
      key: 'dueKm',
      type: 'distance',
      label: 'transfer.fields.dueKm',
      aliases: ['mileage', 'km', 'labisoit'],
    },
  ],
  records: [
    { ...plate, aliases: [...PLATE_ALIASES, ...VEHICLE_ALIASES] },
    {
      key: 'performedOn',
      type: 'date',
      label: 'records.date',
      aliases: [
        'done on',
        'service date',
        'invoice date',
        'aeg',
        'arve kuupaev',
      ],
    },
    {
      key: 'description',
      type: 'text',
      label: 'transfer.fields.work',
      required: true,
      aliases: [
        'work',
        'description',
        'service',
        'repair',
        'details',
        'too',
        'tood',
        'tehtud too',
        'tehtud tood',
        'kirjeldus',
        'hooldus',
        'remont',
        'selgitus',
      ],
    },
    {
      key: 'odometerKm',
      type: 'distance',
      label: 'vehicleForm.fields.mileage',
      aliases: ['odometer', 'km', 'miles', 'odomeeter', 'spidomeeter'],
    },
    {
      key: 'cost',
      type: 'money',
      label: 'transfer.fields.cost',
      aliases: [
        'price',
        'amount',
        'total',
        'sum',
        'hind',
        'summa',
        'kokku',
        'kulu',
      ],
    },
    {
      key: 'isService',
      type: 'yesNo',
      label: 'transfer.fields.isService',
      aliases: ['scheduled', 'plaaniline'],
    },
  ],
  issues: [
    { ...plate, aliases: [...PLATE_ALIASES, ...VEHICLE_ALIASES] },
    {
      key: 'title',
      type: 'text',
      label: 'transfer.fields.issue',
      required: true,
      aliases: ['issue', 'problem', 'fault', 'defect', 'title', 'viga', 'rike'],
    },
    {
      key: 'description',
      type: 'text',
      label: 'issues.description',
      aliases: ['description', 'notes', 'markused'],
    },
    {
      key: 'severity',
      type: 'severity',
      label: 'issues.severity',
      aliases: ['priority', 'prioriteet'],
    },
    {
      key: 'status',
      type: 'status',
      label: 'issues.status',
      aliases: ['state', 'staatus'],
    },
    {
      key: 'reportedOn',
      type: 'date',
      label: 'issues.reportedOn',
      aliases: ['date', 'found', 'reported on', 'kuupaev'],
    },
    {
      key: 'resolvedOn',
      type: 'date',
      label: 'issues.resolvedOn',
      aliases: ['fixed', 'fixed on', 'resolved on', 'parandatud'],
    },
    {
      key: 'odometerKm',
      type: 'distance',
      label: 'vehicleForm.fields.mileage',
      aliases: ['odometer', 'km', 'miles', 'odomeeter'],
    },
  ],
}

/** "Läbisõit (km)" and "labisoit" read the same. */
export function normalizeHeading(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** Every text a translation key has, normalised, in all languages. */
export function inAllLanguages(key: string): string[] {
  return SUPPORTED_LANGUAGES.map((lang) =>
    normalizeHeading(i18n.getFixedT(lang)(key)),
  )
}

/** Same key Postgres generates for `vehicles.license_plate_key`. */
export function plateKey(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, '')
}
