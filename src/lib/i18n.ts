import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from '#/locales/en.json'
import et from '#/locales/et.json'

export const SUPPORTED_LANGUAGES: readonly string[] = ['en', 'et']

export type Lang = 'en' | 'et'

const COOKIE_NAME = 'lang'
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365

i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    et: { translation: et },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
})

/** The shared instance; `getFixedT(lang)` reads any language from it. */
export { i18n }

function syncDocumentLang(lng: string) {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lng
  }
}

i18n.on('languageChanged', syncDocumentLang)

export function normalizeLang(value?: string | null): Lang | null {
  if (!value) return null
  const base = value.toLowerCase().split(/[-_]/)[0]
  return SUPPORTED_LANGUAGES.includes(base) ? (base as Lang) : null
}

export function pickLang(
  ...candidates: Array<string | null | undefined>
): Lang {
  for (const candidate of candidates) {
    const lang = normalizeLang(candidate)
    if (lang) return lang
  }
  return 'en'
}

export function parseAcceptLanguage(header?: string | null): string[] {
  if (!header) return []
  return header
    .split(',')
    .map((entry) => {
      const [tag = '', ...params] = entry.trim().split(';')
      const quality = params
        .map((param) => param.trim())
        .find((param) => param.startsWith('q='))
      const parsed = quality ? Number.parseFloat(quality.slice(2)) : 1
      return { tag: tag.trim(), quality: Number.isNaN(parsed) ? 0 : parsed }
    })
    .filter((entry) => entry.tag !== '' && entry.quality > 0)
    .sort((a, b) => b.quality - a.quality)
    .map((entry) => entry.tag)
}

export function readCookieLang(): Lang | null {
  if (typeof document === 'undefined') return null
  const entry = document.cookie
    .split(';')
    .map((pair) => pair.trim())
    .find((pair) => pair.startsWith(`${COOKIE_NAME}=`))
  return normalizeLang(entry?.slice(COOKIE_NAME.length + 1))
}

export function writeCookieLang(lang: Lang) {
  if (typeof document === 'undefined') return
  const secure = window.location.protocol === 'https:' ? '; secure' : ''
  document.cookie = `${COOKIE_NAME}=${lang}; path=/; max-age=${COOKIE_MAX_AGE}; samesite=lax${secure}`
}

/** Switches the language now and remembers it. */
export function changeLang(instance: typeof i18n, lang: Lang) {
  void instance.changeLanguage(lang)
  localStorage.setItem('lang', lang)
  writeCookieLang(lang)
}

export function createLangInstance(lang: Lang): typeof i18n {
  if (lang === i18n.language) return i18n
  const instance = i18n.cloneInstance({ lng: lang })
  instance.on('languageChanged', syncDocumentLang)
  return instance
}
