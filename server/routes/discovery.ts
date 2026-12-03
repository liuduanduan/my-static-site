/**
 * SOLVE ONE — Discovery 公开只读路由 + Discover 入口（Migration 0017 / Discovery 1.0）
 * 挂载到 /api/discovery
 *
 * 公开访问：
 *   GET  /sources               — 脱敏来源介绍（沿用旧）
 *   GET  /imports/:id           — 单 import 元数据（沿用旧）
 *   GET  /problems              — Discover 入口列表
 *   GET  /problems/:id          — Discover 入口详情
 *   GET  /categories/:slug      — 分类下 published 内容
 *   GET  /sources/:id          — 来源详情 + 该来源 published 内容
 *   GET  /problems/:id/related  — 相关内容推荐
 *
 * 登录可写（requireRole + csrfProtect）：
 *   POST /problems/:id/bookmark          — 收藏
 *   POST /problems/:id/service-request   — 发起服务请求
 */

import { Hono } from 'hono'
import { and, count, desc, eq, ilike, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { createDb } from '../db'
import {
  discoveryImports,
  discoverySources,
  discoveryContents,
  problems,
  bookmarks,
  type DiscoveryContent,
} from '../db/schema'
import { errorResponse } from '../utils/http'
import type { ContextVariables, Env } from '../types/env'
import { csrfProtect, requireRole, optionalAuth } from '../middleware/auth'
import { DiscoveryServiceError } from '../services/discovery/sources'
import { listTranslations } from '../services/discovery/translations'
import { listLicenses } from '../services/discovery/licenses'
import { createServiceRequest } from '../services/discovery/service-requests'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()
const uuid = z.string().uuid()

// ============ 复用旧端点：sources / imports/:id ============

/** 列出 enabled 的来源（脱敏）。 */
route.get('/sources', async (c) => {
  const db = createDb(c.env)
  const rows = await db.select({
    id: discoverySources.id,
    sourceName: discoverySources.sourceName,
    sourceType: discoverySources.sourceType,
    websiteUrl: discoverySources.websiteUrl,
    permissionStatus: discoverySources.permissionStatus,
    contentLicensePolicy: discoverySources.contentLicensePolicy,
    commercialUseAllowed: discoverySources.commercialUseAllowed,
  }).from(discoverySources)
    .where(and(
      eq(discoverySources.enabled, 1),
      eq(discoverySources.permissionStatus, 'allowed'),
    ))
  return c.json({ sources: rows })
})

/** 查看单个 approved import 的元数据（用于前端展示来源许可）。 */
route.get('/imports/:id', async (c) => {
  const id = c.req.param('id')
  const db = createDb(c.env)

  const [row] = await db.select({
    id: discoveryImports.id,
    sourceId: discoveryImports.sourceId,
    sourceUrl: discoveryImports.sourceUrl,
    sourceAuthor: discoveryImports.sourceAuthor,
    sourceAuthorUrl: discoveryImports.sourceAuthorUrl,
    originalCreatedAt: discoveryImports.originalCreatedAt,
    sourceScore: discoveryImports.sourceScore,
    sourceScoreUpdatedAt: discoveryImports.sourceScoreUpdatedAt,
    contentLicense: discoveryImports.contentLicense,
    licenseVersion: discoveryImports.licenseVersion,
    licenseUrl: discoveryImports.licenseUrl,
    attributionText: discoveryImports.attributionText,
    importMode: discoveryImports.importMode,
    collectedAt: discoveryImports.collectedAt,
    problemId: discoveryImports.problemId,
    source: {
      id: discoverySources.id,
      sourceName: discoverySources.sourceName,
      sourceType: discoverySources.sourceType,
      websiteUrl: discoverySources.websiteUrl,
    },
  }).from(discoveryImports)
    .leftJoin(discoverySources, eq(discoveryImports.sourceId, discoverySources.id))
    .where(and(
      eq(discoveryImports.id, id),
      eq(discoveryImports.reviewStatus, 'approved'),
    ))

  if (!row) {
    return errorResponse(c, 404, 'IMPORT_NOT_FOUND', 'Import not found or not approved')
  }

  // 检查关联 problem 是否仍可见（未下架）
  if (row.problemId) {
    const [prob] = await db.select({ deletedAt: problems.deletedAt })
      .from(problems).where(eq(problems.id, row.problemId))
    if (prob && prob.deletedAt) {
      return errorResponse(c, 404, 'CONTENT_DISMISSED', 'Content has been dismissed')
    }
  }

  return c.json({ import: row })
})

// ============ Discover 公开入口 ============

/** 构造脱敏后的公开内容对象，避免暴露内部状态字段。 */
function sanitizeContent(c: DiscoveryContent): Record<string, unknown> {
  return {
    id: c.id,
    slug: c.slug,
    content_type: c.contentType,
    title: c.title,
    body: c.body,
    edited_body: c.editedBody,
    original_body: c.originalBody,
    language: c.language,
    translated_title: c.translatedTitle,
    translated_body: c.translatedBody,
    source_url: c.sourceUrl,
    source_author: c.sourceAuthor,
    source_score: c.sourceScore,
    source_answer_count: c.sourceAnswerCount,
    source_view_count: c.sourceViewCount,
    category_slug: c.categorySlug,
    tags: c.tags,
    is_featured: !!c.isFeatured,
    meta_description: c.metaDescription,
    noindex: !!c.noindex,
    published_at: c.publishedAt,
    view_count: c.viewCount,
    bookmark_count: c.bookmarkCount,
    service_request_count: c.serviceRequestCount,
    collected_at: c.collectedAt,
  }
}

/** 公开 Discover 列表 — 只返回 content_status='published'。 */
route.get('/problems', optionalAuth, async (c) => {
  const q = c.req.query()
  const db = createDb(c.env)
  const page = Math.max(1, Number(q.page ?? 1))
  const limit = Math.min(100, Math.max(1, Number(q.limit ?? 20)))
  const offset = (page - 1) * limit

  const conditions: any[] = [
    isNull(discoveryContents.deletedAt),
    eq(discoveryContents.contentStatus, 'published'),
  ]
  if (q.content_type) conditions.push(eq(discoveryContents.contentType,
    q.content_type as DiscoveryContent['contentType']))
  if (q.category_slug) conditions.push(eq(discoveryContents.categorySlug, q.category_slug))
  if (q.discovery_source_id) conditions.push(eq(discoveryContents.discoverySourceId, q.discovery_source_id))
  if (q.language) conditions.push(eq(discoveryContents.language, q.language))
  if (q.q) {
    const pattern = `%${q.q}%`
    conditions.push(or(
      ilike(discoveryContents.title, pattern),
      ilike(discoveryContents.slug, pattern),
    ))
  }
  const where = and(...conditions)

  // 排序 — 统一用 desc(publishedAt) 或 desc(sourceScore) 或 desc(viewCount)
  const sort = q.sort ?? 'published_at'
  let orderBy: any
  if (sort === 'source_score') {
    orderBy = [desc(discoveryContents.sourceScore), desc(discoveryContents.updatedAt)]
  } else if (sort === 'view_count') {
    orderBy = [desc(discoveryContents.viewCount), desc(discoveryContents.publishedAt)]
  } else {
    orderBy = [desc(discoveryContents.publishedAt), desc(discoveryContents.updatedAt)]
  }

  const all = await db.select({
    content: discoveryContents,
    source: discoverySources,
  }).from(discoveryContents)
    .leftJoin(discoverySources, eq(discoveryContents.discoverySourceId, discoverySources.id))
    .where(where)
    .orderBy(...orderBy)

  const items = all.slice(offset, offset + limit)
  const total = all.length

  const publicItems = items.map((row: any) => {
    const content = row.content as DiscoveryContent
    const source = row.source ?? null
    return {
      ...sanitizeContent(content),
      source: source ? {
        id: source.id,
        source_name: source.sourceName,
        source_type: source.sourceType,
        website_url: source.websiteUrl,
      } : null,
    }
  })

  return c.json({
    items: publicItems,
    pagination: { page, limit, total, total_pages: Math.ceil(total / limit) },
  })
})

/** Discover 详情 — 完整内容 + 所有翻译 + 许可快照 + 来源。 */
route.get('/problems/:id', optionalAuth, async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const db = createDb(c.env)

  // 只返回 published 内容
  const [row] = await db.select({
    content: discoveryContents,
    source: discoverySources,
  }).from(discoveryContents)
    .leftJoin(discoverySources, eq(discoveryContents.discoverySourceId, discoverySources.id))
    .where(and(
      eq(discoveryContents.id, parsed.data),
      eq(discoveryContents.contentStatus, 'published'),
      isNull(discoveryContents.deletedAt),
    ))

  if (!row || !row.content) {
    return errorResponse(c, 404, 'CONTENT_NOT_FOUND', 'Content not found or not published')
  }

  const content = row.content
  const source = row.source

  // 并行拉取翻译和许可快照
  const [translations, licenses] = await Promise.all([
    listTranslations(c.env, parsed.data),
    listLicenses(c.env, parsed.data),
  ])

  // 浏览量自增（非阻塞，不 await）
  void db.update(discoveryContents).set({ viewCount: (content.viewCount ?? 0) + 1 })
    .where(eq(discoveryContents.id, parsed.data))

  const publicContent = sanitizeContent(content)

  // admin/moderator 可以看内部字段
  const user = c.get('user')
  const isStaff = user && (user.role === 'admin' || user.role === 'moderator')

  return c.json({
    content: {
      ...publicContent,
      ...(isStaff ? {
        permission_status: content.permissionStatus,
        content_status: content.contentStatus,
        hidden_at: content.hiddenAt,
        takedown_at: content.takenDownAt,
        takedown_reason: content.takedownReason,
      } : {}),
    },
    source: source ? {
      id: source.id,
      source_name: source.sourceName,
      source_type: source.sourceType,
      website_url: source.websiteUrl,
      content_license_policy: source.contentLicensePolicy,
    } : null,
    translations: translations.map((t) => ({
      id: t.id,
      language_code: t.languageCode,
      title: t.title,
      body: t.body,
      is_ai: !!t.isAi,
    })),
    licenses: licenses.map((l) => ({
      id: l.id,
      proof_type: l.proofType,
      proof_url: l.proofUrl,
      notes: l.notes,
      verified_at: l.verifiedAt,
    })),
  })
})

/** 分类下 published 内容。 */
route.get('/categories/:slug', async (c) => {
  const slug = c.req.param('slug')
  const db = createDb(c.env)
  const q = c.req.query()
  const page = Math.max(1, Number(q.page ?? 1))
  const limit = Math.min(100, Math.max(1, Number(q.limit ?? 20)))
  const offset = (page - 1) * limit

  const all = await db.select().from(discoveryContents)
    .where(and(
      eq(discoveryContents.categorySlug, slug),
      eq(discoveryContents.contentStatus, 'published'),
      isNull(discoveryContents.deletedAt),
    ))
    .orderBy(desc(discoveryContents.publishedAt), desc(discoveryContents.viewCount))

  const items = all.slice(offset, offset + limit)
  const publicItems = items.map((row) => sanitizeContent(row))

  return c.json({
    category_slug: slug,
    items: publicItems,
    pagination: { page, limit, total: all.length, total_pages: Math.ceil(all.length / limit) },
  })
})

/** 公开来源详情 + 该来源的 published 内容。 */
route.get('/sources/:id', async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid source id')
  const db = createDb(c.env)

  const [source] = await db.select({
    id: discoverySources.id,
    sourceName: discoverySources.sourceName,
    sourceType: discoverySources.sourceType,
    websiteUrl: discoverySources.websiteUrl,
    permissionStatus: discoverySources.permissionStatus,
    contentLicensePolicy: discoverySources.contentLicensePolicy,
    commercialUseAllowed: discoverySources.commercialUseAllowed,
  }).from(discoverySources)
    .where(and(
      eq(discoverySources.id, parsed.data),
      eq(discoverySources.enabled, 1),
      eq(discoverySources.permissionStatus, 'allowed'),
    ))

  if (!source) {
    return errorResponse(c, 404, 'SOURCE_NOT_FOUND', 'Source not found or not allowed')
  }

  const publishedContents = await db.select().from(discoveryContents)
    .where(and(
      eq(discoveryContents.discoverySourceId, parsed.data),
      eq(discoveryContents.contentStatus, 'published'),
      isNull(discoveryContents.deletedAt),
    ))
    .orderBy(desc(discoveryContents.publishedAt))
    .limit(20)

  // 该来源总体统计
  const [publishedCount] = await db.select({ total: count(discoveryContents.id) })
    .from(discoveryContents)
    .where(and(
      eq(discoveryContents.discoverySourceId, parsed.data),
      eq(discoveryContents.contentStatus, 'published'),
      isNull(discoveryContents.deletedAt),
    ))

  return c.json({
    source: {
      ...source,
      commercial_use_allowed: !!source.commercialUseAllowed,
      published_count: Number(publishedCount?.total ?? 0),
    },
    items: publishedContents.map((row) => sanitizeContent(row)),
  })
})

/** 相关内容推荐 — category_slug + tags 模糊匹配。 */
route.get('/problems/:id/related', async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const db = createDb(c.env)

  const [origin] = await db.select().from(discoveryContents)
    .where(and(
      eq(discoveryContents.id, parsed.data),
      eq(discoveryContents.contentStatus, 'published'),
    ))
  if (!origin) {
    return errorResponse(c, 404, 'CONTENT_NOT_FOUND', 'Content not found or not published')
  }

  // 先查同 category 的其他内容，最多取 8 条
  const conditions: any[] = [
    isNull(discoveryContents.deletedAt),
    eq(discoveryContents.contentStatus, 'published'),
  ]
  if (origin.categorySlug) {
    conditions.push(eq(discoveryContents.categorySlug, origin.categorySlug))
  }

  const related = await db.select().from(discoveryContents)
    .where(and(...conditions))
    .orderBy(desc(discoveryContents.publishedAt), desc(discoveryContents.viewCount))
    .limit(20)

  // 内存中排除自身并取前 8
  const filtered = related.filter((r) => r.id !== parsed.data).slice(0, 8)

  return c.json({
    origin_id: parsed.data,
    items: filtered.map((row) => sanitizeContent(row)),
  })
})

// ============ 登录写操作 ============

/** 收藏 Discovery 内容（复用现有 bookmarks 表，通过 problemId 关联）。 */
route.post('/problems/:id/bookmark', requireRole('user', 'admin', 'moderator'), csrfProtect, async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const db = createDb(c.env)
  const actor = c.get('user')!

  // 确认内容存在且已发布
  const [content] = await db.select({
    id: discoveryContents.id,
    problemId: discoveryContents.problemId,
  }).from(discoveryContents)
    .where(and(
      eq(discoveryContents.id, parsed.data),
      eq(discoveryContents.contentStatus, 'published'),
      isNull(discoveryContents.deletedAt),
    ))

  if (!content) {
    return errorResponse(c, 404, 'CONTENT_NOT_FOUND', 'Content not found or not published')
  }

  // 必须有 problemId 才能复用 bookmarks 表
  if (!content.problemId) {
    return errorResponse(c, 400, 'BOOKMARK_UNSUPPORTED',
      'This content does not have an associated problem and cannot be bookmarked yet')
  }

  // toggle
  const existing = await db.select({ id: bookmarks.id }).from(bookmarks)
    .where(and(
      eq(bookmarks.userId, actor.id),
      eq(bookmarks.problemId, content.problemId),
    ))

  let bookmarked = false
  if (existing.length > 0) {
    await db.delete(bookmarks).where(eq(bookmarks.id, existing[0].id))
    bookmarked = false
  } else {
    await db.insert(bookmarks).values({
      id: crypto.randomUUID(),
      userId: actor.id,
      problemId: content.problemId,
      createdAt: new Date().toISOString(),
    }).onConflictDoNothing()
    bookmarked = true
  }

  // 更新 discovery_contents.bookmarkCount
  const [countRow] = await db.select({ total: count(bookmarks.id) }).from(bookmarks)
    .where(eq(bookmarks.problemId, content.problemId))
  await db.update(discoveryContents).set({ bookmarkCount: Number(countRow?.total ?? 0) })
    .where(eq(discoveryContents.id, parsed.data))

  return c.json({ bookmarked, content_id: parsed.data })
})

/** 发起服务请求。 */
route.post('/problems/:id/service-request', requireRole('user', 'admin', 'moderator'), csrfProtect, async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const bodySchema = z.object({
    service_type: z.enum(['diagnosis', 'implementation', 'consultation', 'other']),
    description: z.string().trim().min(10).max(5000),
    contact: z.string().trim().max(200).optional(),
  }).strict()
  let body: unknown
  try { body = await c.req.json() } catch { return errorResponse(c, 400, 'INVALID_JSON', 'Invalid JSON body') }
  const safe = bodySchema.safeParse(body)
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }

  const actor = c.get('user')!
  try {
    const sr = await createServiceRequest(c.env, {
      contentId: parsed.data,
      userId: actor.id,
      serviceType: safe.data.service_type,
      description: safe.data.description,
      contact: safe.data.contact ?? null,
    })
    return c.json({ service_request: sr }, 201)
  } catch (err: unknown) {
    if (err instanceof DiscoveryServiceError) {
      return errorResponse(c, err.status, err.code, err.message)
    }
    console.error('[discovery] service-request failed:', err)
    return errorResponse(c, 500, 'INTERNAL_ERROR', 'Failed to create service request')
  }
})

export default route
