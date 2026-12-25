import type { Cell } from './values'

export interface FileTable {
  /** Sheet name, or the file name for CSV. */
  name: string
  rows: Cell[][]
}

const MAX_IMPORT_BYTES = 10 * 1024 * 1024

/** Thrown with a translation key as its message. */
export class FileProblem extends Error {}

/** UTF-8, or what Excel saves on a Baltic Windows computer. */
function decode(bytes: ArrayBuffer): string {
  const start = new Uint8Array(bytes.slice(0, 2))
  if (start[0] === 0xff && start[1] === 0xfe)
    return new TextDecoder('utf-16le').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1257').decode(bytes)
  }
}

/** The separator that appears most in the first line, outside quotes. */
function detectSeparator(text: string): string {
  const [line = ''] = text.replace(/"[^"]*"/g, '').split(/\r?\n/, 1)
  const count = (separator: string) => line.split(separator).length
  return [';', '\t', ','].reduce((best, separator) =>
    count(separator) > count(best) ? separator : best,
  )
}

function parseCsv(source: string): string[][] {
  let text = source.replace(/^\uFEFF/, '')
  // Excel's own hint, e.g. "sep=;" on the first line.
  const hint = /^sep=(.)\r?\n/i.exec(text)
  if (hint) text = text.slice(hint[0].length)
  const separator = hint?.[1] ?? detectSeparator(text)

  const rows: string[][] = []
  let row: string[] = []
  let value = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char !== '"') value += char
      else if (text[i + 1] === '"') {
        value += '"'
        i++
      } else quoted = false
    } else if (char === '"' && value === '') quoted = true
    else if (char === separator) {
      row.push(value)
      value = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      row.push(value)
      rows.push(row)
      row = []
      value = ''
    } else value += char
  }
  if (value !== '' || row.length > 0) rows.push([...row, value])
  return rows
}

const isEmpty = (cell: Cell | undefined) =>
  cell === null || cell === undefined || cell === ''

/** Reads an .xlsx, .ods or .csv file in the browser. Nothing is uploaded. */
export async function readTables(file: File): Promise<FileTable[]> {
  if (file.size > MAX_IMPORT_BYTES)
    throw new FileProblem('transfer.errors.tooLarge')
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''
  const bytes = await file.arrayBuffer()
  const signature = new Uint8Array(bytes.slice(0, 4))
  const isZip = signature[0] === 0x50 && signature[1] === 0x4b
  const isOldExcel = signature[0] === 0xd0 && signature[1] === 0xcf

  let tables: FileTable[]
  if (isOldExcel) throw new FileProblem('transfer.errors.oldExcel')
  if (isZip) {
    const { isOds, readOds } = await import('./read-ods')
    const { default: readXlsxFile } = await import('read-excel-file/browser')
    try {
      if (isOds(new Uint8Array(bytes))) tables = readOds(new Uint8Array(bytes))
      else {
        const sheets = await readXlsxFile(file)
        tables = sheets.map(({ sheet, data }) => ({ name: sheet, rows: data }))
      }
    } catch (err) {
      if (err instanceof FileProblem) throw err
      throw new FileProblem('transfer.errors.unreadable')
    }
  } else if (['csv', 'txt', 'tsv'].includes(extension)) {
    tables = [
      {
        name: file.name.replace(/\.[^.]+$/, ''),
        rows: parseCsv(decode(bytes)),
      },
    ]
  } else throw new FileProblem('transfer.errors.wrongType')

  const filled = tables.filter((table) =>
    table.rows.some((row) => row.some((cell) => !isEmpty(cell))),
  )
  if (filled.length === 0) throw new FileProblem('transfer.errors.empty')
  return filled
}
