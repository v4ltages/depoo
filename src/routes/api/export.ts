import { createFileRoute } from '@tanstack/react-router'

/**
 * GET /api/export?format=xlsx|ods|csv&kind=…&template: the fleet as a file.
 * With &everything also the account and all uploaded files, as a zip.
 */
export const Route = createFileRoute('/api/export')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { getCurrentUserFn } = await import('#/lib/auth')
        const user = await getCurrentUserFn()
        if (!user) return new Response('Not authenticated', { status: 401 })

        const { exportEverythingSchema, exportQuerySchema } =
          await import('#/lib/schemas/transfer')
        const { resolveLang } = await import('#/lib/lang.server')
        const { contentDisposition } = await import('#/lib/files')
        const headers = (file: { name: string; type: string }) => ({
          'Content-Type': file.type,
          'Content-Disposition': contentDisposition('attachment', file.name),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store',
        })
        const params = new URL(request.url).searchParams
        const format = params.get('format') ?? undefined

        if (params.has('everything')) {
          const query = exportEverythingSchema.safeParse({ format })
          if (!query.success)
            return new Response('Bad request', { status: 400 })
          const { exportEverything } =
            await import('#/lib/transfer/export-everything')
          const { ReadableStream } = await import('node:stream/web')
          const file = await exportEverything(
            user.id,
            query.data.format,
            resolveLang(),
            user.distanceUnit,
          )
          const body = ReadableStream.from(file.body) as BodyInit
          return new Response(body, { headers: headers(file) })
        }

        const query = exportQuerySchema.safeParse({
          format,
          kind: params.get('kind') ?? undefined,
          template: params.has('template'),
        })
        if (!query.success) return new Response('Bad request', { status: 400 })

        const { exportFleet } = await import('#/lib/transfer/export-fleet')
        const file = await exportFleet(
          user.id,
          query.data,
          resolveLang(),
          user.distanceUnit,
        )
        return new Response(file.body, {
          headers: {
            ...headers(file),
            'Content-Length': String(file.body.length),
          },
        })
      },
    },
  },
})
