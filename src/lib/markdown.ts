import { lexer } from 'marked'
import type { MarkedToken } from 'marked'

/** Without extensions, marked only makes its own kinds of tokens. */
export function parseMarkdown(text: string): MarkedToken[] {
  return lexer(text) as MarkedToken[]
}

/** The first `# Heading`, or null without one. */
export function markdownTitle(text: string): string | null {
  const heading = parseMarkdown(text).find(
    (token) => token.type === 'heading' && token.depth === 1,
  )
  return heading?.type === 'heading' ? heading.text : null
}

/** An address that is safe to link to: no `javascript:` and the like. */
export function safeHref(href: string): string | null {
  try {
    const { protocol } = new URL(href, 'https://depoo.invalid')
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(protocol)
      ? href
      : null
  } catch {
    return null
  }
}
