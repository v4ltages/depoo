import handler, { createServerEntry } from '@tanstack/react-start/server-entry'

export default createServerEntry({ fetch: handler.fetch })

/** For server.mjs. The dev server never calls it, so it sends no reminders. */
export { startReminders } from '#/lib/reminders.server'
