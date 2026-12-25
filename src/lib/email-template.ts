import { EMAIL_LOGO_PNG } from '#/lib/email-logo'

/**
 * One layout for every email: logo, card, one button. Mail apps ignore
 * stylesheets, so the light colours of `src/styles.css` are repeated here.
 */
const INK = '#211d1b'
const PAPER = '#f3efe8'
const CARD = '#fbf9f5'
const MUTED = '#69625b'
const BORDER = '#e0d9ce'
const OXIDE = '#a3402a'

const BODY_FONT =
  "Inter, -apple-system, 'Segoe UI', Helvetica, Arial, sans-serif"
const HEADING_FONT = `'Albert Sans', ${BODY_FONT}`

export interface EmailRow {
  /** What it is about, e.g. the vehicle. */
  title: string
  detail: string
  /** When, e.g. "in 7 days". */
  due: string
  url: string
  urgent: boolean
}

export interface EmailContent {
  lang: string
  title: string
  text: string
  rows?: EmailRow[]
  button?: { label: string; url: string }
  /** Shows the button's address too, for mail apps that break buttons. */
  linkHint?: string
  note?: string
  noteLink?: { label: string; url: string }
  footer: string
}

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}
const escape = (value: string) =>
  value.replace(/[&<>"']/g, (char) => ENTITIES[char])

function rowHtml(row: EmailRow): string {
  const tone = row.urgent ? `color:${OXIDE};font-weight:700` : `color:${INK}`
  return `<tr>
<td style="padding:12px 12px 12px 0;border-top:1px solid ${BORDER}">
<a href="${escape(row.url)}" style="color:${INK};font-weight:600;text-decoration:none">${escape(row.title)}</a><br>
<span style="color:${MUTED};font-size:14px">${escape(row.detail)}</span></td>
<td align="right" valign="top" style="padding:12px 0;border-top:1px solid ${BORDER};font-size:14px;${tone}">${escape(row.due)}</td>
</tr>`
}

function toHtml(content: EmailContent): string {
  const { button, linkHint, note, noteLink, rows = [] } = content
  const muted = `margin:24px 0 0;font-size:14px;line-height:20px;color:${MUTED}`
  return `<!doctype html>
<html lang="${escape(content.lang)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escape(content.title)}</title>
</head>
<body style="margin:0;padding:0;background:${PAPER}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER}">
<tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;font-family:${BODY_FONT};font-size:16px;line-height:24px;color:${INK}">
<tr><td style="padding:0 0 24px"><img src="cid:logo" width="120" height="30" alt="depoo" style="display:block;border:0"></td></tr>
<tr><td style="padding:32px 28px;background:${CARD};border:1px solid ${BORDER};border-radius:6px">
<h1 style="margin:0 0 12px;font-family:${HEADING_FONT};font-size:24px;line-height:30px;font-weight:800;color:${INK}">${escape(content.title)}</h1>
<p style="margin:0">${escape(content.text)}</p>
${rows.length > 0 ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;font-size:16px;line-height:22px">${rows.map(rowHtml).join('')}</table>` : ''}
${button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:24px"><tr><td style="background:${INK};border-radius:4px"><a href="${escape(button.url)}" style="display:inline-block;padding:12px 20px;font-weight:600;color:${PAPER};text-decoration:none">${escape(button.label)}</a></td></tr></table>` : ''}
${button && linkHint ? `<p style="${muted}">${escape(linkHint)}<br><a href="${escape(button.url)}" style="color:${OXIDE};word-break:break-all">${escape(button.url)}</a></p>` : ''}
${note ? `<p style="${muted}">${escape(note)}${noteLink ? ` <a href="${escape(noteLink.url)}" style="color:${OXIDE}">${escape(noteLink.label)}</a>` : ''}</p>` : ''}
</td></tr>
<tr><td style="padding:20px 0 0;font-size:13px;line-height:18px;color:${MUTED}">${escape(content.footer)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

function toText(content: EmailContent): string {
  const { button, note, noteLink, rows = [] } = content
  return [
    content.title,
    content.text,
    rows
      .map((row) => `- ${row.title}: ${row.detail}, ${row.due}\n  ${row.url}`)
      .join('\n'),
    button && `${button.label}:\n${button.url}`,
    note && (noteLink ? `${note}\n${noteLink.label}: ${noteLink.url}` : note),
    `--\n${content.footer}`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Both versions of a message, with the logo attached for the HTML one. */
export function renderEmail(content: EmailContent) {
  return {
    html: toHtml(content),
    text: toText(content),
    attachments: [
      {
        filename: 'depoo.png',
        content: Buffer.from(EMAIL_LOGO_PNG, 'base64'),
        contentType: 'image/png',
        contentDisposition: 'inline' as const,
        cid: 'logo',
      },
    ],
  }
}
