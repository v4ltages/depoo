import { once } from 'node:events'
import ZipStream from 'zip-stream'

interface ZipEntry {
  name: string
  body: Uint8Array
  date?: Date
  /** Files such as photos are compressed already. */
  compress?: boolean
}

/**
 * Packs files while they are being downloaded. The next one is only asked for
 * once there is room, so memory holds a few files and never all of them.
 */
export function zip(
  entries: AsyncIterable<ZipEntry> | Iterable<ZipEntry>,
): AsyncIterable<Uint8Array> {
  const stream = new ZipStream()
  const stopped = new AbortController()
  stream.once('close', () => stopped.abort())

  const pack = async () => {
    for await (const { name, body, date, compress = false } of entries) {
      if (stream.destroyed) return
      await new Promise<void>((resolve, reject) =>
        stream.entry(
          Buffer.from(body.buffer, body.byteOffset, body.byteLength),
          { name, date, store: !compress },
          (err) => (err ? reject(err) : resolve()),
        ),
      )
      if (stream.writableNeedDrain)
        await once(stream, 'drain', { signal: stopped.signal })
    }
    stream.finalize()
  }
  // A download that was cancelled is no error; anything else breaks it off, so
  // nobody mistakes half a file for a complete one.
  pack().catch((err: Error) => {
    if (!stopped.signal.aborted) stream.destroy(err)
  })
  return stream
}
