import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { assertSafeKey } from './index'
import type { FileStorage } from './index'

export function createLocalStorage(): FileStorage {
  const dir = resolve(process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads'))
  const ready = mkdir(dir, { recursive: true })
  const pathFor = (key: string) => {
    assertSafeKey(key)
    return join(dir, key)
  }

  return {
    async put(key, body) {
      await ready
      const target = pathFor(key)
      // Write then rename so a crash never leaves a half-written file under the real key.
      const temp = `${target}.partial`
      await writeFile(temp, body)
      await rename(temp, target)
    },
    async get(key) {
      try {
        return await readFile(pathFor(key))
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw err
      }
    },
    async delete(key) {
      try {
        await unlink(pathFor(key))
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err
      }
    },
  }
}
