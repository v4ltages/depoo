import { createFileRoute } from '@tanstack/react-router'
import { contentDisposition } from '#/lib/files'

// Only these types are ever shown inline; everything else (including SVG and
// HTML, which can carry scripts) is forced to download as an opaque blob.
const INLINE_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'text/plain',
  'text/csv',
])

export const Route = createFileRoute('/api/documents/$documentId')({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { requireOwnedDocument } = await import('#/lib/documents')
        const { useAppSession } = await import('#/lib/session.server')
        const { getStorage } = await import('#/lib/storage')

        const session = await useAppSession()
        const userId = session.data.userId
        if (!userId) return new Response('Not authenticated', { status: 401 })

        // Unknown and foreign documents look the same: 404.
        const doc = await requireOwnedDocument(params.documentId, userId).catch(
          () => null,
        )
        if (!doc) return new Response('Not found', { status: 404 })

        const body = await (await getStorage()).get(doc.filename)
        if (!body) return new Response('Not found', { status: 404 })

        const mime = doc.mimeType.toLowerCase()
        const wantsDownload = new URL(request.url).searchParams.has('download')
        const inline = !wantsDownload && INLINE_TYPES.has(mime)

        const headers = new Headers({
          'Content-Type': inline ? mime : 'application/octet-stream',
          'Content-Length': String(body.length),
          'Content-Disposition': contentDisposition(
            inline ? 'inline' : 'attachment',
            doc.originalName,
          ),
          'X-Content-Type-Options': 'nosniff',
          // Kept nowhere: it must be gone after signing out.
          'Cache-Control': 'private, no-store',
        })
        if (mime !== 'application/pdf') {
          headers.set(
            'Content-Security-Policy',
            "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
          )
        }
        return new Response(new Uint8Array(body), { status: 200, headers })
      },
    },
  },
})
