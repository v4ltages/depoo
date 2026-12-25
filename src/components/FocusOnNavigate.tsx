import { useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'

/**
 * A link swaps the page without a reload, which screen readers do not notice.
 * Moving focus to the new page's heading reads it out and lets Tab continue
 * from there. A field that focuses itself is left alone.
 */
export default function FocusOnNavigate() {
  const router = useRouter()
  useEffect(
    () =>
      router.subscribe('onRendered', ({ fromLocation, toLocation }) => {
        if (!fromLocation || fromLocation.pathname === toLocation.pathname)
          return
        const main = document.querySelector('main')
        if (main?.contains(document.activeElement)) return
        const heading = main?.querySelector<HTMLElement>('h1')
        if (!heading) return
        heading.tabIndex = -1
        heading.focus({ preventScroll: true })
      }),
    [router],
  )
  return null
}
