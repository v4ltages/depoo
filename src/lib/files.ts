export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024

/**
 * Reduces a client-supplied filename to a safe alphanumeric extension so it can
 * never escape the upload directory or collide with the stored UUID.
 */
export function safeFileExtension(filename: string): string {
  const basename = filename.split(/[\\/]/).pop() ?? ''
  const dot = basename.lastIndexOf('.')
  const raw = dot > 0 ? basename.slice(dot + 1) : ''
  return (
    raw
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 12)
      .toLowerCase() || 'bin'
  )
}

/** Download header that also carries names such as „Kütus.xlsx“. */
export function contentDisposition(
  type: 'inline' | 'attachment',
  name: string,
) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`
}
