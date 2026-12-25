import { Images, Upload, X } from '@keyline-icons/react'
import { createServerFn } from '@tanstack/react-start'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDate, useLocale } from '#/lib/dates'
import { downloadDocument } from '#/lib/document-url'
import { MAX_UPLOAD_BYTES } from '#/lib/files'
import { documentUploadSchema } from '#/lib/schemas/document'
import { serverErrorMessage } from '#/lib/zod-issues'
import { Button } from './ui/button'
import DocThumb, { docKind, fileExtension } from './DocThumb'
import FilePreviewModal, { isPreviewable } from './FilePreviewModal'
import type { Doc } from './FilePreviewModal'
import PickerDialog from './PickerDialog'

const uploadDocument = createServerFn({ method: 'POST' })
  .validator(documentUploadSchema)
  .handler(async ({ data }) => {
    const { uploadDocument: upload } = await import('#/lib/documents')
    return upload(data)
  })

export interface LinkableDocument extends Doc {
  createdAt?: Date | string
  /** What it already belongs to. */
  issues?: Array<{ title: string }>
  records?: Array<{ description: string }>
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

/** Files of a record or issue: add new ones or choose from the vehicle's. */
export default function DocumentLinkField({
  vehicleId,
  docs,
  selectedIds,
  onChange,
  onUploaded,
  onError,
}: {
  vehicleId: string
  docs: LinkableDocument[]
  selectedIds: string[]
  onChange: (ids: string[]) => void
  onUploaded: (doc: LinkableDocument) => void
  onError: (message: string) => void
}) {
  const { t } = useTranslation()
  const locale = useLocale()
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [picking, setPicking] = useState(false)
  const [previewing, setPreviewing] = useState<Doc | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const nameOf = (doc: Doc) => doc.label || doc.originalName
  const metaOf = (doc: LinkableDocument) =>
    [
      doc.createdAt ? formatDate(String(doc.createdAt), locale) : null,
      fileExtension(doc.originalName),
    ]
      .filter(Boolean)
      .join(' · ')
  const usedIn = (doc: LinkableDocument) =>
    [
      ...(doc.records ?? []).map((record) => record.description),
      ...(doc.issues ?? []).map((issue) => issue.title),
    ].join(', ')
  const open = (doc: Doc) => {
    if (isPreviewable(doc)) setPreviewing(doc)
    else downloadDocument(doc.id)
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        if (file.size > MAX_UPLOAD_BYTES) {
          throw new Error(t('documents.tooLarge', { name: file.name }))
        }
        const base64 = await readFileAsBase64(file)
        const doc = await uploadDocument({
          data: {
            vehicleId,
            label: '',
            filename: file.name,
            mimeType: file.type,
            base64,
          },
        })
        onUploaded(doc)
      }
    } catch (err) {
      onError(serverErrorMessage(err, t) ?? t('documents.uploadError'))
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const selected = docs.filter((doc) => selectedIds.includes(doc.id))

  return (
    <div
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragOver(false)
        void handleFiles(event.dataTransfer.files)
      }}
      className={`space-y-3 rounded border border-dashed p-3 transition-colors ${
        dragOver ? 'border-foreground bg-muted' : 'border-input'
      }`}
    >
      {selected.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2">
          {selected.map((doc) => (
            <li
              key={doc.id}
              className="flex min-w-0 items-center gap-3 rounded border border-border bg-card p-1.5"
            >
              <button
                type="button"
                onClick={() => open(doc)}
                className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="size-14 shrink-0 overflow-hidden rounded-sm">
                  <DocThumb doc={doc} compact />
                </span>
                <span className="min-w-0">
                  <span className="sr-only">
                    {isPreviewable(doc)
                      ? t('common.view')
                      : t('common.download')}{' '}
                  </span>
                  <span className="block truncate text-sm font-medium">
                    {nameOf(doc)}
                  </span>
                  <span className="block text-xs text-muted-foreground tabular-nums">
                    {metaOf(doc)}
                  </span>
                </span>
              </button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() =>
                  onChange(selectedIds.filter((id) => id !== doc.id))
                }
                aria-label={t('picker.detach', { name: nameOf(doc) })}
              >
                <X aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <input
        ref={fileRef}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,.heic,.doc,.docx,.xls,.xlsx,.txt,.csv"
        className="hidden"
        aria-label={t('documents.uploadAndLink')}
        onChange={(event) => void handleFiles(event.target.files)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          className="max-sm:w-full"
          loading={uploading}
          onClick={() => fileRef.current?.click()}
        >
          <Upload aria-hidden="true" />
          {uploading ? t('documents.uploading') : t('documents.uploadAndLink')}
        </Button>
        {docs.length > 0 && (
          <Button
            variant="outline"
            className="max-sm:w-full"
            onClick={() => setPicking(true)}
          >
            <Images aria-hidden="true" />
            {t('picker.chooseFiles', { count: docs.length })}
          </Button>
        )}
        <p className="text-xs text-muted-foreground max-sm:hidden">
          {t('documents.dropToAttach')}
        </p>
      </div>

      {picking && (
        <PickerDialog
          title={t('picker.filesTitle')}
          searchLabel={t('documents.searchPlaceholder')}
          items={docs.map((doc) => {
            const used = usedIn(doc)
            return {
              id: doc.id,
              title: nameOf(doc),
              meta: metaOf(doc),
              usedIn: used ? t('picker.usedIn', { name: used }) : undefined,
              thumbnail: <DocThumb doc={doc} />,
              onPreview: isPreviewable(doc)
                ? () => setPreviewing(doc)
                : undefined,
              tags: [docKind(doc.mimeType), ...(used ? [] : ['unused'])],
            }
          })}
          filters={[
            { value: 'unused', label: t('picker.unused') },
            { value: 'image', label: t('documents.kinds.image') },
            { value: 'pdf', label: t('documents.kinds.pdf') },
          ]}
          selectedIds={selectedIds}
          onApply={(ids) => {
            onChange(ids)
            setPicking(false)
          }}
          onClose={() => setPicking(false)}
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
