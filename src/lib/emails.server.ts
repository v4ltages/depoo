import type { EmailRow } from '#/lib/email-template'
import { i18n } from '#/lib/i18n'
import type { Lang } from '#/lib/i18n'
import { appUrl, sendMail } from '#/lib/mail.server'

/** Every email Depoo sends. The wording is under `email` in the locales. */

type LinkEmail = 'reset' | 'confirm' | 'changed' | 'moved'

const PAGES: Record<LinkEmail, string> = {
  reset: '/reset-password',
  confirm: '/confirm-email',
  changed: '/forgot-password',
  moved: '/login',
}

function texts(lang: Lang) {
  const t = i18n.getFixedT(lang)
  return { t, footer: t('email.footer', { host: new URL(appUrl()).host }) }
}

/** An email with one link; the token is what makes the link personal. */
export async function sendLinkEmail(
  kind: LinkEmail,
  to: string,
  lang: Lang,
  token?: string,
): Promise<void> {
  const { t, footer } = texts(lang)
  const query = token ? `?token=${encodeURIComponent(token)}` : ''
  await sendMail(to, t(`email.${kind}.subject`), {
    lang,
    title: t(`email.${kind}.title`),
    text: t(`email.${kind}.text`),
    button: {
      label: t(`email.${kind}.button`),
      url: appUrl(PAGES[kind] + query),
    },
    linkHint: t('email.linkHint'),
    note: t(`email.${kind}.note`),
    footer,
  })
}

export async function sendRemindersEmail(
  to: string,
  lang: Lang,
  rows: EmailRow[],
): Promise<void> {
  const { t, footer } = texts(lang)
  const [first] = rows
  await sendMail(
    to,
    rows.length === 1
      ? `${first.title}: ${first.detail}, ${first.due}`
      : t('email.reminders.subject', { count: rows.length }),
    {
      lang,
      title: t('email.reminders.title'),
      text: t('email.reminders.text'),
      rows,
      button: { label: t('email.reminders.button'), url: appUrl() },
      note: t('email.reminders.note'),
      noteLink: { label: t('email.reminders.change'), url: appUrl('/account') },
      footer,
    },
  )
}

/** For `npm run test-email`. */
export async function sendTestEmail(to: string, lang: Lang): Promise<void> {
  const { t, footer } = texts(lang)
  await sendMail(to, t('email.test.subject'), {
    lang,
    title: t('email.test.title'),
    text: t('email.test.text'),
    button: { label: t('email.reminders.button'), url: appUrl() },
    footer,
  })
}
