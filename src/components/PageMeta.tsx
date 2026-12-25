import { useTranslation } from 'react-i18next'

/**
 * Title and description of a page. React moves them into <head>, also on the
 * server, and they follow the chosen language.
 */
export default function PageMeta({
  title,
  description,
}: {
  title: string
  description: string
}) {
  const { t } = useTranslation()
  return (
    <>
      <title>{`${title} · ${t('common.appName')}`}</title>
      <meta name="description" content={description} />
    </>
  )
}
