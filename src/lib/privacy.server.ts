/**
 * The privacy notice of whoever runs this Depoo, or null without one. Only
 * they can write it: it says who they are and why they keep the data.
 */
export function privacyUrl(): string | null {
  const url = process.env.PRIVACY_URL?.trim() ?? ''
  return /^https?:\/\//i.test(url) ? url : null
}
