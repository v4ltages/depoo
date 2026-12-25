/** Authenticated URL for a stored document (login + ownership checked server-side). */
export function documentUrl(id: string, opts?: { download?: boolean }) {
  const base = `/api/documents/${encodeURIComponent(id)}`
  return opts?.download ? `${base}?download=1` : base
}

/** Starts a browser download of a stored document. */
export function downloadDocument(id: string) {
  const a = document.createElement('a')
  a.href = documentUrl(id, { download: true })
  a.download = ''
  a.click()
}
