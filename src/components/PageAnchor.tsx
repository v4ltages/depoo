import { Link } from '@tanstack/react-router'
import type { ComponentProps } from 'react'
import { useTranslation } from 'react-i18next'
import { inLang } from '#/lib/pages'
import type { PageLink } from '#/lib/pages'

/** Link to a page of the operator, by its title. */
export default function PageAnchor({
  page,
  ...props
}: { page: PageLink } & Omit<ComponentProps<'a'>, 'href' | 'children'>) {
  const { i18n } = useTranslation()
  const title = inLang(page.titles, i18n.language)
  return (
    <Link {...props} to="/$name" params={{ name: page.name }}>
      <span lang={title?.lang}>{title?.value}</span>
    </Link>
  )
}
