import {
  Bin,
  Check,
  ClipboardList,
  Download,
  Eye,
  SquarePen,
  TriangleAlert,
  Upload,
  X,
} from '@keyline-icons/react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRouter } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { useLocale } from '#/lib/dates'
import { MAX_UPLOAD_BYTES } from '#/lib/files'
import {
  documentIdSchema,
  documentLabelUpdateSchema,
  documentUploadSchema,
} from '#/lib/schemas/document'
import { vehicleIdSchema } from '#/lib/schemas/vehicle'
import { serverErrorMessage } from '#/lib/zod-issues'
import type { VehicleDocumentEntry } from '#/lib/documents'
import { Alert } from './ui/alert'
import { Button } from './ui/button'
import { EmptyState } from './ui/empty-state'
import { Input, SearchInput, Select } from './ui/input'
import { Segmented } from './ui/segmented'
import ConfirmDialog from './ConfirmDialog'
import FilePreviewModal, { isPreviewable } from './FilePreviewModal'
import type { Doc } from './FilePreviewModal'
import OverflowMenu from './OverflowMenu'
import Skeleton from './Skeleton'
import DocThumb, { docKind, fileExtension } from './DocThumb'
import type { DocKind } from './DocThumb'
import { downloadDocument } from '#/lib/document-url'

const uploadDocument = createServerFn({ method: 'POST' })
  .validator(documentUploadSchema)
  .handler(async ({ data }) => {
    const { uploadDocument: upload } = await import('#/lib/documents')
    return upload(data)
  })

const updateDocumentLabel = createServerFn({ method: 'POST' })
  .validator(documentLabelUpdateSchema)
  .handler(async ({ data }) => {
    const { updateDocumentLabel: update } = await import('#/lib/documents')
    return update(data)
  })

const getVehicleDocuments = createServerFn({ method: 'GET' })
  .validator(vehicleIdSchema)
  .handler(async ({ data: vehicleId }) => {
    const { getVehicleDocumentsWithUsage: getDocs } =
      await import('#/lib/documents')
    return getDocs(vehicleId)
  })

const deleteDocument = createServerFn({ method: 'POST' })
  .validator(documentIdSchema)
  .handler(async ({ data: id }) => {
    const { deleteDocument: deleteDoc } = await import('#/lib/documents')
    return deleteDoc(id)
  })

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function DocumentCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-1.5 p-2.5">
        <Skeleton className="h-3.5 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
      </div>
    </div>
  )
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () =>
      reject(reader.error ?? new Error('Could not read the file'))
    reader.readAsDataURL(file)
  })
}

function errorMessage(
  err: unknown,
  fallback: string,
  t: (k: string) => string,
) {
  return serverErrorMessage(err, t) ?? fallback
}

export default function DocumentManager({ vehicleId }: { vehicleId: string }) {
  const { t } = useTranslation()
  const locale = useLocale()
  const router = useRouter()
  const [docs, setDocs] = useState<VehicleDocumentEntry[]>([])
  const [loaded, setLoaded] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [previewing, setPreviewing] = useState<Doc | null>(null)
  const [usageFilter, setUsageFilter] = useState<'all' | 'linked' | 'unlinked'>(
    'all',
  )
  const [query, setQuery] = useState('')
  const [kindFilter, setKindFilter] = useState<DocKind | 'all'>('all')
  const [sort, setSort] = useState<'newest' | 'oldest' | 'name'>('newest')
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(
    null,
  )
  const [savingLabel, setSavingLabel] = useState(false)
  const [pendingDeleteDoc, setPendingDeleteDoc] =
    useState<VehicleDocumentEntry | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const refresh = async () => {
    setDocs(await getVehicleDocuments({ data: vehicleId }))
    // Keeps the count on the tab right.
    await router.invalidate()
  }

  useEffect(() => {
    if (loaded) return
    getVehicleDocuments({ data: vehicleId })
      .then((result) => {
        setDocs(result)
        setLoaded(true)
      })
      .catch((err) => {
        setError(errorMessage(err, t('documents.loadError'), t))
      })
  }, [loaded, vehicleId, t])

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setError('')
    setUploading(true)

    try {
      for (const file of Array.from(files)) {
        if (file.size > MAX_UPLOAD_BYTES) {
          throw new Error(t('documents.tooLarge', { name: file.name }))
        }
        const base64 = await readFileAsBase64(file)
        await uploadDocument({
          data: {
            vehicleId,
            label: '',
            filename: file.name,
            mimeType: file.type,
            base64,
          },
        })
      }

      if (fileRef.current) fileRef.current.value = ''
      await refresh()
    } catch (err) {
      setError(errorMessage(err, t('documents.uploadError'), t))
      await refresh().catch(() => {})
    } finally {
      setUploading(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    handleFiles(e.dataTransfer.files)
  }

  const handleDelete = async (doc: VehicleDocumentEntry) => {
    setPendingDeleteDoc(null)
    setError('')
    try {
      await deleteDocument({ data: doc.id })
      await refresh()
    } catch (err) {
      setError(errorMessage(err, t('documents.deleteError'), t))
    }
  }

  const openFilePicker = () => fileRef.current?.click()

  const handleRenameSave = async () => {
    if (!editing || savingLabel) return
    setSavingLabel(true)
    setError('')
    try {
      await updateDocumentLabel({
        data: { id: editing.id, label: editing.value },
      })
      setEditing(null)
      await refresh()
    } catch (err) {
      setError(errorMessage(err, t('documents.renameError'), t))
    } finally {
      setSavingLabel(false)
    }
  }

  const filtersActive =
    query.trim() !== '' ||
    usageFilter !== 'all' ||
    kindFilter !== 'all' ||
    sort !== 'newest'

  const clearFilters = () => {
    setQuery('')
    setKindFilter('all')
    setUsageFilter('all')
    setSort('newest')
  }

  const normalizedQuery = query.trim().toLowerCase()
  const visibleDocs = [...docs]
    .filter((doc) => {
      const linked = doc.issues.length + doc.records.length > 0
      if (usageFilter === 'linked' && !linked) return false
      if (usageFilter === 'unlinked' && linked) return false
      if (kindFilter !== 'all' && docKind(doc.mimeType) !== kindFilter)
        return false
      if (!normalizedQuery) return true
      // Also match what the file is attached to, so "oil change" finds the
      // receipt linked to that service record.
      return [
        doc.label,
        doc.originalName,
        ...doc.issues.map((issue) => issue.title),
        ...doc.records.map((record) => record.description),
      ].some((text) => text?.toLowerCase().includes(normalizedQuery))
    })
    .sort((a, b) => {
      if (sort === 'name') {
        return (a.label || a.originalName).localeCompare(
          b.label || b.originalName,
          locale,
        )
      }
      const diff =
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      return sort === 'oldest' ? diff : -diff
    })

  const kindCounts = docs.reduce(
    (acc, doc) => {
      acc[docKind(doc.mimeType)] += 1
      return acc
    },
    { image: 0, pdf: 0, other: 0 } as Record<DocKind, number>,
  )

  const openDoc = (doc: VehicleDocumentEntry) => {
    if (isPreviewable(doc)) setPreviewing(doc)
    else downloadDocument(doc.id)
  }

  const dragHandlers = {
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('Files')) return
      e.preventDefault()
      setDragOver(true)
    },
    onDragLeave: (e: React.DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null))
        setDragOver(false)
    },
    onDrop: handleDrop,
  }

  return (
    <div className="relative space-y-4" {...dragHandlers}>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,.heic,.doc,.docx,.xls,.xlsx,.txt,.csv"
        className="hidden"
        aria-label={t('documents.upload')}
        onChange={(e) => handleFiles(e.target.files)}
      />

      {dragOver && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-lg border-2 border-dashed border-primary bg-background/80"
        >
          <p className="flex items-center gap-2 rounded bg-card px-4 py-2 text-sm font-semibold text-foreground shadow-md">
            <Upload className="size-4" />
            {t('documents.dropOverlay')}
          </p>
        </div>
      )}

      <Alert>{error}</Alert>

      {loaded && docs.length === 0 ? (
        <button
          type="button"
          onClick={openFilePicker}
          disabled={uploading}
          className="flex w-full cursor-pointer flex-col items-center rounded-lg border border-dashed border-input px-4 py-10 text-center transition outline-none hover:bg-card focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span aria-hidden="true" className="text-faint">
            <Upload className="size-8" />
          </span>
          <span className="mt-3 font-display text-lg font-bold text-foreground">
            {uploading ? t('documents.uploading') : t('documents.emptyTitle')}
          </span>
          <span className="mt-2 max-w-md text-sm text-muted-foreground">
            {t('documents.emptyHint')}
          </span>
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            id="document-search"
            label={t('documents.searchPlaceholder')}
            value={query}
            onValueChange={setQuery}
          />

          <Segmented
            label={t('documents.kinds.label')}
            value={kindFilter}
            onValueChange={setKindFilter}
            options={(['all', 'image', 'pdf', 'other'] as const)
              .filter((kind) => kind === 'all' || kindCounts[kind] > 0)
              .map((kind) => ({
                value: kind,
                label: t(`documents.kinds.${kind}`),
                count: kind === 'all' ? docs.length : kindCounts[kind],
              }))}
            className="w-full sm:w-auto"
          />

          <label htmlFor="document-usage" className="sr-only">
            {t('documents.filters.label')}
          </label>
          <Select
            id="document-usage"
            value={usageFilter}
            onChange={(event) =>
              setUsageFilter(event.target.value as typeof usageFilter)
            }
            className="flex-1 sm:flex-none"
          >
            <option value="all">{t('documents.filters.anyLink')}</option>
            <option value="linked">{t('documents.filters.linked')}</option>
            <option value="unlinked">{t('documents.filters.unlinked')}</option>
          </Select>
          <label htmlFor="document-sort" className="sr-only">
            {t('documents.sort.label')}
          </label>
          <Select
            id="document-sort"
            value={sort}
            onChange={(event) => setSort(event.target.value as typeof sort)}
            className="flex-1 sm:flex-none"
          >
            <option value="newest">{t('documents.sort.newest')}</option>
            <option value="oldest">{t('documents.sort.oldest')}</option>
            <option value="name">{t('documents.sort.name')}</option>
          </Select>

          <Button
            loading={uploading}
            onClick={openFilePicker}
            className="w-full sm:ml-auto sm:w-auto"
          >
            <Upload aria-hidden="true" />
            {uploading ? t('documents.uploading') : t('documents.upload')}
          </Button>
        </div>
      )}

      {filtersActive && loaded && docs.length > 0 && (
        <p className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          {t('documents.showingCount', {
            shown: visibleDocs.length,
            total: docs.length,
          })}
          <Button variant="ghost" onClick={clearFilters}>
            <X aria-hidden="true" />
            {t('documents.filters.clear')}
          </Button>
        </p>
      )}

      {!loaded && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <DocumentCardSkeleton />
          <DocumentCardSkeleton />
          <DocumentCardSkeleton />
          <DocumentCardSkeleton />
        </div>
      )}

      {loaded && visibleDocs.length === 0 && docs.length > 0 && (
        <EmptyState icon={null} title={t('documents.filters.noResults')} />
      )}

      {visibleDocs.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {visibleDocs.map((doc) => {
            const name = doc.label || doc.originalName
            return (
              <li
                key={doc.id}
                className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card transition hover:shadow-md"
              >
                <button
                  type="button"
                  onClick={() => openDoc(doc)}
                  aria-label={t('documents.viewFile', { name })}
                  className="relative aspect-[4/3] w-full overflow-hidden border-b border-border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <DocThumb doc={doc} />
                  <span className="absolute inset-0 flex items-center justify-center bg-foreground/0 opacity-0 transition group-hover:bg-foreground/25 group-hover:opacity-100 group-focus-within:opacity-100">
                    <span className="inline-flex items-center gap-1 rounded bg-card px-2 py-1 text-xs font-semibold text-foreground">
                      {isPreviewable(doc) ? (
                        <Eye aria-hidden="true" className="size-3.5" />
                      ) : (
                        <Download aria-hidden="true" className="size-3.5" />
                      )}
                      {isPreviewable(doc)
                        ? t('common.view')
                        : t('common.download')}
                    </span>
                  </span>
                </button>

                <div className="flex min-w-0 flex-1 items-start gap-1 p-2.5">
                  <div className="min-w-0 flex-1">
                    {editing?.id === doc.id ? (
                      <div className="flex items-center gap-1">
                        <Input
                          autoFocus
                          type="text"
                          value={editing.value}
                          onChange={(event) =>
                            setEditing({
                              id: doc.id,
                              value: event.target.value,
                            })
                          }
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault()
                              void handleRenameSave()
                            }
                            if (event.key === 'Escape') setEditing(null)
                          }}
                          aria-label={t('documents.rename', {
                            name: doc.originalName,
                          })}
                        />
                        <Button
                          size="icon"
                          loading={savingLabel}
                          onClick={() => void handleRenameSave()}
                          aria-label={t('common.save')}
                        >
                          <Check aria-hidden="true" />
                        </Button>
                      </div>
                    ) : (
                      <p className="truncate text-sm font-medium" title={name}>
                        {name}
                      </p>
                    )}
                    <p className="mt-0.5 truncate text-xs text-muted-foreground tabular-nums">
                      {fileExtension(doc.originalName) || '—'} ·{' '}
                      {formatSize(doc.size)} ·{' '}
                      {new Date(doc.createdAt).toLocaleDateString(locale)}
                    </p>
                    {(doc.records.length > 0 || doc.issues.length > 0) && (
                      <p className="mt-1.5 flex min-w-0 items-center gap-1 text-xs">
                        {doc.records.length > 0 ? (
                          <ClipboardList
                            aria-hidden="true"
                            className="size-3 shrink-0 text-ok"
                          />
                        ) : (
                          <TriangleAlert
                            aria-hidden="true"
                            className="size-3 shrink-0 text-warning"
                          />
                        )}
                        <span className="truncate text-muted-foreground">
                          {[
                            ...doc.records.map((r) => r.description),
                            ...doc.issues.map((i) => i.title),
                          ].join(', ')}
                        </span>
                      </p>
                    )}
                  </div>
                  <OverflowMenu
                    label={t('documents.actionsMenu', { name })}
                    items={[
                      ...(isPreviewable(doc)
                        ? [
                            {
                              key: 'view',
                              label: t('common.view'),
                              Icon: Eye,
                              onClick: () => setPreviewing(doc),
                            },
                          ]
                        : []),
                      {
                        key: 'download',
                        label: t('common.download'),
                        Icon: Download,
                        onClick: () => downloadDocument(doc.id),
                      },
                      {
                        key: 'rename',
                        label: t('documents.renameShort'),
                        Icon: SquarePen,
                        onClick: () =>
                          setEditing({
                            id: doc.id,
                            value: doc.label || doc.originalName,
                          }),
                      },
                      {
                        key: 'delete',
                        label: t('common.delete'),
                        Icon: Bin,
                        destructive: true,
                        onClick: () => setPendingDeleteDoc(doc),
                      },
                    ]}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {pendingDeleteDoc !== null && (
        <ConfirmDialog
          title={t('common.confirmTitle')}
          message={
            pendingDeleteDoc.issues.length + pendingDeleteDoc.records.length > 0
              ? t('documents.deleteConfirmLinked', {
                  name: pendingDeleteDoc.label || pendingDeleteDoc.originalName,
                  issues: pendingDeleteDoc.issues.length,
                  records: pendingDeleteDoc.records.length,
                })
              : t('documents.deleteConfirm', {
                  name: pendingDeleteDoc.label || pendingDeleteDoc.originalName,
                })
          }
          onConfirm={() => void handleDelete(pendingDeleteDoc)}
          onCancel={() => setPendingDeleteDoc(null)}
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
