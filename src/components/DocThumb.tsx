import {
  File as FileGlyph,
  FileSpreadsheet,
  FileText,
  Paperclip,
} from '@keyline-icons/react'
import { useState } from 'react'
import { documentUrl } from '#/lib/document-url'

export type DocKind = 'image' | 'pdf' | 'other'

export function docKind(mimeType: string): DocKind {
  const mime = mimeType.toLowerCase()
  if (mime.startsWith('image/') && mime !== 'image/svg+xml') return 'image'
  if (mime === 'application/pdf') return 'pdf'
  return 'other'
}

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot > 0
    ? name
        .slice(dot + 1)
        .toUpperCase()
        .slice(0, 4)
    : ''
}

function GlyphFor({
  mimeType,
  className,
}: {
  mimeType: string
  className: string
}) {
  const mime = mimeType.toLowerCase()
  if (mime === 'application/pdf')
    return <FileText aria-hidden="true" className={className} />
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime.includes('csv')
  )
    return <FileSpreadsheet aria-hidden="true" className={className} />
  if (mime.includes('word') || mime.includes('document'))
    return <FileGlyph aria-hidden="true" className={className} />
  return <Paperclip aria-hidden="true" className={className} />
}

/**
 * Preview tile for a stored document: the photo itself for images, otherwise
 * a typed icon with the file extension. Fills its container.
 */
export default function DocThumb({
  doc,
  compact = false,
}: {
  doc: { id: string; mimeType: string; originalName: string }
  compact?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const kind = docKind(doc.mimeType)

  if (kind === 'image' && !failed) {
    return (
      <img
        src={documentUrl(doc.id)}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="size-full object-cover"
      />
    )
  }

  const tone =
    kind === 'pdf'
      ? 'bg-destructive/8 text-destructive'
      : 'bg-muted text-muted-foreground'
  return (
    <span
      aria-hidden="true"
      className={`flex size-full flex-col items-center justify-center gap-1 ${tone}`}
    >
      <GlyphFor
        mimeType={doc.mimeType}
        className={compact ? 'size-4' : 'size-7'}
      />
      {!compact && (
        <span className="font-mono text-[10px] font-semibold tracking-wider text-foreground">
          {fileExtension(doc.originalName)}
        </span>
      )}
    </span>
  )
}
