import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Lang } from '#/lib/i18n'
import { markdownTitle } from '#/lib/markdown'
import { pageNameSchema } from '#/lib/pages'
import type { PageLink, PageTexts } from '#/lib/pages'

/**
 * Pages written by whoever runs this Depoo, such as a privacy notice: each
 * Markdown file in `docs/pages`, see the README there. They are read on
 * every visit, so a change shows without a restart.
 */
const folder = () => join(process.cwd(), 'docs', 'pages')

/** Whether Depoo has a page of its own there, such as /login. */
async function isTaken(name: string): Promise<boolean> {
  const { getRouter } = await import('#/router')
  return `/${name}` in getRouter().routesByPath
}

/** The files of each page: `name.md` is English, `name.et.md` Estonian. */
async function pageFiles(): Promise<Map<string, Map<Lang, string>>> {
  const files = await readdir(folder()).catch((): string[] => [])
  const pages = new Map<string, Map<Lang, string>>()
  for (const file of files.sort()) {
    const [, name = '', et] = /^([^.]+)(\.et)?\.md$/.exec(file) ?? []
    // Upper case does not pass, which leaves out README.md.
    if (!pageNameSchema.safeParse(name).success) continue
    if (await isTaken(name)) continue
    const languages = pages.get(name) ?? new Map<Lang, string>()
    pages.set(name, languages.set(et ? 'et' : 'en', file))
  }
  return pages
}

async function readTexts(files: Map<Lang, string>): Promise<PageTexts> {
  const texts = await Promise.all(
    [...files].map(async ([lang, file]) => [
      lang,
      await readFile(join(folder(), file), 'utf8'),
    ]),
  )
  return Object.fromEntries(texts) as PageTexts
}

export async function readPage(name: string): Promise<PageTexts> {
  const files = (await pageFiles()).get(name)
  return files ? readTexts(files) : {}
}

export async function pageLinks(): Promise<PageLink[]> {
  return Promise.all(
    [...(await pageFiles())].map(async ([name, files]): Promise<PageLink> => {
      const texts = Object.entries(await readTexts(files))
      const titles = Object.fromEntries(
        texts.map(([lang, text]) => [lang, markdownTitle(text) ?? name]),
      )
      return { name, titles }
    }),
  )
}
