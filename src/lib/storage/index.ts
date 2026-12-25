// Server-only file storage. Pick a backend with STORAGE_DRIVER:
//   local (default) - files under UPLOAD_DIR (./uploads)
//   s3              - any S3-compatible bucket (AWS, Hetzner, Scaleway, R2, MinIO)
// Keys are opaque, server-generated names (uuid.ext); originals live in the DB.
// With STORAGE_ENCRYPTION_KEY set, every file is encrypted before it is
// written (AES-256-GCM); it is required in production.

export interface FileStorage {
  put: (key: string, body: Buffer, contentType: string) => Promise<void>
  get: (key: string) => Promise<Buffer | null>
  delete: (key: string) => Promise<void>
}

const SAFE_KEY = /^[A-Za-z0-9._-]+$/

export function assertSafeKey(key: string): void {
  if (!SAFE_KEY.test(key) || key.startsWith('.')) {
    throw new Error('Invalid storage key')
  }
}

let instance: Promise<FileStorage> | null = null

export function getStorage(): Promise<FileStorage> {
  instance ??= createStorage()
  return instance
}

async function createStorage(): Promise<FileStorage> {
  const backend = await createBackend()
  const rawKey = process.env.STORAGE_ENCRYPTION_KEY
  if (!rawKey) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'STORAGE_ENCRYPTION_KEY is required in production ' +
          '(generate one with: openssl rand -base64 32)',
      )
    }
    console.warn(
      '[storage] STORAGE_ENCRYPTION_KEY is not set: uploads are stored unencrypted',
    )
    return backend
  }
  const { parseEncryptionKey, withEncryption } = await import('./encryption')
  return withEncryption(backend, parseEncryptionKey(rawKey))
}

async function createBackend(): Promise<FileStorage> {
  const driver = (process.env.STORAGE_DRIVER ?? 'local').toLowerCase()
  if (driver === 's3') {
    const { createS3Storage } = await import('./s3')
    return createS3Storage()
  }
  if (driver === 'local') {
    const { createLocalStorage } = await import('./local')
    return createLocalStorage()
  }
  throw new Error(`Unknown STORAGE_DRIVER "${driver}" (use "local" or "s3")`)
}
