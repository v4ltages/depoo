import { strFromU8, unzipSync } from 'fflate'
import { FileProblem } from './read-file'
import type { FileTable } from './read-file'
import type { Cell } from './values'

const NAMESPACE = 'urn:oasis:names:tc:opendocument:xmlns'
const TABLE = `${NAMESPACE}:table:1.0`
const OFFICE = `${NAMESPACE}:office:1.0`
const TEXT = `${NAMESPACE}:text:1.0`

/** A small file can unpack to a huge one; more would freeze the browser. */
const MAX_CONTENT_BYTES = 200 * 1024 * 1024
const MAX_CELLS = 2_000_000

const ROW_GROUPS = ['table-header-rows', 'table-rows', 'table-row-group']

/** Whether a zip is an OpenDocument spreadsheet and not an Excel file. */
export function isOds(bytes: Uint8Array): boolean {
  const { mimetype } = unzipSync(bytes, {
    filter: ({ name, originalSize }) =>
      name === 'mimetype' && originalSize < 200,
  })
  return (
    (mimetype as Uint8Array | undefined) !== undefined &&
    strFromU8(mimetype).startsWith(
      'application/vnd.oasis.opendocument.spreadsheet',
    )
  )
}

/** Equal neighbours are written once, with how often they repeat. */
function repeats(element: Element, what: 'rows' | 'columns'): number {
  const count = element.getAttributeNS(TABLE, `number-${what}-repeated`)
  return Math.max(1, Number(count) || 1)
}

/** Spaces only count once, unless they have an element of their own. */
function readText(node: Node): string {
  return [...node.childNodes]
    .map((child) => {
      if (child.nodeType === Node.TEXT_NODE)
        return (child.nodeValue ?? '').replace(/[ \t\r\n]+/g, ' ')
      if (!(child instanceof Element)) return ''
      if (child.namespaceURI !== TEXT) return ''
      switch (child.localName) {
        case 's': {
          const count = Number(child.getAttributeNS(TEXT, 'c')) || 1
          return ' '.repeat(Math.min(count, 1000))
        }
        case 'tab':
          return '\t'
        case 'line-break':
          return '\n'
        case 'note':
          return ''
        default:
          return readText(child)
      }
    })
    .join('')
}

function readCell(cell: Element): Cell {
  const value = (name: string) => cell.getAttributeNS(OFFICE, name)
  // Comments on a cell are not directly in it, so they are left out.
  const text = () =>
    value('string-value') ??
    [...cell.children]
      .filter((child) => child.namespaceURI === TEXT && child.localName === 'p')
      .map(readText)
      .join('\n')
  switch (value('value-type')) {
    case null:
      return null
    case 'float':
    case 'currency':
    case 'percentage':
      return Number(value('value'))
    case 'boolean':
      return value('boolean-value') === 'true'
    case 'date': {
      const day = /^\d{4}-\d{2}-\d{2}/.exec(value('date-value') ?? '')?.[0]
      return day ? new Date(`${day}T00:00:00Z`) : text()
    }
    default:
      return text()
  }
}

function* rowsOf(parent: Element): Generator<Element> {
  for (const child of parent.children) {
    if (child.namespaceURI !== TABLE) continue
    if (child.localName === 'table-row') yield child
    else if (ROW_GROUPS.includes(child.localName)) yield* rowsOf(child)
  }
}

/** Without the empty cells at the end: those can repeat thousands of times. */
function readRow(row: Element): Cell[] {
  const cells: Cell[] = []
  let empty = 0
  for (const element of row.children) {
    if (element.namespaceURI !== TABLE) continue
    const count = repeats(element, 'columns')
    const cell = readCell(element)
    if (cell === null || cell === '') {
      empty += count
      continue
    }
    if (cells.length + empty + count > MAX_CELLS)
      throw new FileProblem('transfer.errors.tooMany')
    for (; empty > 0; empty--) cells.push(null)
    for (let i = 0; i < count; i++) cells.push(cell)
  }
  return cells
}

/** Reads an OpenDocument spreadsheet, e.g. from LibreOffice, in the browser. */
export function readOds(bytes: Uint8Array): FileTable[] {
  const files = unzipSync(bytes, {
    filter: ({ name, originalSize }) => {
      if (name !== 'content.xml') return false
      if (originalSize > MAX_CONTENT_BYTES)
        throw new FileProblem('transfer.errors.tooMany')
      return true
    },
  })
  const content = new DOMParser().parseFromString(
    strFromU8(files['content.xml']),
    'text/xml',
  )
  const [spreadsheet] = content.getElementsByTagNameNS(OFFICE, 'spreadsheet')
  let size = 0
  return [...spreadsheet.children]
    .filter(
      (child) => child.namespaceURI === TABLE && child.localName === 'table',
    )
    .map((table) => {
      const rows: Cell[][] = []
      let empty = 0
      for (const element of rowsOf(table)) {
        const count = repeats(element, 'rows')
        const row = readRow(element)
        if (row.length === 0) {
          empty += count
          continue
        }
        size += empty + count * row.length
        if (size > MAX_CELLS) throw new FileProblem('transfer.errors.tooMany')
        // Kept, so row numbers are the same as in the file.
        for (; empty > 0; empty--) rows.push([])
        for (let i = 0; i < count; i++) rows.push([...row])
      }
      return { name: table.getAttributeNS(TABLE, 'name') ?? '', rows }
    })
}
