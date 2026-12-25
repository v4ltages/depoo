import { getCookie, getRequestHeader } from '@tanstack/react-start/server'
import type { Lang } from '#/lib/i18n'
import { parseAcceptLanguage, pickLang } from '#/lib/i18n'

const COOKIE_NAME = 'lang'

export function resolveLang(): Lang {
  const accepted = parseAcceptLanguage(getRequestHeader('accept-language'))
  return pickLang(getCookie(COOKIE_NAME), ...accepted)
}
