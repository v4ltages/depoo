import { Fragment, useMemo } from 'react'
import type { ReactNode } from 'react'
import type { MarkedToken, Token, Tokens } from 'marked'
import { parseMarkdown, safeHref } from '#/lib/markdown'

/**
 * Shows Markdown from anywhere. It is safe for text people typed: it makes
 * React elements instead of HTML, so tags in the text show up as text, and
 * only web, email and phone links work. Images become links, so a text cannot
 * make a visitor's browser contact another site.
 */
export default function Markdown({ text }: { text: string }) {
  const tokens = useMemo(() => parseMarkdown(text), [text])
  return (
    <div className="leading-relaxed wrap-anywhere">
      <Nodes tokens={tokens} />
    </div>
  )
}

function Nodes({ tokens = [] }: { tokens?: Token[] }) {
  return tokens.map((token, index) => (
    <Fragment key={index}>{renderToken(token as MarkedToken)}</Fragment>
  ))
}

const HEADINGS = [
  { Tag: 'h1', className: 'mb-6 text-3xl sm:text-4xl' },
  { Tag: 'h2', className: 'mt-10 mb-3 font-display text-lg font-bold' },
  { Tag: 'h3', className: 'mt-6 mb-2 font-bold' },
  { Tag: 'h4', className: 'mt-6 mb-2 font-semibold' },
  { Tag: 'h5', className: 'mt-6 mb-2 font-semibold' },
  { Tag: 'h6', className: 'mt-6 mb-2 font-semibold' },
] as const

function renderToken(token: MarkedToken): ReactNode {
  switch (token.type) {
    case 'heading': {
      const { Tag, className } = HEADINGS[token.depth - 1]
      return (
        <Tag className={className}>
          <Nodes tokens={token.tokens} />
        </Tag>
      )
    }
    case 'paragraph':
      return (
        <p className="my-3">
          <Nodes tokens={token.tokens} />
        </p>
      )
    case 'list': {
      const items = token.items.map((item, index) => (
        <li key={index} className="my-1.5">
          <Nodes tokens={item.tokens} />
        </li>
      ))
      return token.ordered ? (
        <ol start={token.start || undefined} className="my-3 list-decimal pl-6">
          {items}
        </ol>
      ) : (
        <ul className="my-3 list-disc pl-6">{items}</ul>
      )
    }
    case 'checkbox':
      return token.checked ? '☑ ' : '☐ '
    case 'blockquote':
      return (
        <blockquote className="my-3 border-l-2 border-border pl-4">
          <Nodes tokens={token.tokens} />
        </blockquote>
      )
    case 'table':
      return <Table token={token} />
    case 'code':
      return (
        <pre className="my-3 overflow-x-auto rounded-lg border border-border bg-card px-4 py-3 text-sm">
          <code>{token.text}</code>
        </pre>
      )
    case 'hr':
      return <hr className="my-8 border-border" />
    case 'strong':
      return (
        <strong>
          <Nodes tokens={token.tokens} />
        </strong>
      )
    case 'em':
      return (
        <em>
          <Nodes tokens={token.tokens} />
        </em>
      )
    case 'del':
      return (
        <del>
          <Nodes tokens={token.tokens} />
        </del>
      )
    case 'codespan':
      return <code className="text-sm">{token.text}</code>
    case 'br':
      return <br />
    case 'link':
      return (
        <TextLink href={token.href}>
          <Nodes tokens={token.tokens} />
        </TextLink>
      )
    case 'image':
      return <TextLink href={token.href}>{token.text || token.href}</TextLink>
    case 'html':
      return token.text.replace(/<!--[\s\S]*?-->/g, '')
    case 'text':
      return token.tokens ? <Nodes tokens={token.tokens} /> : token.text
    case 'escape':
      return token.text
    default:
      return null
  }
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  const safe = safeHref(href)
  if (safe === null) return children
  const external = /^(https?:)?\/\//i.test(safe)
  return (
    <a
      href={safe}
      {...(external && { target: '_blank', rel: 'noopener noreferrer' })}
      className="text-link underline underline-offset-4 hover:text-foreground"
    >
      {children}
    </a>
  )
}

const ALIGN = { left: 'text-left', center: 'text-center', right: 'text-right' }

/** Scrolls on its own when it is wider than a phone. */
function Table({ token }: { token: Tokens.Table }) {
  const cellClass = (cell: Tokens.TableCell) =>
    `border-b border-border py-2 pr-4 align-top ${ALIGN[cell.align ?? 'left']}`
  return (
    <div className="my-3 overflow-x-auto">
      <table className="w-full min-w-lg text-sm">
        <thead>
          <tr>
            {token.header.map((cell, index) => (
              <th key={index} className={`${cellClass(cell)} font-semibold`}>
                <Nodes tokens={cell.tokens} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {token.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, index) => (
                <td key={index} className={cellClass(cell)}>
                  <Nodes tokens={cell.tokens} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
