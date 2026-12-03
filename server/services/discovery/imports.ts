/**
 * SOLVE ONE — Discovery Imports Service (Migration 0017)
 */

import { and, desc, eq, ilike, or } from 'drizzle-orm'
import { createDb } from '../../db'
import { discoveryImports, discoverySources, problems, type User } from '../../db/schema'
import type { Env } from '../../types/env'
import { audit } from '../../utils/audit'
import { urlNormalize, type RawImportItem } from './connector-base'
import { DiscoveryServiceError } from './sources'
import type {
  DiscoveryDismissInput, DiscoveryImportQuery, DiscoveryManualEntryInput, DiscoveryReviewInput,
} from '../../validators/discovery'

// ============ 基础 CRUD ============

export async function listImports(env: Env, query: DiscoveryImportQuery) {
  const db = createDb(env)
  const offset = (query.page - 1) * query.limit

  const conditions: ReturnType<typeof and>[] = []
  if (query.source_id) conditions.push(eq(discoveryImports.sourceId, query.source_id))
  if (query.review_status) conditions.push(eq(discoveryImports.reviewStatus, query.review_status))
  if (query.import_mode) conditions.push(eq(discoveryImports.importMode, query.import_mode))
  if (query.q) {
    conditions.push(or(
      ilike(discoveryImports.sourceTitle, `%${query.q}%`),
      ilike(discoveryImports.sourceAuthor ?? discoveryImports.sourceTitle, `%${query.q}%`),
    ) as unknown as ReturnType<typeof or>)
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined

  const all = await db.select().from(discoveryImports)
    .where(where)
    .orderBy(desc(discoveryImports.collectedAt))

  // 手动分页（D1 Drizzle limit/offset 有时行为不一致）
  const page = all.slice(offset, offset + query.limit)

  // 带 source 信息
  const sourceIds = [...new Set(page.map((i) => i.sourceId))]
  const sources = sourceIds.length
    ? await db.select().from(discoverySources).where(
        or(...sourceIds.map((id) => eq(discoverySources.id, id))),
      )
    : []
  const sourceMap = new Map(sources.map((s) => [s.id, s]))

  return {
    items: page.map((imp) => ({
      ...imp,
      source: sourceMap.get(imp.sourceId),
    })),
    total: all.length,
    page: query.page,
    limit: query.limit,
  }
}

export async function getImport(env: Env, id: string) {
  const db = createDb(env)
  const [row] = await db.select().from(discoveryImports).where(eq(discoveryImports.id, id))
  if (!row) throw new DiscoveryServiceError(404, 'IMPORT_NOT_FOUND', 'Import not found')

  const [source] = await db.select().from(discoverySources).where(eq(discoverySources.id, row.sourceId))
  return { ...row, source }
}

// ============ Upsert（用于 connector 写入） ============

export interface UpsertImportInput {
  sourceId: string
  item: RawImportItem
  /** 来源 API 当时的许可证快照。 */
  collectedAt?: string
}

export interface UpsertImportResult {
  id: string
  created: boolean
  duplicateOf: string | null
}

/**
 * 幂等 upsert。UNIQUE(source_id, source_post_id) 冲突时：
 * - 如果已存在直接返回 existing id + created=false
 * - 如果有 duplicateOf 也返回
 */
export async function upsertImport(
  env: Env,
  input: UpsertImportInput,
): Promise<UpsertImportResult> {
  const db = createDb(env)
  const now = new Date().toISOString()

  const [existing] = await db.select().from(discoveryImports)
    .where(and(
      eq(discoveryImports.sourceId, input.sourceId),
      eq(discoveryImports.sourcePostId, input.item.sourcePostId),
    ))

  if (existing) {
    return { id: existing.id, created: false, duplicateOf: existing.duplicateOf }
  }

  const id = crypto.randomUUID()
  const normalizedUrl = urlNormalize(input.item.sourceUrl)

  const [row] = await db.insert(discoveryImports).values({
    id,
    sourceId: input.sourceId,
    sourcePostId: input.item.sourcePostId,
    sourceUrl: normalizedUrl,
    sourceAuthor: input.item.sourceAuthor ?? null,
    sourceAuthorUrl: input.item.sourceAuthorUrl ?? null,
    sourceTitle: input.item.sourceTitle,
    sourceBody: input.item.sourceBody ?? null,
    originalCreatedAt: input.item.originalCreatedAt ?? null,
    sourceScore: input.item.sourceScore ?? null,
    sourceAnswerCount: input.item.sourceAnswerCount ?? null,
    sourceViewCount: input.item.sourceViewCount ?? null,
    sourceScoreUpdatedAt: input.item.sourceScoreUpdatedAt ?? input.collectedAt ?? null,
    collectedAt: input.collectedAt ?? now,
    permissionStatus: input.item.permissionStatus ?? 'pending_review',
    contentLicense: input.item.contentLicense ?? null,
    licenseVersion: input.item.licenseVersion ?? null,
    licenseUrl: input.item.licenseUrl ?? null,
    attributionText: input.item.attributionText ?? null,
    commercialUseAllowed: input.item.commercialUseAllowed ? 1 : 0,
    importMode: 'link_only', // connector 写入的都是候选，默认 link_only
    reviewStatus: 'pending',
    createdAt: now,
    updatedAt: now,
  }).returning()

  return { id: row.id, created: true, duplicateOf: row.duplicateOf }
}

// ============ 审核 ============

export async function reviewImport(
  env: Env,
  id: string,
  input: DiscoveryReviewInput,
  actor: User,
) {
  const db = createDb(env)
  const existing = await getImport(env, id)
  const now = new Date().toISOString()

  // 已下架的不能再审核
  if (existing.reviewStatus === 'dismissed') {
    throw new DiscoveryServiceError(400, 'IMPORT_DISMISSED', 'Dismissed import cannot be reviewed')
  }

  if (input.decision === 'reject') {
    const [row] = await db.update(discoveryImports).set({
      reviewStatus: 'rejected',
      dismissalReason: input.reason ?? null,
      dismissedAt: now,
      reviewedBy: actor.id,
      reviewedAt: now,
      updatedAt: now,
    }).where(eq(discoveryImports.id, id)).returning()

    await audit(db, actor.id, 'admin.discovery.import_reviewed', 'discovery_import', id, {
      decision: 'reject',
      reason: input.reason,
    })

    return row
  }

  // approve
  const importMode = input.import_mode!

  let problemId: string | null = null

  if (importMode === 'full' || importMode === 'translated') {
    if (!existing.sourceBody) {
      throw new DiscoveryServiceError(
        400, 'IMPORT_NO_BODY',
        'Full import requires source body content',
      )
    }

    problemId = crypto.randomUUID()
    await db.insert(problems).values({
      id: problemId,
      authorId: 'demo-author-solve-one', // 临时归属到演示账号（系统会在前端标 "外部导入"）
      categoryId: null,
      title: existing.sourceTitle ?? 'Imported problem',
      body: existing.sourceBody,
      originalLanguage: 'en', // Stack Exchange 默认英文，后续支持更多
      status: 'open',
      viewsCount: 0,
      sourceId: existing.sourceId,
      importId: existing.id,
      sourcePostId: existing.sourcePostId,
      originalUrl: existing.sourceUrl,
      originalAuthor: existing.sourceAuthor ?? null,
      originalCreatedAt: existing.originalCreatedAt ?? null,
      sourcePermission: importMode,
      sourceScore: existing.sourceScore ?? null,
      sourceScoreUpdatedAt: existing.sourceScoreUpdatedAt ?? null,
      sourceLicense: existing.contentLicense ?? null,
      sourceAttribution: existing.attributionText ?? null,
      isImported: 1,
      noindex: input.noindex ? 1 : 0,
      createdAt: now,
      updatedAt: now,
    })
  }

  const [row] = await db.update(discoveryImports).set({
    importMode,
    reviewStatus: 'approved',
    reviewedBy: actor.id,
    reviewedAt: now,
    problemId,
    updatedAt: now,
  }).where(eq(discoveryImports.id, id)).returning()

  await audit(db, actor.id, 'admin.discovery.import_reviewed', 'discovery_import', id, {
    decision: 'approve',
    importMode,
    noindex: input.noindex,
    problemId,
  })

  return { ...row, problemId }
}

// ============ 下架 ============

export async function dismissImport(
  env: Env,
  id: string,
  input: DiscoveryDismissInput,
  actor: User,
) {
  const db = createDb(env)
  const existing = await getImport(env, id)
  const now = new Date().toISOString()

  if (existing.reviewStatus === 'dismissed') {
    throw new DiscoveryServiceError(400, 'ALREADY_DISMISSED', 'Already dismissed')
  }

  // 软删除关联 problem
  if (existing.problemId) {
    await db.update(problems).set({ deletedAt: now }).where(eq(problems.id, existing.problemId))
  }

  const [row] = await db.update(discoveryImports).set({
    reviewStatus: 'dismissed',
    dismissalReason: input.reason,
    dismissedAt: now,
    reviewedBy: actor.id,
    reviewedAt: now,
    updatedAt: now,
  }).where(eq(discoveryImports.id, id)).returning()

  await audit(db, actor.id, 'admin.discovery.content_dismissed', 'discovery_import', id, {
    reason: input.reason,
    problemId: existing.problemId,
  })

  return row
}

// ============ 手工录入 ============

export async function manualEntry(
  env: Env,
  input: DiscoveryManualEntryInput,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  // 先找或创建来源
  let sourceId: string
  const [existingSource] = await db.select().from(discoverySources)
    .where(eq(discoverySources.sourceType, input.source_type))
  if (existingSource) {
    sourceId = existingSource.id
  } else {
    sourceId = crypto.randomUUID()
    const displayName = input.source_name ?? sourceTypeDisplayName(input.source_type)
    await db.insert(discoverySources).values({
      id: sourceId,
      sourceName: displayName,
      sourceType: input.source_type,
      websiteUrl: input.source_url,
      apiEndpoint: null,
      permissionStatus: 'restricted', // 手工录入默认 restricted（没有自动 API）
      commercialUseAllowed: input.commercial_use_allowed ? 1 : 0,
      apiTermsUrl: null,
      contentLicensePolicy: 'Manual entry — requires individual content permission verification',
      enabled: 1, // 手工录入启用
      config: '{}',
      createdAt: now,
      updatedAt: now,
    })
  }

  // 检查重复
  const normalizedUrl = urlNormalize(input.source_url)
  const [existing] = await db.select().from(discoveryImports)
    .where(and(
      eq(discoveryImports.sourceId, sourceId),
      eq(discoveryImports.sourcePostId, input.source_post_id),
    ))

  if (existing) {
    throw new DiscoveryServiceError(409, 'DUPLICATE_IMPORT', 'This content has already been imported')
  }

  const id = crypto.randomUUID()
  await db.insert(discoveryImports).values({
    id,
    sourceId,
    sourcePostId: input.source_post_id,
    sourceUrl: normalizedUrl,
    sourceAuthor: input.source_author ?? null,
    sourceAuthorUrl: input.source_author_url ?? null,
    sourceTitle: input.title,
    sourceBody: input.summary ?? null,
    originalCreatedAt: input.original_created_at ?? null,
    permissionStatus: input.permission_status,
    contentLicense: input.content_license ?? null,
    licenseUrl: input.license_url ?? null,
    commercialUseAllowed: input.commercial_use_allowed ? 1 : 0,
    importMode: input.import_mode,
    reviewStatus: 'pending',
    createdAt: now,
    updatedAt: now,
  })

  await audit(db, actor.id, 'admin.discovery.manual_entered', 'discovery_import', id, {
    sourceType: input.source_type,
    importMode: input.import_mode,
  })

  return { id, sourceId }
}

function sourceTypeDisplayName(t: string): string {
  return { zhihu: '知乎', github_issues: 'GitHub Issues', reddit: 'Reddit', other: 'Other' }[t] ?? t
}
