import { Check, Eye, X } from '@keyline-icons/react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from './ui/button'
import { Dialog } from './ui/dialog'
import { Checkbox, SearchInput } from './ui/input'
import { Segmented } from './ui/segmented'

interface PickerItem {
  id: string
  title: string
  /** Date, size, cost: what tells it apart from the others. */
  meta: string
  /** What it already belongs to. */
  usedIn?: string
  /** Fills a tile; items without one are shown as rows. */
  thumbnail?: ReactNode
  onPreview?: () => void
  /** Filters it shows up under, besides "all". */
  tags?: string[]
}

/**
 * Choose existing files or records to attach. Shows enough of each to know it
 * without opening it. Nothing changes until "Attach".
 */
export default function PickerDialog({
  title,
  searchLabel,
  items,
  filters = [],
  selectedIds,
  onApply,
  onClose,
}: {
  title: string
  searchLabel: string
  items: PickerItem[]
  filters?: Array<{ value: string; label: string }>
  selectedIds: string[]
  onApply: (ids: string[]) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [chosen, setChosen] = useState(selectedIds)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')

  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const visible = items.filter((item) => {
    if (filter !== 'all' && !item.tags?.includes(filter)) return false
    const text = [item.title, item.meta, item.usedIn].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
  const tiles = items.some((item) => item.thumbnail)
  const count = (value: string) =>
    items.filter((item) => item.tags?.includes(value)).length
  const options = filters.filter((option) => count(option.value) > 0)

  const toggle = (id: string) =>
    setChosen((current) =>
      current.includes(id)
        ? current.filter((entry) => entry !== id)
        : [...current, id],
    )

  return (
    <Dialog
      label={title}
      onClose={onClose}
      className="flex h-full max-h-[min(90dvh,48rem)] max-w-3xl flex-col overflow-hidden"
    >
      {/* React passes events on to the form around it: not its changes. */}
      <div
        onChange={(event) => event.stopPropagation()}
        className="space-y-3 border-b border-border p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg">{title}</h2>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label={t('common.close')}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <SearchInput
            label={searchLabel}
            value={query}
            onValueChange={setQuery}
            className="sm:w-auto sm:flex-1"
          />
          {options.length > 0 && (
            <Segmented
              label={t('picker.filter')}
              value={filter}
              onValueChange={setFilter}
              options={[
                { value: 'all', label: t('picker.all'), count: items.length },
                ...options.map((option) => ({
                  ...option,
                  count: count(option.value),
                })),
              ]}
              className="w-full max-sm:[&_span]:hidden sm:w-auto"
            />
          )}
        </div>
      </div>

      <div
        onChange={(event) => event.stopPropagation()}
        className="min-h-0 flex-1 overflow-y-auto p-4"
      >
        <p role="status" className="sr-only">
          {t('picker.results', { count: visible.length })}
        </p>
        {visible.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {t('picker.none')}
          </p>
        ) : (
          <ul
            className={
              tiles
                ? 'grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4'
                : 'divide-y divide-border rounded-lg border border-border'
            }
          >
            {visible.map((item) => {
              const checked = chosen.includes(item.id)
              const text = (
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium wrap-anywhere">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground tabular-nums">
                    {item.meta}
                  </span>
                  {item.usedIn && (
                    <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                      {item.usedIn}
                    </span>
                  )}
                </span>
              )
              const checkbox = (
                <Checkbox
                  checked={checked}
                  onChange={() => toggle(item.id)}
                  className="mt-0.5"
                />
              )
              if (!tiles)
                return (
                  <li key={item.id}>
                    <label
                      className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors hover:bg-muted/60 ${checked ? 'bg-muted' : ''}`}
                    >
                      {checkbox}
                      {text}
                    </label>
                  </li>
                )
              return (
                <li key={item.id} className="relative">
                  <label
                    className={`flex h-full cursor-pointer flex-col overflow-hidden rounded-lg border bg-card transition-colors ${checked ? 'border-foreground ring-1 ring-foreground' : 'border-border hover:border-input'}`}
                  >
                    <span className="block aspect-[4/3] w-full overflow-hidden border-b border-border bg-muted">
                      {item.thumbnail}
                    </span>
                    <span className="flex items-start gap-2 p-2.5">
                      {checkbox}
                      {text}
                    </span>
                  </label>
                  {item.onPreview && (
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={item.onPreview}
                      aria-label={t('documents.viewFile', { name: item.title })}
                      className="absolute top-1.5 right-1.5"
                    >
                      <Eye aria-hidden="true" />
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div className="flex items-center gap-2 border-t border-border p-4">
        <p role="status" className="mr-auto text-sm text-muted-foreground">
          {t('common.selectedCount', { count: chosen.length })}
        </p>
        <Button variant="outline" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button onClick={() => onApply(chosen)}>
          <Check aria-hidden="true" />
          {t('picker.apply')}
        </Button>
      </div>
    </Dialog>
  )
}
