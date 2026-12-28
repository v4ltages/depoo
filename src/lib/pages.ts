import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import type { Lang } from '#/lib/i18n'

/** `privacy` for docs/pages/privacy.md. Never a path. */
export const pageNameSchema = z.string().regex(/^[a-z0-9-]{1,60}$/)

export interface PageLink {
  name: string
  /** Its title in each language it was written in. */
  titles: Partial<Record<Lang, string>>
}

export type PageTexts = Partial<Record<Lang, string>>

/** The value for a language, or for whichever language there is. */
export function inLang<T>(
  values: Partial<Record<Lang, T>>,
  lang: string,
): { lang: Lang; value: T } | null {
  const entries = Object.entries(values) as Array<[Lang, T]>
  const found = entries.find(([key]) => key === lang) ?? entries.at(0)
  return found ? { lang: found[0], value: found[1] } : null
}

/** The Markdown of a page in each language; empty without one. */
export const getPage = createServerFn({ method: 'GET' })
  .validator(pageNameSchema)
  .handler(async ({ data }) => {
    const { readPage } = await import('#/lib/pages.server')
    return readPage(data)
  })
