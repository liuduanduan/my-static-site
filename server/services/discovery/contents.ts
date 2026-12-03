/**
 * SOLVE ONE — Discovery Contents Service (Discovery 1.0)
 *
 * 内容主服务。所有方法：contentStatus 变更时写 discovery_status_logs + audit_logs。
 */

import { and, desc, eq, ilike, or, isNull } from 'drizzle-orm'
import { createDb } from '../../db'
import {
  discoveryContents as dc,
  discoveryImports as di,
  discoveryPublishLogs as dpl,
  discoverySources as ds,
  discoveryVersions as dv,
  problems as p,
  type DiscoveryContent,
  type User,
} from '../../db/schema'
import type { Env } from '../../types/env'
import { audit } from '../../utils/audit'
import { DiscoveryServiceError } from './sources'
import { logStatusChange } from './status-logs'

// ===== Slug 生成 =====

function titleToKebab(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '') // 保留字母、数字、空格、连字符
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

/** slug = kebab(title) + 随机 6 字符 hex，确保唯一。 */
function makeSlug(title: string): string {
  const base = titleToKebab(title).slice(0, 60) || 'untitled'
  const hex = crypto.randomUUID().slice(0, 6)
  return `${base}-${hex}`
}

// ===== 内部：当前最大 versionNo =====

async function nextVersionNo(env: Env, contentId: string): Promise<number> {
  const db = createDb(env)
  const rows = await db.select({ v: dv.versionNo }).from(dv)
    .where(eq(dv.contentId, contentId))
    .orderBy(desc(dv.versionNo))
    .limit(1)
  if (!rows.length) return 1
  return rows[0].v + 1
}

// ===== upsertContent =====

export interface UpsertContentInput {
  sourceImportId?: string | null
  discoverySourceId?: string | null
  contentType: DiscoveryContent['contentType']
  title: string
  body?: string | null
  sourceUrl?: string | null
  sourceAuthor?: string | null
  sourceScore?: number | null
  language?: string | null
}

export async function upsertContent(
  env: Env,
  input: UpsertContentInput,
  actor: User | null = null,
): Promise<DiscoveryContent> {
  const db = createDb(env)
  const now = new Date().toISOString()

  // 如果提供了 sourceImportId，先读 import 拿许可证快照
  let importMode: string | null = null
  let reviewStatus: string | null = null
  if (input.sourceImportId) {
    const [imp] = await db.select().from(di).where(eq(di.id, input.sourceImportId))
    if (!imp) {
      throw new DiscoveryServiceError(404, 'IMPORT_NOT_FOUND', 'Source import not found')
    }
    importMode = imp.importMode
    reviewStatus = imp.reviewStatus
  }

  // permissionStatus
  let permissionStatus: DiscoveryContent['permissionStatus'] = 'pending_review'
  if (reviewStatus === 'approved' && importMode) {
    permissionStatus = importMode as DiscoveryContent['permissionStatus']
  }

  // link_only 时 noindex=1
  const noindex = importMode === 'link_only' ? 1 : 0

  const id = crypto.randomUUID()
  const slug = makeSlug(input.title)

  const [row] = await db.insert(dc).values({
    id,
    contentType: input.contentType,
    discoverySourceId: input.discoverySourceId ?? null,
    sourceImportId: input.sourceImportId ?? null,
    sourcePostId: null,
    sourceUrl: input.sourceUrl ?? null,
    sourceAuthor: input.sourceAuthor ?? null,
    sourceAuthorUrl: null,
    title: input.title,
    body: input.body ?? null,
    editedBody: null,
    originalBody: input.body ?? null,
    language: input.language ?? 'en',
    translatedTitle: null,
    translatedBody: null,
    translationAi: 0,
    permissionStatus,
    contentLicense: null,
    licenseVersion: null,
    licenseUrl: null,
    attributionText: null,
    commercialUseAllowed: 0,
    importAllowed: 0,
    translateAllowed: 0,
    adaptAllowed: 0,
    contentStatus: 'discovered',
    publishedAt: null,
    hiddenAt: null,
    takenDownAt: null,
    takedownReason: null,
    sourceScore: input.sourceScore ?? null,
    sourceAnswerCount: null,
    sourceViewCount: null,
    sourceScoreUpdatedAt: null,
    categorySlug: null,
    tags: '[]',
    isFeatured: 0,
    slug,
    metaDescription: null,
    noindex,
    viewCount: 0,
    bookmarkCount: 0,
    serviceRequestCount: 0,
    collectedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'CONTENT_INSERT_FAILED', 'Failed to insert discovery content')
  }

  // 写 status_logs（from=null → to='discovered'）
  await logStatusChange(env, {
    contentId: id,
    fromStatus: null,
    toStatus: 'discovered',
    actorId: actor?.id ?? null,
    action: 'content_created',
    detailJson: { contentType: input.contentType, sourceImportId: input.sourceImportId ?? null },
  })

  await audit(db, actor?.id ?? null, 'admin.discovery.content_created', 'discovery_content', id, {
    contentType: input.contentType,
    permissionStatus,
    noindex,
  })

  return row
}

// ===== getContent =====

export async function getContent(
  env: Env,
  id: string,
): Promise<DiscoveryContent & { source: (typeof ds.$inferSelect) | null }> {
  const db = createDb(env)
  const [row] = await db.select().from(dc).where(eq(dc.id, id))
  if (!row) {
    throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')
  }

  let source: (typeof ds.$inferSelect) | null = null
  if (row.discoverySourceId) {
    const [s] = await db.select().from(ds).where(eq(ds.id, row.discoverySourceId))
    source = s ?? null
  }
  return { ...row, source }
}

// ===== listContents =====

export interface ListContentsFilter {
  content_status?: DiscoveryContent['contentStatus']
  permission_status?: DiscoveryContent['permissionStatus']
  category_slug?: string
  language?: string
  source_id?: string
  q?: string
  page?: number
  limit?: number
}

export async function listContents(
  env: Env,
  filter: ListContentsFilter,
): Promise<{ items: DiscoveryContent[]; total: number; page: number; limit: number }> {
  const db = createDb(env)
  const page = Math.max(1, filter.page ?? 1)
  const limit = Math.min(100, Math.max(1, filter.limit ?? 20))
  const offset = (page - 1) * limit

  const conditions: any[] = [isNull(dc.deletedAt)]
  if (filter.content_status) conditions.push(eq(dc.contentStatus, filter.content_status))
  if (filter.permission_status) conditions.push(eq(dc.permissionStatus, filter.permission_status))
  if (filter.category_slug) conditions.push(eq(dc.categorySlug, filter.category_slug))
  if (filter.language) conditions.push(eq(dc.language, filter.language))
  if (filter.source_id) conditions.push(eq(dc.discoverySourceId, filter.source_id))
  if (filter.q) {
    const pattern = `%${filter.q}%`
    conditions.push(or(
      ilike(dc.slug, pattern),
      ilike(dc.title, pattern),
    ))
  }

  const where = and(...conditions)

  const all = await db.select().from(dc).where(where).orderBy(desc(dc.updatedAt))
  const items = all.slice(offset, offset + limit)

  return { items, total: all.length, page, limit }
}

// ===== updateContent =====

export interface UpdateContentInput {
  title?: string
  edited_body?: string
  original_body?: string
  tags?: string
  meta_description?: string
  is_featured?: boolean
}

export async function updateContent(
  env: Env,
  id: string,
  input: UpdateContentInput,
  actor: User,
): Promise<DiscoveryContent> {
  const db = createDb(env)
  const existing = await db.select().from(dc).where(eq(dc.id, id)).then(([r]) => r)
  if (!existing) throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')

  const changes: Record<string, unknown> = {}
  const now = new Date().toISOString()
  if (input.title !== undefined) changes.title = input.title
  if (input.edited_body !== undefined) changes.editedBody = input.edited_body
  if (input.original_body !== undefined) changes.originalBody = input.original_body
  if (input.tags !== undefined) changes.tags = input.tags
  if (input.meta_description !== undefined) changes.metaDescription = input.meta_description
  if (input.is_featured !== undefined) changes.isFeatured = input.is_featured ? 1 : 0

  if (Object.keys(changes).length === 0) return existing

  changes.updatedAt = now

  const prevStatus = existing.contentStatus
  changes.contentStatus = 'edited'

  const [row] = await db.update(dc).set(changes).where(eq(dc.id, id)).returning()
  if (!row) throw new DiscoveryServiceError(500, 'CONTENT_UPDATE_FAILED', 'Failed to update discovery content')

  // 记录 version
  const vNo = await nextVersionNo(env, id)
  await db.insert(dv).values({
    id: crypto.randomUUID(),
    contentId: id,
    versionNo: vNo,
    editedBody: changes.editedBody as string | undefined ?? existing.editedBody,
    editedTitle: changes.title as string | undefined ?? existing.title,
    diffSummary: null,
    changeType: 'edit',
    editedBy: actor.id,
    editedAt: now,
  })

  // status_logs
  await logStatusChange(env, {
    contentId: id,
    fromStatus: prevStatus,
    toStatus: 'edited',
    actorId: actor.id,
    action: 'content_edited',
    detailJson: { changedFields: Object.keys(changes) },
  })

  await audit(db, actor.id, 'admin.discovery.content_edited', 'discovery_content', id, {
    changedFields: Object.keys(changes),
  })

  return row
}

// ===== classifyContent =====

export async function classifyContent(
  env: Env,
  id: string,
  categorySlug: string,
  tags: string,
  actor: User,
): Promise<DiscoveryContent> {
  const db = createDb(env)
  const existing = await db.select().from(dc).where(eq(dc.id, id)).then(([r]) => r)
  if (!existing) throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')

  const now = new Date().toISOString()
  const prevStatus = existing.contentStatus

  const [row] = await db.update(dc).set({
    categorySlug,
    tags,
    contentStatus: 'classified',
    updatedAt: now,
  }).where(eq(dc.id, id)).returning()

  if (!row) throw new DiscoveryServiceError(500, 'CONTENT_CLASSIFY_FAILED', 'Failed to classify content')

  await logStatusChange(env, {
    contentId: id,
    fromStatus: prevStatus,
    toStatus: 'classified',
    actorId: actor.id,
    action: 'content_classified',
    detailJson: { categorySlug, tags },
  })

  await audit(db, actor.id, 'admin.discovery.content_classified', 'discovery_content', id, {
    categorySlug,
  })

  return row
}

// ===== publishContent =====

export async function publishContent(
  env: Env,
  id: string,
  actor: User | null = null,
): Promise<DiscoveryContent> {
  const db = createDb(env)
  const existing = await db.select().from(dc).where(eq(dc.id, id)).then(([r]) => r)
  if (!existing) throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')

  const now = new Date().toISOString()
  const prevStatus = existing.contentStatus

  const [row] = await db.update(dc).set({
    contentStatus: 'published',
    publishedAt: now,
    hiddenAt: null,
    takenDownAt: null,
    deletedAt: null,
    updatedAt: now,
  }).where(eq(dc.id, id)).returning()

  if (!row) throw new DiscoveryServiceError(500, 'CONTENT_PUBLISH_FAILED', 'Failed to publish content')

  // publish_logs
  await db.insert(dpl).values({
    id: crypto.randomUUID(),
    contentId: id,
    action: 'publish',
    actorId: actor?.id ?? null,
    note: null,
    actedAt: now,
  })

  await logStatusChange(env, {
    contentId: id,
    fromStatus: prevStatus,
    toStatus: 'published',
    actorId: actor?.id ?? null,
    action: 'content_published',
  })

  await audit(db, actor?.id ?? null, 'admin.discovery.content_published', 'discovery_content', id, {})

  return row
}

// ===== hideContent =====

export async function hideContent(
  env: Env,
  id: string,
  reason: string,
  actor: User,
): Promise<DiscoveryContent> {
  const db = createDb(env)
  const existing = await db.select().from(dc).where(eq(dc.id, id)).then(([r]) => r)
  if (!existing) throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')

  const now = new Date().toISOString()
  const prevStatus = existing.contentStatus

  const [row] = await db.update(dc).set({
    contentStatus: 'hidden',
    hiddenAt: now,
    takedownReason: reason,
    updatedAt: now,
  }).where(eq(dc.id, id)).returning()

  if (!row) throw new DiscoveryServiceError(500, 'CONTENT_HIDE_FAILED', 'Failed to hide content')

  await db.insert(dpl).values({
    id: crypto.randomUUID(),
    contentId: id,
    action: 'hide',
    actorId: actor.id,
    note: reason,
    actedAt: now,
  })

  await logStatusChange(env, {
    contentId: id,
    fromStatus: prevStatus,
    toStatus: 'hidden',
    actorId: actor.id,
    action: 'content_hidden',
    detailJson: { reason },
  })

  await audit(db, actor.id, 'admin.discovery.content_hidden', 'discovery_content', id, { reason })

  return row
}

// ===== takedownContent =====

export async function takedownContent(
  env: Env,
  id: string,
  reason: string,
  actor: User,
): Promise<DiscoveryContent> {
  const db = createDb(env)
  const existing = await db.select().from(dc).where(eq(dc.id, id)).then(([r]) => r)
  if (!existing) throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')

  const now = new Date().toISOString()
  const prevStatus = existing.contentStatus

  const [row] = await db.update(dc).set({
    contentStatus: 'takedown',
    takenDownAt: now,
    deletedAt: now,
    takedownReason: reason,
    updatedAt: now,
  }).where(eq(dc.id, id)).returning()

  if (!row) throw new DiscoveryServiceError(500, 'CONTENT_TAKEDOWN_FAILED', 'Failed to takedown content')

  await db.insert(dpl).values({
    id: crypto.randomUUID(),
    contentId: id,
    action: 'takedown',
    actorId: actor.id,
    note: reason,
    actedAt: now,
  })

  // 级联软删除关联 problems
  if (existing.problemId) {
    await db.update(p).set({ deletedAt: now }).where(and(
      eq(p.id, existing.problemId),
      isNull(p.deletedAt),
    ))
  }

  await logStatusChange(env, {
    contentId: id,
    fromStatus: prevStatus,
    toStatus: 'takedown',
    actorId: actor.id,
    action: 'content_takendown',
    detailJson: { reason },
  })

  await audit(db, actor.id, 'admin.discovery.content_takendown', 'discovery_content', id, { reason })

  return row
}

// ===== restoreContent =====

export async function restoreContent(
  env: Env,
  id: string,
  actor: User,
): Promise<DiscoveryContent> {
  const db = createDb(env)
  const existing = await db.select().from(dc).where(eq(dc.id, id)).then(([r]) => r)
  if (!existing) throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')

  const now = new Date().toISOString()
  const prevStatus = existing.contentStatus

  const [row] = await db.update(dc).set({
    contentStatus: 'published',
    publishedAt: existing.publishedAt ?? now,
    hiddenAt: null,
    takenDownAt: null,
    deletedAt: null,
    takedownReason: null,
    updatedAt: now,
  }).where(eq(dc.id, id)).returning()

  if (!row) throw new DiscoveryServiceError(500, 'CONTENT_RESTORE_FAILED', 'Failed to restore content')

  await db.insert(dpl).values({
    id: crypto.randomUUID(),
    contentId: id,
    action: 'restore',
    actorId: actor.id,
    note: null,
    actedAt: now,
  })

  await logStatusChange(env, {
    contentId: id,
    fromStatus: prevStatus,
    toStatus: 'published',
    actorId: actor.id,
    action: 'content_restored',
  })

  await audit(db, actor.id, 'admin.discovery.content_restored', 'discovery_content', id, {})

  return row
}

// ===== approveImportAsContent =====

export async function approveImportAsContent(
  env: Env,
  importId: string,
  contentType: DiscoveryContent['contentType'],
  importMode: string,
  actor: User | null = null,
): Promise<DiscoveryContent> {
  const db = createDb(env)
  const [imp] = await db.select().from(di).where(eq(di.id, importId))
  if (!imp) throw new DiscoveryServiceError(404, 'IMPORT_NOT_FOUND', 'Source import not found')
  void importMode // 保留签名，由 upsertContent 内部从 import 快照自动解析

  // 先创建 content（discovered）
  const created = await upsertContent(env, {
    sourceImportId: importId,
    discoverySourceId: imp.sourceId,
    contentType,
    title: imp.sourceTitle ?? 'Imported content',
    body: imp.sourceBody,
    sourceUrl: imp.sourceUrl,
    sourceAuthor: imp.sourceAuthor,
    sourceScore: imp.sourceScore,
    language: 'en',
  }, actor)

  // 立即发布
  return await publishContent(env, created.id, actor)
}
