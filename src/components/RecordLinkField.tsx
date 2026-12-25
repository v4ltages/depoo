import { Link2, X } from '@keyline-icons/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDistanceUnit } from '#/lib/auth-context'
import { formatDate, formatDistance, formatMoney, useLocale } from '#/lib/dates'
import type { VehicleRecordEntry } from '#/lib/records'
import PickerDialog from './PickerDialog'
import { Button } from './ui/button'

/** The records that resolved an issue, and a way to choose them. */
export default function RecordLinkField({
  records,
  selectedIds,
  onChange,
}: {
  records: VehicleRecordEntry[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const unit = useDistanceUnit()
  const [picking, setPicking] = useState(false)

  const metaOf = (record: VehicleRecordEntry) =>
    [
      formatDate(record.performedOn ?? String(record.createdAt), locale),
      record.odometerKm !== null
        ? formatDistance(record.odometerKm, locale, unit)
        : null,
      record.cost !== null ? formatMoney(record.cost, locale) : null,
    ]
      .filter(Boolean)
      .join(' · ')

  if (records.length === 0)
    return (
      <p className="text-sm text-muted-foreground">{t('issues.noRecords')}</p>
    )

  const selected = records.filter((record) => selectedIds.includes(record.id))
  return (
    <div className="space-y-2">
      {selected.length > 0 && (
        <ul className="divide-y divide-border rounded border border-border bg-card">
          {selected.map((record) => (
            <li
              key={record.id}
              className="flex items-center gap-2 py-1.5 pr-1.5 pl-3"
            >
              <span className="min-w-0 flex-1 text-sm">
                <span className="line-clamp-2 font-medium wrap-anywhere">
                  {record.description}
                </span>
                <span className="block text-xs text-muted-foreground tabular-nums">
                  {metaOf(record)}
                </span>
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() =>
                  onChange(selectedIds.filter((id) => id !== record.id))
                }
                aria-label={t('picker.detach', { name: record.description })}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Button
        variant="outline"
        className="max-sm:w-full"
        onClick={() => setPicking(true)}
      >
        <Link2 aria-hidden="true" />
        {t('picker.chooseRecords')}
      </Button>
      {picking && (
        <PickerDialog
          title={t('picker.chooseRecords')}
          searchLabel={t('picker.searchRecords')}
          items={records.map((record) => ({
            id: record.id,
            title: record.description,
            meta: metaOf(record),
          }))}
          selectedIds={selectedIds}
          onApply={(ids) => {
            onChange(ids)
            setPicking(false)
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  )
}
