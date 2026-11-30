import { and, eq, isNull } from 'drizzle-orm'
import { createDb } from '../db'
import { uploads, users, type User } from '../db/schema'
import type { Env } from '../types/env'
import { audit } from '../utils/audit'

export const uploadKinds = ['avatar', 'problem_image', 'solution_evidence'] as const
export type UploadKind = (typeof uploadKinds)[number]

const MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

const SIZE_LIMITS: Record<UploadKind, number> = {
  avatar: 2 * 1024 * 1024,
  problem_image: 5 * 1024 * 1024,
  solution_evidence: 5 * 1024 * 1024,
}

export class UploadServiceError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 413 | 415 | 503,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'UploadServiceError'
  }
}

/** 当前部署未配置 R2 时，明确关闭上传，而不是伪造成功。 */
function requireStorage(env: Env): R2Bucket {
  if (!env.STORAGE) {
    throw new UploadServiceError(503, 'UPLOADS_DISABLED', 'File uploads are disabled on this deployment')
  }
  return env.STORAGE
}

function extensionFor(fileName: string | undefined, mime: string) {
  const fromMime = MIME_EXTENSIONS[mime]
  const fromName = fileName?.split('.').pop()?.toLowerCase()
  if (fromName && fromMime) {
    const allowed = fromName === fromMime || (fromName === 'jpeg' && fromMime === 'jpg')
    if (!allowed) {
      throw new UploadServiceError(415, 'EXTENSION_MISMATCH', 'File extension does not match its content type')
    }
  }
  return fromMime
}

function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === 'RIFF' &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

export async function uploadImage(
  env: Env,
  actor: User,
  input: { kind: UploadKind; file: { type: string; size: number; name?: string; arrayBuffer(): Promise<ArrayBuffer> } },
) {
  const storage = requireStorage(env)
  if (!uploadKinds.includes(input.kind)) {
    throw new UploadServiceError(400, 'INVALID_KIND', 'Unsupported upload kind')
  }
  const extension = extensionFor(input.file.name, input.file.type)
  if (!extension) {
    throw new UploadServiceError(415, 'UNSUPPORTED_TYPE', 'Only JPEG, PNG or WebP images are supported')
  }
  if (input.file.size <= 0) {
    throw new UploadServiceError(400, 'EMPTY_FILE', 'Uploaded file is empty')
  }
  if (input.file.size > SIZE_LIMITS[input.kind]) {
    throw new UploadServiceError(
      413, 'FILE_TOO_LARGE',
      `File exceeds the ${Math.round(SIZE_LIMITS[input.kind] / 1024 / 1024)}MB limit`,
    )
  }

  const body = await input.file.arrayBuffer()
  const sniffed = sniffImageType(new Uint8Array(body.slice(0, 16)))
  if (!sniffed || sniffed !== input.file.type) {
    throw new UploadServiceError(415, 'CONTENT_MISMATCH', 'File content does not match the declared image type')
  }

  const id = crypto.randomUUID()
  const month = new Date().toISOString().slice(0, 7)
  const objectKey = `${input.kind}/${month}/${crypto.randomUUID()}.${extension}`
  await storage.put(objectKey, body, {
    httpMetadata: { contentType: input.file.type, cacheControl: 'public, max-age=31536000, immutable' },
    customMetadata: { ownerId: actor.id, kind: input.kind },
  })

  const db = createDb(env)
  try {
    await db.insert(uploads).values({
      id,
      ownerId: actor.id,
      kind: input.kind,
      objectKey,
      mimeType: input.file.type,
      sizeBytes: input.file.size,
      originalName: input.file.name?.slice(0, 200) ?? null,
      createdAt: new Date().toISOString(),
    })
  } catch (error) {
    // D1 写入失败时回滚 R2 对象，保持元数据与对象一致。
    // 跨服务无法原子提交：补偿失败时记录对象键，便于后续孤立文件清理。
    try {
      await storage.delete(objectKey)
    } catch {
      try {
        await storage.delete(objectKey)
      } catch (cleanupError) {
        console.error(JSON.stringify({
          level: 'error',
          service: 'solve-one',
          event: 'upload.orphan',
          objectKey,
          ownerId: actor.id,
          message: cleanupError instanceof Error ? cleanupError.message : String(cleanupError),
          at: new Date().toISOString(),
        }))
      }
    }
    throw error
  }

  if (input.kind === 'avatar') {
    await db.update(users).set({
      avatarUrl: `/api/uploads/${id}/file`,
      updatedAt: new Date().toISOString(),
    }).where(eq(users.id, actor.id))
  }
  await audit(db, actor.id, 'upload.created', 'upload', id, {
    kind: input.kind, mimeType: input.file.type, size: input.file.size,
  })

  return {
    upload: {
      id,
      kind: input.kind,
      url: `/api/uploads/${id}/file`,
      mimeType: input.file.type,
      sizeBytes: input.file.size,
    },
  }
}

export async function getUploadObject(env: Env, id: string) {
  const storage = requireStorage(env)
  const db = createDb(env)
  const upload = await db.select().from(uploads)
    .where(and(eq(uploads.id, id), isNull(uploads.deletedAt))).get()
  if (!upload) throw new UploadServiceError(404, 'UPLOAD_NOT_FOUND', 'Upload not found')
  const object = await storage.get(upload.objectKey)
  if (!object) throw new UploadServiceError(404, 'UPLOAD_NOT_FOUND', 'Upload not found')
  return {
    body: object.body,
    headers: {
      'Content-Type': upload.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: object.httpEtag,
      'Content-Length': String(upload.sizeBytes),
    },
  }
}

export async function deleteUpload(env: Env, actor: User, id: string) {
  const storage = requireStorage(env)
  const db = createDb(env)
  const upload = await db.select().from(uploads)
    .where(and(eq(uploads.id, id), isNull(uploads.deletedAt))).get()
  if (!upload) throw new UploadServiceError(404, 'UPLOAD_NOT_FOUND', 'Upload not found')
  if (upload.ownerId !== actor.id && actor.role !== 'admin') {
    throw new UploadServiceError(403, 'FORBIDDEN', 'Only the owner or an administrator can delete this file')
  }
  const now = new Date().toISOString()
  // 先标记 D1 删除，公开接口立即不可访问；R2 删除失败时只留下不可访问的孤立对象。
  const marked = await db.update(uploads).set({ deletedAt: now })
    .where(and(eq(uploads.id, id), isNull(uploads.deletedAt)))
    .returning({ id: uploads.id })
  if (!marked.length) throw new UploadServiceError(404, 'UPLOAD_NOT_FOUND', 'Upload not found')
  try {
    await storage.delete(upload.objectKey)
  } catch (error) {
    console.error(JSON.stringify({
      level: 'error',
      service: 'solve-one',
      event: 'upload.delete_orphan',
      objectKey: upload.objectKey,
      uploadId: id,
      message: error instanceof Error ? error.message : String(error),
      at: new Date().toISOString(),
    }))
  }
  if (upload.kind === 'avatar') {
    // 管理员删除他人头像时同样需要清理资料中的失效地址。
    await db.update(users).set({ avatarUrl: null, updatedAt: now })
      .where(eq(users.id, upload.ownerId))
  }
  await audit(db, actor.id, 'upload.deleted', 'upload', id, { kind: upload.kind })
  return { ok: true }
}
