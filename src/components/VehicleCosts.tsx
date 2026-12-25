import { ArrowRight, Receipt } from '@keyline-icons/react'
import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CALENDAR_PERIODS,
  RECENT_PERIODS,
  costInRange,
  costRange,
  inRange,
  setCostPeriod,
  useCostPeriod,
} from '#/lib/costs'
import type { CostPeriod } from '#/lib/costs'
import { formatDate, formatMoney, useLocale } from '#/lib/dates'
import type { VehicleRow } from './VehicleTable'
import { SectionTitle } from './ui/section'
import { Select } from './ui/input'

/** A record as the overview needs it, newest first. */
interface RecordSummary {
  id: string
  description: string
  date: string
  cost: string | null
}

const RECORDS_SHOWN = 5

function CostRow({
  label,
  note,
  strong = false,
  children,
}: {
  label: string
  note?: string
  strong?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
      <dt className={strong ? 'font-semibold' : 'text-muted-foreground'}>
        {label}
        {note && (
          <span className="block text-xs font-normal text-muted-foreground">
            {note}
          </span>
        )}
      </dt>
      <dd
        className={`shrink-0 text-right font-semibold tabular-nums ${strong ? 'font-display text-lg font-bold' : ''}`}
      >
        {children}
      </dd>
    </div>
  )
}

/** What the vehicle cost in a chosen period, and the latest records in it. */
export default function VehicleCosts({
  vehicle,
  records,
}: {
  vehicle: VehicleRow
  records: RecordSummary[]
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const period = useCostPeriod()
  const range = costRange(period)

  const money = (amount: number) => formatMoney(amount.toFixed(2), locale)
  const rate = (amount: string | null, paidPer: string) =>
    `${formatMoney(amount, locale)} ${t(
      paidPer === 'month'
        ? 'vehicleDetail.perMonth'
        : paidPer === 'quarter'
          ? 'vehicleDetail.perQuarter'
          : 'vehicleDetail.perYear',
    )}`

  const shown = records.filter((record) => inRange(record.date, range))
  const work = shown.reduce((sum, record) => sum + Number(record.cost ?? 0), 0)

  // Insurance and leasing are prices, not payments: their share of the period.
  const regular = [
    ...(vehicle.policies ?? []).map((policy) => ({
      key: policy.kind,
      label: t(`deadlines.kinds.${policy.kind}`),
      amount: policy.amount,
      paidPer: policy.period,
      endsOn: policy.expiresOn,
    })),
    {
      key: 'leasing',
      label: t('vehicle.sections.leasing'),
      amount: vehicle.leasingAmount,
      paidPer: vehicle.leasingAmountPeriod,
      endsOn: vehicle.leasingEnd,
    },
  ]
    .filter((item) => item.amount !== null)
    .map((item) => ({
      ...item,
      cost: range
        ? costInRange(item.amount, item.paidPer, item.endsOn, range)
        : 0,
    }))
  const counted = regular.filter((item) => item.cost > 0)
  const total = counted.reduce((sum, item) => sum + item.cost, work)

  const option = (value: CostPeriod) => (
    <option key={value} value={value}>
      {t(`costs.periods.${value}`)}
    </option>
  )

  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3 sm:-mt-1 sm:mb-2 [&>h2]:mb-0">
        <SectionTitle icon={<Receipt aria-hidden="true" />}>
          {t('vehicle.sections.costs')}
        </SectionTitle>
        <label htmlFor="cost-period" className="sr-only">
          {t('costs.period')}
        </label>
        <Select
          id="cost-period"
          value={period}
          onChange={(event) => setCostPeriod(event.target.value as CostPeriod)}
          className="w-44"
        >
          <optgroup label={t('costs.recent')}>
            {RECENT_PERIODS.map(option)}
          </optgroup>
          <optgroup label={t('costs.calendar')}>
            {CALENDAR_PERIODS.map(option)}
          </optgroup>
          {option('all')}
        </Select>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <dl className="divide-y divide-border">
          <CostRow
            label={t('costs.work')}
            note={t('costs.recordCount', { count: shown.length })}
          >
            {money(work)}
          </CostRow>
          {range
            ? counted.map((item) => (
                <CostRow
                  key={item.key}
                  label={item.label}
                  note={rate(item.amount, item.paidPer)}
                >
                  ≈ {money(item.cost)}
                </CostRow>
              ))
            : regular.map((item) => (
                <CostRow key={item.key} label={item.label}>
                  {rate(item.amount, item.paidPer)}
                </CostRow>
              ))}
          {counted.length > 0 && (
            <CostRow strong label={t('vehicleDetail.totalCosts')}>
              ≈ {money(total)}
            </CostRow>
          )}
          {vehicle.residualValue !== null && (
            <CostRow label={t('vehicleDetail.residualValue')}>
              {formatMoney(vehicle.residualValue, locale)}
            </CostRow>
          )}
        </dl>
      </div>

      <h3 className="mt-6 mb-2 text-base font-bold">{t('costs.latest')}</h3>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t(records.length === 0 ? 'costs.noRecords' : 'costs.noneInPeriod')}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {shown.slice(0, RECORDS_SHOWN).map((record) => (
            <li key={record.id}>
              <Link
                to="/vehicles/$vehicleId"
                params={{ vehicleId: vehicle.id }}
                search={{ tab: 'records' }}
                hash={`record-${record.id}`}
                className="flex min-h-11 items-baseline gap-3 px-4 py-2.5 text-sm text-foreground no-underline transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {formatDate(record.date, locale)}
                </span>
                <span className="line-clamp-2 min-w-0 flex-1 wrap-anywhere">
                  {record.description}
                </span>
                {record.cost !== null && (
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatMoney(record.cost, locale)}
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {records.length > 0 && (
        <Link
          to="/vehicles/$vehicleId"
          params={{ vehicleId: vehicle.id }}
          search={{ tab: 'records' }}
          className="mt-2 inline-flex min-h-9 items-center gap-1.5 text-sm font-medium text-link no-underline hover:underline"
        >
          {t('costs.allRecords', { count: records.length })}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      )}
    </section>
  )
}
