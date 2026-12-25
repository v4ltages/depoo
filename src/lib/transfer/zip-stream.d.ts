/** The package has no types of its own; these are the parts used here. */
declare module 'zip-stream' {
  import type { Transform } from 'node:stream'

  export default class ZipStream extends Transform {
    constructor(options?: { store?: boolean })
    entry(
      source: Buffer,
      data: { name: string; date?: Date; store?: boolean },
      callback: (err: Error | null) => void,
    ): void
    finalize(): void
  }
}
