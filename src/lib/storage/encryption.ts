import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import type { FileStorage } from './index'

// Envelope: MAGIC | 12-byte IV | 16-byte auth tag | ciphertext (AES-256-GCM).
// The storage key is used as additional authenticated data, so an encrypted
// file can't be swapped in under another document's name.
const MAGIC = Buffer.from('ILMENC1\0')
const IV_LENGTH = 12
const TAG_LENGTH = 16
const HEADER_LENGTH = MAGIC.length + IV_LENGTH + TAG_LENGTH

export function parseEncryptionKey(raw: string): Buffer {
  const key = Buffer.from(raw.trim(), 'base64')
  if (key.length !== 32) {
    throw new Error(
      'STORAGE_ENCRYPTION_KEY must be 32 random bytes, base64-encoded ' +
        '(generate one with: openssl rand -base64 32)',
    )
  }
  return key
}

function encrypt(key: Buffer, name: string, plain: Buffer): Buffer {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(name))
  const body = Buffer.concat([cipher.update(plain), cipher.final()])
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body])
}

function isEncrypted(data: Buffer): boolean {
  return (
    data.length >= HEADER_LENGTH && data.subarray(0, MAGIC.length).equals(MAGIC)
  )
}

function decrypt(key: Buffer, name: string, data: Buffer): Buffer {
  const iv = data.subarray(MAGIC.length, MAGIC.length + IV_LENGTH)
  const tag = data.subarray(MAGIC.length + IV_LENGTH, HEADER_LENGTH)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAAD(Buffer.from(name))
  decipher.setAuthTag(tag)
  // Throws if the file was tampered with or the key is wrong.
  return Buffer.concat([
    decipher.update(data.subarray(HEADER_LENGTH)),
    decipher.final(),
  ])
}

// Files written before encryption was enabled have no header and are
// returned as-is, so turning encryption on doesn't break existing uploads.
export function withEncryption(inner: FileStorage, key: Buffer): FileStorage {
  return {
    put: (name, body, contentType) =>
      inner.put(name, encrypt(key, name, body), contentType),
    async get(name) {
      const data = await inner.get(name)
      if (!data || !isEncrypted(data)) return data
      return decrypt(key, name, data)
    },
    delete: (name) => inner.delete(name),
  }
}
