import { createFileRoute, notFound } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import Markdown from '#/components/Markdown'
import PageMeta from '#/components/PageMeta'
import { markdownTitle } from '#/lib/markdown'
import { getPage, inLang, pageNameSchema } from '#/lib/pages'

/** Pages of the operator. Depoo's own pages go first. */
export const Route = createFileRoute('/$name')({
  loader: async ({ params }) => {
    const name = pageNameSchema.safeParse(params.name)
    if (!name.success) throw notFound()
    const texts = await getPage({ data: name.data })
    if (Object.keys(texts).length === 0) throw notFound()
    return texts
  },
  component: MarkdownPage,
})

function MarkdownPage() {
  const texts = Route.useLoaderData()
  const { name } = Route.useParams()
  const { t, i18n } = useTranslation()
  const text = inLang(texts, i18n.language)
  const heading = text && markdownTitle(text.value)
  const title = heading ?? name

  return (
    <main className="page-wrap px-4 pt-8 pb-12">
      <PageMeta title={title} description={t('meta.page', { title })} />
      <article lang={text?.lang} className="mx-auto max-w-2xl">
        {!heading && <h1 className="mb-6 text-3xl sm:text-4xl">{title}</h1>}
        <Markdown text={text?.value ?? ''} />
      </article>
    </main>
  )
}
