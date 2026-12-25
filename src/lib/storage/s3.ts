import {
  DeleteObjectCommand,
  GetObjectCommand,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { assertSafeKey } from './index'
import type { FileStorage } from './index'

function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} must be set when STORAGE_DRIVER=s3`)
  return value
}

export function createS3Storage(): FileStorage {
  const bucket = required('S3_BUCKET')
  const prefix = (process.env.S3_PREFIX ?? 'documents/').replace(/^\/+/, '')
  const client = new S3Client({
    region: process.env.S3_REGION ?? 'eu-central-1',
    endpoint: process.env.S3_ENDPOINT || undefined,
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: required('S3_ACCESS_KEY_ID'),
      secretAccessKey: required('S3_SECRET_ACCESS_KEY'),
    },
  })
  const objectKey = (key: string) => {
    assertSafeKey(key)
    return prefix + key
  }

  return {
    async put(key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: objectKey(key),
          Body: body,
          ContentType: contentType,
          ContentLength: body.length,
        }),
      )
    },
    async get(key) {
      try {
        const res = await client.send(
          new GetObjectCommand({ Bucket: bucket, Key: objectKey(key) }),
        )
        if (!res.Body) return null
        return Buffer.from(await res.Body.transformToByteArray())
      } catch (err) {
        if (err instanceof NoSuchKey) return null
        throw err
      }
    },
    async delete(key) {
      // S3 deletes are idempotent: a missing key is not an error.
      await client.send(
        new DeleteObjectCommand({ Bucket: bucket, Key: objectKey(key) }),
      )
    },
  }
}
