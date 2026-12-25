import type { Lang } from '#/lib/i18n'
import { zip } from './zip'

/** Dates are YYYY-MM-DD. */
export type SheetCell =
  | { type: 'text' | 'date'; value: string }
  | { type: 'number'; value: number }
  | null

export interface Sheet {
  name: string
  /** Widths are in characters. */
  columns: Array<{ heading: string; width: number }>
  rows: SheetCell[][]
}

export type SpreadsheetFormat = 'xlsx' | 'ods'

export const SPREADSHEET_TYPES: Record<SpreadsheetFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
}

export function writeSpreadsheet(
  format: SpreadsheetFormat,
  sheets: Sheet[],
  lang: Lang,
): Promise<Uint8Array<ArrayBuffer>> {
  return format === 'ods' ? writeOds(sheets, lang) : writeXlsx(sheets, lang)
}

async function writeXlsx(sheets: Sheet[], lang: Lang) {
  const { default: writeXlsxFile } = await import('write-excel-file/node')
  const dateFormat = lang === 'et' ? 'dd.mm.yyyy' : 'dd/mm/yyyy'
  const buffer = await writeXlsxFile(
    sheets.map(({ name, columns, rows }) => ({
      sheet: name,
      stickyRowsCount: 1,
      columns: columns.map(({ width }) => ({ width })),
      data: [
        columns.map(({ heading }) => ({
          value: heading,
          fontWeight: 'bold' as const,
        })),
        ...rows.map((row) =>
          row.map((cell) => {
            if (cell === null) return null
            if (cell.type === 'date')
              return {
                type: Date,
                value: new Date(`${cell.value}T00:00:00Z`),
                format: dateFormat,
              }
            return cell.type === 'number'
              ? { type: Number, value: cell.value }
              : { type: String, value: cell.value }
          }),
        ),
      ],
    })),
  ).toBuffer()
  return new Uint8Array(buffer)
}

/** Text for XML, without the characters it does not allow at all. */
function xml(text: string): string {
  return text
    .replace(/[^\P{Cc}\t\n\r]|[\p{Cs}\uFFFE\uFFFF]/gu, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** OpenDocument drops repeated spaces, tabs and line ends unless marked. */
function paragraphs(text: string): string {
  return xml(text)
    .split(/\r\n?|\n/)
    .map((line) => {
      const marked = line
        .replace(/^ | {2,}/g, (spaces) => `<text:s text:c="${spaces.length}"/>`)
        .replace(/\t/g, '<text:tab/>')
      return `<text:p>${marked}</text:p>`
    })
    .join('')
}

function odsCell(cell: SheetCell): string {
  if (cell === null) return '<table:table-cell/>'
  switch (cell.type) {
    case 'number':
      return `<table:table-cell office:value-type="float" office:value="${cell.value}"><text:p>${cell.value}</text:p></table:table-cell>`
    case 'date':
      return `<table:table-cell table:style-name="date" office:value-type="date" office:date-value="${xml(cell.value)}"><text:p>${xml(cell.value)}</text:p></table:table-cell>`
    case 'text':
      return `<table:table-cell office:value-type="string">${paragraphs(cell.value)}</table:table-cell>`
  }
}

const NAMESPACE = 'urn:oasis:names:tc:opendocument:xmlns'
const XML_START = '<?xml version="1.0" encoding="UTF-8"?>\n'

function odsContent(sheets: Sheet[], lang: Lang): string {
  const separator = `<number:text>${lang === 'et' ? '.' : '/'}</number:text>`
  const widths = [
    ...new Set(sheets.flatMap(({ columns }) => columns.map((c) => c.width))),
  ]
  const tables = sheets.map(({ name, columns, rows }) => {
    const headings = columns.map(
      ({ heading }) =>
        `<table:table-cell table:style-name="heading" office:value-type="string">${paragraphs(heading)}</table:table-cell>`,
    )
    return [
      `<table:table table:name="${xml(name)}">`,
      ...columns.map(
        ({ width }) => `<table:table-column table:style-name="w${width}"/>`,
      ),
      `<table:table-header-rows><table:table-row>${headings.join('')}</table:table-row></table:table-header-rows>`,
      ...rows.map(
        (row) =>
          `<table:table-row>${row.map(odsCell).join('')}</table:table-row>`,
      ),
      '</table:table>',
    ].join('')
  })
  return [
    XML_START,
    '<office:document-content office:version="1.3"',
    ...['office', 'style', 'text', 'table'].map(
      (name) => ` xmlns:${name}="${NAMESPACE}:${name}:1.0"`,
    ),
    ` xmlns:number="${NAMESPACE}:datastyle:1.0"`,
    ` xmlns:fo="${NAMESPACE}:xsl-fo-compatible:1.0">`,
    '<office:automatic-styles>',
    ...widths.map(
      (width) =>
        `<style:style style:name="w${width}" style:family="table-column"><style:table-column-properties style:column-width="${(width * 0.2).toFixed(2)}cm"/></style:style>`,
    ),
    '<number:date-style style:name="day">',
    '<number:day number:style="long"/>',
    separator,
    '<number:month number:style="long"/>',
    separator,
    '<number:year number:style="long"/>',
    '</number:date-style>',
    '<style:style style:name="date" style:family="table-cell" style:data-style-name="day"/>',
    '<style:style style:name="heading" style:family="table-cell"><style:text-properties fo:font-weight="bold"/></style:style>',
    '</office:automatic-styles>',
    `<office:body><office:spreadsheet>${tables.join('')}</office:spreadsheet></office:body>`,
    '</office:document-content>',
  ].join('')
}

/** OpenDocument, for LibreOffice and others: a zip with XML inside. */
async function writeOds(sheets: Sheet[], lang: Lang) {
  const type = SPREADSHEET_TYPES.ods
  const manifest = [
    XML_START,
    `<manifest:manifest xmlns:manifest="${NAMESPACE}:manifest:1.0" manifest:version="1.3">`,
    `<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="${type}"/>`,
    '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>',
    '</manifest:manifest>',
  ].join('')
  const encode = (text: string) => new TextEncoder().encode(text)
  const chunks: Uint8Array[] = []
  // The type has to come first and uncompressed: programs look for it there.
  for await (const chunk of zip([
    { name: 'mimetype', body: encode(type) },
    {
      name: 'content.xml',
      body: encode(odsContent(sheets, lang)),
      compress: true,
    },
    { name: 'META-INF/manifest.xml', body: encode(manifest), compress: true },
  ]))
    chunks.push(chunk)
  return new Uint8Array(Buffer.concat(chunks))
}
