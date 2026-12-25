import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  CircleAlert,
  Download,
  EyeOff,
  LoaderCircle,
  X,
} from '@keyline-icons/react'
import { documentUrl } from '#/lib/document-url'
import { Button, buttonVariants } from './ui/button'
import { Dialog } from './ui/dialog'

const IMAGE_EXTENSIONS = [
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'avif',
  'bmp',
  'svg',
]
const TEXT_EXTENSIONS = ['txt', 'csv']

export interface Doc {
  id: string
  originalName: string
  mimeType: string
  label: string | null
}

export function isPreviewable(doc: Doc): boolean {
  const mime = doc.mimeType.toLowerCase()
  if (mime) {
    return (
      mime === 'application/pdf' ||
      mime.startsWith('image/') ||
      mime.startsWith('text/')
    )
  }
  const ext = doc.originalName.split('.').pop()?.toLowerCase() || ''
  return (
    ext === 'pdf' ||
    IMAGE_EXTENSIONS.includes(ext) ||
    TEXT_EXTENSIONS.includes(ext)
  )
}

type Content =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'pdf' | 'image'; url: string }
  | { kind: 'text'; text: string }
  | { kind: 'unsupported' }

export default function FilePreviewModal({
  doc,
  onClose,
}: {
  doc: Doc
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [content, setContent] = useState<Content>({ kind: 'loading' })

  useEffect(() => {
    const mime = doc.mimeType.toLowerCase()
    const url = documentUrl(doc.id)
    if (mime === 'application/pdf') return setContent({ kind: 'pdf', url })
    if (mime.startsWith('image/')) return setContent({ kind: 'image', url })
    if (!mime.startsWith('text/')) return setContent({ kind: 'unsupported' })

    let cancelled = false
    setContent({ kind: 'loading' })
    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status))
        return res.text()
      })
      .then((text) => {
        if (!cancelled) setContent({ kind: 'text', text })
      })
      .catch(() => {
        if (!cancelled) setContent({ kind: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [doc.id, doc.mimeType])

  return (
    <Dialog
      label={doc.label || doc.originalName}
      onClose={onClose}
      className="flex h-full max-h-[90vh] max-w-4xl flex-col overflow-hidden"
    >
      <div className="flex items-center gap-3 border-b border-border px-4 py-2">
        <p className="min-w-0 flex-1 truncate text-sm font-medium">
          {doc.label || doc.originalName}
        </p>
        <a
          href={documentUrl(doc.id, { download: true })}
          download
          aria-label={t('common.download')}
          className={buttonVariants({ variant: 'outline' })}
        >
          <Download aria-hidden="true" />
          <span className="hidden sm:inline">{t('common.download')}</span>
        </a>
        <Button
          variant="outline"
          size="icon"
          onClick={onClose}
          aria-label={t('common.close')}
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center bg-muted">
        {content.kind === 'loading' && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
            {t('common.loading')}
          </p>
        )}
        {content.kind === 'error' && (
          <p className="flex items-center gap-2 text-sm text-destructive">
            <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            {t('documents.previewError')}
          </p>
        )}
        {content.kind === 'unsupported' && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <EyeOff aria-hidden="true" className="size-4 shrink-0" />
            {t('documents.previewNotAvailable')}
          </p>
        )}
        {content.kind === 'text' && (
          <pre className="h-full w-full overflow-auto p-4 text-xs whitespace-pre-wrap">
            {content.text}
          </pre>
        )}
        {content.kind === 'image' && (
          <img
            src={content.url}
            alt={doc.label || doc.originalName}
            onError={() => setContent({ kind: 'error' })}
            className="max-h-full max-w-full object-contain"
          />
        )}
        {content.kind === 'pdf' && (
          <iframe
            src={content.url}
            title={doc.originalName}
            className="h-full w-full border-0"
          />
        )}
      </div>
    </Dialog>
  )
}
