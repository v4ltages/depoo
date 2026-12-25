import { useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark' | 'auto'

function getStoredTheme(): Theme {
  if (typeof window === 'undefined') return 'auto'
  const value = localStorage.getItem('theme')
  if (value === 'light' || value === 'dark' || value === 'auto') return value
  return 'auto'
}

function systemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

// The theme the user actually sees once 'auto' is resolved
// against the system preference.
function effectiveTheme(theme: Theme): 'light' | 'dark' {
  if (theme === 'auto') return systemPrefersDark() ? 'dark' : 'light'
  return theme
}

function applyTheme(theme: Theme): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const resolved = effectiveTheme(theme)
  root.classList.remove('light', 'dark')
  root.classList.add(resolved)
  root.style.colorScheme = resolved
  if (theme === 'auto') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)
}

let systemThemeListenerAttached = false

// Keep 'auto' following live system theme changes instead of only
// picking the theme up on the next page load.
export function ensureSystemThemeListener(): void {
  if (systemThemeListenerAttached || typeof window === 'undefined') return
  systemThemeListenerAttached = true
  const media = window.matchMedia('(prefers-color-scheme: dark)')
  media.addEventListener('change', () => {
    if (getStoredTheme() === 'auto') applyTheme('auto')
  })
}

export function setTheme(theme: Theme): void {
  if (typeof window === 'undefined') return
  localStorage.setItem('theme', theme)
  ensureSystemThemeListener()
  applyTheme(theme)
  subscribers.forEach((notify) => notify())
}

const subscribers = new Set<() => void>()

/** The chosen theme, shared by every control that shows it. */
export function useTheme(): Theme {
  return useSyncExternalStore(
    (notify) => {
      subscribers.add(notify)
      return () => subscribers.delete(notify)
    },
    getStoredTheme,
    () => 'auto',
  )
}
