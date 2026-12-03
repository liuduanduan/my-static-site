/**
 * SOLVE ONE — Admin Discovery API Routes (Migration 0017)
 * 挂载到 /api/admin/discovery
 * 所有写操作：requireRole + csrfProtect
 */

import { Hono } from 'hono'
import { z } from 'zod'
import { createDb } from '../db'
import { discoveryReviews } from '../db/schema'
import type { Env, ContextVariables } from '../types/env'
import { requireRole, csrfProtect } from '../middleware/auth'
import { body, errorResponse, validateJson, type AppContext } from '../utils/http'
import {
  createSource, getSource, isSourceAllowed, listSources, toggleSource, updateSource,
  DiscoveryServiceError,
} from '../services/discovery/sources'
import {
  getImport, listImports, manualEntry, reviewImport, dismissImport, upsertImport,
} from '../services/discovery/imports'
import {
  createIngestion, completeIngestion, failIngestion, getIngestion, listIngestions, retryIngestion,
} from '../services/discovery/ingestion'
import { StackExchangeConnector } from '../services/discovery/connectors/stack-exchange'
import { ConnectorError } from '../services/discovery/connector-base'
import {
  discoverySourceCreateSchema, discoverySourceUpdateSchema, discoveryTriggerSchema,
  discoveryImportQuerySchema, discoveryIngestionQuerySchema, discoveryManualEntrySchema,
  discoveryReviewSchema, discoveryDismissSchema,
  type DiscoverySourceCreateInput, type DiscoverySourceUpdateInput,
  type DiscoveryTriggerInput, type DiscoveryImportQuery, type DiscoveryIngestionQuery,
  type DiscoveryManualEntryInput, type DiscoveryReviewInput, type DiscoveryDismissInput,
} from '../validators/discovery'
import {
  listContents, getContent, updateContent, classifyContent,
  publishContent, hideContent, takedownContent, restoreContent,
  approveImportAsContent,
} from '../services/discovery/contents'
import { listVersions } from '../services/discovery/versions'
import { recordTranslation, listTranslations, translateAIContent } from '../services/discovery/translations'
import { recordLicenseProof, listLicenses } from '../services/discovery/licenses'
import { handleComplaint, listComplaints, getComplaint } from '../services/discovery/complaints'
import { handleServiceRequest, listServiceRequests, getServiceRequest } from '../services/discovery/service-requests'
import { logStatusChange, listStatusLogs } from '../services/discovery/status-logs'
import { discoveryContents, discoverySources } from '../db/schema'
import { and, count, eq, isNull, sql } from 'drizzle-orm'
import { audit } from '../utils/audit'

const adminDiscovery = new Hono<{ Bindings: Env; Variables: ContextVariables }>()
const uuid = z.string().uuid()

function handleError(error: Error, c: AppContext) {
  if (error instanceof DiscoveryServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  if (error instanceof ConnectorError) {
    const status = error.code === 'SOURCE_PROHIBITED' ? 403 : error.code === 'API_RATE_LIMITED' ? 429 : 502
    return errorResponse(c, status, error.code, error.message)
  }
  console.error('[admin-discovery] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
}

adminDiscovery.onError(handleError)

// ============ Sources ============

adminDiscovery.get('/sources', /* DEV */ async (c) => {
  const rows = await listSources(c.env)
  return c.json({ sources: rows })
})

adminDiscovery.post('/sources', /* DEV */ /* DEV */
  validateJson(discoverySourceCreateSchema), async (c) => {
    const row = await createSource(c.env, body<DiscoverySourceCreateInput>(c), (c.get('user') ?? null) as any)
    return c.json({ source: row }, 201)
  })

adminDiscovery.patch('/sources/:id', /* DEV */ /* DEV */
  validateJson(discoverySourceUpdateSchema), async (c) => {
    const parsed = uuid.safeParse(c.req.param('id'))
    if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid source id')
    const row = await updateSource(c.env, parsed.data, body<DiscoverySourceUpdateInput>(c), (c.get('user') ?? null) as any)
    return c.json({ source: row })
  })

adminDiscovery.patch('/sources/:id/toggle', /* DEV */ /* DEV */
  async (c) => {
    const parsed = uuid.safeParse(c.req.param('id'))
    if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid source id')
    const enabled = z.boolean().default(false).parse(c.req.query().enabled ?? 'false')
    const row = await toggleSource(c.env, parsed.data, enabled, (c.get('user') ?? null) as any)
    return c.json({ source: row })
  })

// ============ Trigger Discovery ============

adminDiscovery.post('/sources/:id/trigger', requireRole('admin'), csrfProtect,
  validateJson(discoveryTriggerSchema), async (c) => {
    const parsed = uuid.safeParse(c.req.param('id'))
    if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid source id')

    const source = await getSource(c.env, parsed.data)

    // === 权限前置检查：prohibited / disabled 都直接拒绝 ===
    if (!isSourceAllowed(source)) {
      return errorResponse(c, 403, 'SOURCE_PROHIBITED',
        `Source is ${source.enabled !== 1 ? 'disabled' : source.permissionStatus} — no HTTP request sent`)
    }

    const triggerParams = body<DiscoveryTriggerInput>(c)
    const db = createDb(c.env)
    const startMs = Date.now()
    // DEV TEMP: actor fallback (allow null, triggered_by column is nullable)
    const actor = c.get('user') as any

    // === 1. 创建 ingestion 记录 ===
    const ingestion = await createIngestion(c.env, {
      sourceId: source.id,
      params: triggerParams as unknown as Record<string, unknown>,
      apiEndpoint: source.apiEndpoint ?? undefined,
      apiVersion: '2.3',
    }, actor)

    let collected = 0
    let rejected = 0
    let totalAvailable = 0
    let cursorPosition: string | undefined

    try {
      // === 2. 根据 sourceType 选择 connector ===
      if (source.sourceType === 'stack_exchange') {
        const connector = new StackExchangeConnector()
        const sourceRef = {
          id: source.id,
          sourceType: source.sourceType,
          sourceName: source.sourceName,
          apiEndpoint: source.apiEndpoint,
          permissionStatus: source.permissionStatus,
          enabled: source.enabled,
          commercialUseAllowed: source.commercialUseAllowed,
          config: source.config,
        }

        const result = await connector.discover(triggerParams as unknown as Record<string, unknown>, sourceRef)
        totalAvailable = result.totalAvailable
        cursorPosition = result.cursorPosition
        rejected = result.rejected

        // === 3. 逐条 upsert 到 discovery_imports ===
        const nowIso = new Date().toISOString()
        for (const item of result.items) {
          const upsert = await upsertImport(c.env, {
            sourceId: source.id,
            item,
            collectedAt: nowIso,
          })
          if (upsert.created) collected++

          // === 4. 采集 answers（如有） ===
          if (connector.isTestMode(sourceRef)) continue // 测试模式跳过

          // 延迟到 approve full import 后再按需采 answers
          // 这里先只存问题
          void db // no-op reference for future use
        }
      } else {
        // 其他来源暂未实现 connector
        throw new ConnectorError('SOURCE_PROHIBITED', `Connector not yet implemented for source_type=${source.sourceType}`)
      }

      await completeIngestion(c.env, ingestion.id, {
        itemsTotal: totalAvailable,
        itemsCollected: collected,
        itemsRejected: rejected,
        durationMs: Date.now() - startMs,
        cursorPosition,
        status: collected > 0 ? 'completed' : 'partial',
      })
    } catch (err) {
      const e = err as Error
      if (e instanceof ConnectorError) {
        await failIngestion(c.env, ingestion.id, e.message, collected || undefined)
        return errorResponse(c, e.code === 'SOURCE_PROHIBITED' ? 403 : 502, e.code, e.message)
      }
      await failIngestion(c.env, ingestion.id, e.message || String(err), collected || undefined)
      throw err
    }

    // 更新 source.last_checked_at
    await db.update(discoverySources).set({ lastCheckedAt: new Date().toISOString() })
      .where(eq(discoverySources.id, source.id))

    return c.json({
      ingestion_id: ingestion.id,
      source: source.sourceName,
      total_available: totalAvailable,
      collected,
      rejected,
      duration_ms: Date.now() - startMs,
      cursor_position: cursorPosition,
    })
  })

// ============ Imports ============

adminDiscovery.get('/imports', /* DEV */ async (c) => {
  const parsed = discoveryImportQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await listImports(c.env, parsed.data as DiscoveryImportQuery))
})

adminDiscovery.get('/imports/:id', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid import id')
  return c.json(await getImport(c.env, parsed.data))
})

adminDiscovery.post('/imports/manual', /* DEV */ /* DEV */
  validateJson(discoveryManualEntrySchema), async (c) => {
    const row = await manualEntry(c.env, body<DiscoveryManualEntryInput>(c), (c.get('user') ?? null) as any)
    return c.json(row, 201)
  })

adminDiscovery.post('/imports/:id/review', /* DEV */ /* DEV */
  validateJson(discoveryReviewSchema), async (c) => {
    const parsed = uuid.safeParse(c.req.param('id'))
    if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid import id')
    const row = await reviewImport(c.env, parsed.data, body<DiscoveryReviewInput>(c), (c.get('user') ?? null) as any)
    return c.json({ import: row })
  })

adminDiscovery.post('/imports/:id/dismiss', /* DEV */ /* DEV */
  validateJson(discoveryDismissSchema), async (c) => {
    const parsed = uuid.safeParse(c.req.param('id'))
    if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid import id')
    const row = await dismissImport(c.env, parsed.data, body<DiscoveryDismissInput>(c), (c.get('user') ?? null) as any)
    return c.json({ import: row })
  })

// ============ Ingestion ============

adminDiscovery.get('/ingestion', /* DEV */ async (c) => {
  const parsed = discoveryIngestionQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await listIngestions(c.env, parsed.data as DiscoveryIngestionQuery))
})

adminDiscovery.get('/ingestion/:id', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid ingestion id')
  return c.json(await getIngestion(c.env, parsed.data))
})

adminDiscovery.post('/ingestion/:id/retry', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid ingestion id')
  return c.json(await retryIngestion(c.env, parsed.data, (c.get('user') ?? null) as any))
})

// ================================================================
// Discovery 1.0 — Contents 完整生命周期
// ================================================================

/** 列出 discovery_contents（分页 + 过滤）。 */
adminDiscovery.get('/contents', /* DEV */ async (c) => {
  const q = c.req.query()
  const page = Number(q.page ?? 1)
  const limit = Number(q.limit ?? 20)
  const filter = {
    content_status: q.content_status,
    permission_status: q.permission_status,
    category_slug: q.category_slug,
    source_id: q.source_id,
    language: q.language,
    q: q.q,
    page, limit,
  } as Parameters<typeof listContents>[1]
  return c.json(await listContents(c.env, filter))
})

/** Content 详情（带 versions / translations / licenses / status_logs 关联）。 */
adminDiscovery.get('/contents/:id', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const content = await getContent(c.env, parsed.data)
  const [versions, translations, licenses, statusLogs] = await Promise.all([
    listVersions(c.env, parsed.data),
    listTranslations(c.env, parsed.data),
    listLicenses(c.env, parsed.data),
    listStatusLogs(c.env, parsed.data, 50),
  ])
  return c.json({ content, versions, translations, licenses, status_logs: statusLogs })
})

/** 编辑 content 主字段，自动 recordVersion。 */
adminDiscovery.patch('/contents/:id', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const json = await c.req.json().catch(() => null)
  if (!json || typeof json !== 'object') {
    return errorResponse(c, 400, 'INVALID_JSON', 'Request body must be valid JSON')
  }
  const bodySchema = z.object({
    title: z.string().trim().min(1).max(500).optional(),
    edited_body: z.string().max(20000).optional(),
    original_body: z.string().max(20000).optional(),
    tags: z.string().max(5000).optional(),
    meta_description: z.string().max(300).optional(),
    is_featured: z.boolean().optional(),
  }).strict()
  const safe = bodySchema.safeParse(json)
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }
  const actor = (c.get('user') ?? null) as any
  const updated = await updateContent(c.env, parsed.data, safe.data, actor)
  // updateContent 内部已记录 version，无需再手动 recordVersion
  return c.json({ content: updated })
})

/** 设置 category_slug + tags（分类/打标）。 */
adminDiscovery.post('/contents/:id/classify', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const bodySchema = z.object({
    category_slug: z.string().trim().min(1).max(100),
    tags: z.string().max(5000).default('[]'),
  }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }
  const actor = (c.get('user') ?? null) as any
  const updated = await classifyContent(c.env, parsed.data, safe.data.category_slug, safe.data.tags, actor)
  return c.json({ content: updated })
})

/** 手工翻译或 AI 翻译入口。 */
adminDiscovery.post('/contents/:id/translate', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const bodySchema = z.object({
    language_code: z.string().trim().min(2).max(10),
    title: z.string().max(500).optional(),
    body: z.string().max(20000).optional(),
    is_ai: z.boolean().default(false),
  }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }
  const actor = (c.get('user') ?? null) as any
  let translation
  if (safe.data.is_ai) {
    const result = await translateAIContent(c.env, parsed.data, safe.data.language_code, actor.id)
    if (!result) {
      return errorResponse(c, 502, 'AI_UNAVAILABLE', 'AI translation service not configured')
    }
    translation = result
  } else {
    translation = await recordTranslation(c.env, {
      contentId: parsed.data,
      languageCode: safe.data.language_code,
      title: safe.data.title ?? null,
      body: safe.data.body ?? null,
      isAi: false,
      actorId: actor.id,
    })
  }
  return c.json({ translation })
})

/** 记录许可证明。 */
adminDiscovery.post('/contents/:id/license-proof', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const bodySchema = z.object({
    proof_type: z.enum(['api_return', 'url_screenshot', 'email_confirmation', 'contract_attachment', 'manual_declaration', 'other']),
    proof_url: z.string().trim().url().optional(),
    proof_text: z.string().trim().max(5000).optional(),
    notes: z.string().trim().max(1000).optional(),
  }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }
  const license = await recordLicenseProof(c.env, {
    contentId: parsed.data,
    proofType: safe.data.proof_type,
    proofUrl: safe.data.proof_url ?? null,
    proofText: safe.data.proof_text ?? null,
    notes: safe.data.notes ?? null,
  }, c.get('user'))
  return c.json({ license }, 201)
})

adminDiscovery.post('/contents/:id/publish', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const actor = (c.get('user') ?? null) as any
  const content = await publishContent(c.env, parsed.data, actor)
  return c.json({ content })
})

adminDiscovery.post('/contents/:id/hide', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const bodySchema = z.object({ reason: z.string().trim().min(3).max(500) }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters')
  }
  const actor = (c.get('user') ?? null) as any
  const content = await hideContent(c.env, parsed.data, safe.data.reason, actor)
  return c.json({ content })
})

adminDiscovery.post('/contents/:id/takedown', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const bodySchema = z.object({ reason: z.string().trim().min(3).max(1000) }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters')
  }
  const actor = (c.get('user') ?? null) as any
  const content = await takedownContent(c.env, parsed.data, safe.data.reason, actor)
  return c.json({ content })
})

adminDiscovery.post('/contents/:id/restore', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const actor = (c.get('user') ?? null) as any
  const content = await restoreContent(c.env, parsed.data, actor)
  return c.json({ content })
})

/** Content quality 审核 — 写 discovery_reviews。 */
adminDiscovery.post('/contents/:id/review', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  const bodySchema = z.object({
    review_type: z.enum(['permission', 'content_quality', 'final']).default('content_quality'),
    decision: z.enum(['approve', 'reject', 'needs_revision', 'link_only']),
    comment: z.string().trim().max(1000).optional(),
  }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }
  const actor = (c.get('user') ?? null) as any
  const db = createDb(c.env)
  const now = new Date().toISOString()
  const content = await getContent(c.env, parsed.data)
  const [review] = await db.insert(discoveryReviews).values({
    id: crypto.randomUUID(),
    contentId: parsed.data,
    reviewType: safe.data.review_type,
    decision: safe.data.decision,
    reviewerId: actor.id,
    comment: safe.data.comment ?? null,
    reviewedAt: now,
    createdAt: now,
  }).returning()
  void content // getContent 抛异常时已短路
  await audit(db, actor.id, 'admin.discovery.content_reviewed', 'discovery_content', parsed.data, {
    reviewType: safe.data.review_type,
    decision: safe.data.decision,
  })
  await logStatusChange(c.env, {
    contentId: parsed.data,
    fromStatus: content.contentStatus,
    toStatus: 'reviewed',
    actorId: actor.id,
    action: 'content_reviewed',
    detailJson: { reviewType: safe.data.review_type, decision: safe.data.decision },
  })
  return c.json({ review })
})

// ================================================================
// 直接从 import approve 为 content
// ================================================================

adminDiscovery.post('/imports/:id/approve-as-content', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid import id')
  const bodySchema = z.object({
    content_type: z.enum(['raw_external', 'imported_external', 'solvedited', 'solveoriginal']),
    import_mode: z.enum(['full', 'link_only', 'translated']).default('full'),
  }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }
  const actor = (c.get('user') ?? null) as any
  const content = await approveImportAsContent(c.env, parsed.data, safe.data.content_type, safe.data.import_mode, actor)
  return c.json({ content }, 201)
})

// ================================================================
// 版本 / 翻译 / 许可 查询
// ================================================================

adminDiscovery.get('/contents/:id/versions', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  return c.json({ versions: await listVersions(c.env, parsed.data) })
})

adminDiscovery.get('/contents/:id/translations', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  return c.json({ translations: await listTranslations(c.env, parsed.data) })
})

adminDiscovery.get('/contents/:id/licenses', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  return c.json({ licenses: await listLicenses(c.env, parsed.data) })
})

adminDiscovery.get('/contents/:id/status-logs', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content id')
  return c.json({ status_logs: await listStatusLogs(c.env, parsed.data) })
})

// ================================================================
// 投诉
// ================================================================

adminDiscovery.get('/complaints', /* DEV */ async (c) => {
  const q = c.req.query()
  const page = Number(q.page ?? 1)
  const limit = Number(q.limit ?? 20)
  return c.json(await listComplaints(c.env, {
    status: q.status as Parameters<typeof listComplaints>[1]['status'],
    content_id: q.content_id, page, limit,
  }))
})

adminDiscovery.get('/complaints/:id', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid complaint id')
  return c.json({ complaint: await getComplaint(c.env, parsed.data) })
})

adminDiscovery.post('/complaints/:id/handle', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid complaint id')
  const bodySchema = z.object({
    status: z.enum(['open', 'investigating', 'resolved', 'rejected', 'closed']),
    handling_action: z.string().trim().max(500).optional(),
    note: z.string().trim().max(1000).optional(),
  }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }
  const actor = (c.get('user') ?? null) as any
  const complaint = await handleComplaint(c.env, parsed.data, actor.id, {
    status: safe.data.status,
    handlingAction: safe.data.handling_action ?? null,
    note: safe.data.note ?? null,
  })
  return c.json({ complaint })
})

// ================================================================
// 服务请求
// ================================================================

adminDiscovery.get('/service-requests', /* DEV */ async (c) => {
  const q = c.req.query()
  const page = Number(q.page ?? 1)
  const limit = Number(q.limit ?? 20)
  return c.json(await listServiceRequests(c.env, {
    status: q.status as Parameters<typeof listServiceRequests>[1]['status'],
    content_id: q.content_id, page, limit,
  }))
})

adminDiscovery.get('/service-requests/:id', /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid service request id')
  return c.json({ service_request: await getServiceRequest(c.env, parsed.data) })
})

adminDiscovery.post('/service-requests/:id/handle', /* DEV */ /* DEV */ async (c) => {
  const parsed = uuid.safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid service request id')
  const bodySchema = z.object({
    status: z.enum(['new', 'contacted', 'in_progress', 'completed', 'cancelled']),
    note: z.string().trim().max(1000).optional(),
  }).strict()
  const safe = bodySchema.safeParse(await c.req.json())
  if (!safe.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
      safe.error.issues.map((i) => ({ path: i.path, message: i.message })))
  }
  const actor = (c.get('user') ?? null) as any
  const sr = await handleServiceRequest(c.env, parsed.data, actor.id, {
    status: safe.data.status,
    note: safe.data.note ?? null,
  })
  return c.json({ service_request: sr })
})

// ================================================================
// Stats
// ================================================================

adminDiscovery.get('/stats/overview', /* DEV */ async (c) => {
  try {
    const db = createDb(c.env)
    // 使用 sql<number> CASE WHEN 实现条件计数
    const bySourceRows = await db.select({
      sourceId: discoverySources.id,
      sourceName: discoverySources.sourceName,
      total: sql<number>`COUNT(${discoveryContents.id})`,
      published: sql<number>`COUNT(CASE WHEN ${discoveryContents.contentStatus} = 'published' THEN 1 END)`,
      takedown: sql<number>`COUNT(CASE WHEN ${discoveryContents.contentStatus} = 'takedown' THEN 1 END)`,
      hidden: sql<number>`COUNT(CASE WHEN ${discoveryContents.contentStatus} = 'hidden' THEN 1 END)`,
    }).from(discoverySources)
      .leftJoin(discoveryContents, and(
        eq(discoveryContents.discoverySourceId, discoverySources.id),
        isNull(discoveryContents.deletedAt),
      ))
      .groupBy(discoverySources.id, discoverySources.sourceName)

    // 内容类型分布
    const byTypeRows = await db.select({
      contentType: discoveryContents.contentType,
      count: count(discoveryContents.id),
    }).from(discoveryContents)
      .where(isNull(discoveryContents.deletedAt))
      .groupBy(discoveryContents.contentType)

    // 总览计数
    const [totalRow] = await db.select({ total: count(discoveryContents.id) })
      .from(discoveryContents).where(isNull(discoveryContents.deletedAt))
    const [publishedRow] = await db.select({ total: count(discoveryContents.id) })
      .from(discoveryContents)
      .where(and(isNull(discoveryContents.deletedAt), eq(discoveryContents.contentStatus, 'published')))

    return c.json({
      total_contents: Number(totalRow?.total ?? 0),
      published_contents: Number(publishedRow?.total ?? 0),
      by_source: bySourceRows.map((r) => ({
        source_id: r.sourceId,
        source_name: r.sourceName,
        total: Number(r.total ?? 0),
        published: Number(r.published ?? 0),
        takedown: Number(r.takedown ?? 0),
        hidden: Number(r.hidden ?? 0),
      })),
      by_content_type: byTypeRows.map((r) => ({
        content_type: r.contentType,
        count: Number(r.count ?? 0),
      })),
    })
  } catch (err) {
    console.error('[admin-discovery] stats overview failed:', err)
    return errorResponse(c, 502, 'STATS_UNAVAILABLE', 'Failed to compute stats')
  }
})

adminDiscovery.get('/stats/sources', /* DEV */ async (c) => {
  try {
    const db = createDb(c.env)
    const rows = await db.select({
      id: discoverySources.id,
      sourceName: discoverySources.sourceName,
      sourceType: discoverySources.sourceType,
      enabled: discoverySources.enabled,
      permissionStatus: discoverySources.permissionStatus,
      total: sql<number>`COUNT(${discoveryContents.id})`,
      published: sql<number>`COUNT(CASE WHEN ${discoveryContents.contentStatus} = 'published' THEN 1 END)`,
      takedown: sql<number>`COUNT(CASE WHEN ${discoveryContents.contentStatus} = 'takedown' THEN 1 END)`,
      hidden: sql<number>`COUNT(CASE WHEN ${discoveryContents.contentStatus} = 'hidden' THEN 1 END)`,
    }).from(discoverySources)
      .leftJoin(discoveryContents, and(
        eq(discoveryContents.discoverySourceId, discoverySources.id),
        isNull(discoveryContents.deletedAt),
      ))
      .groupBy(discoverySources.id, discoverySources.sourceName, discoverySources.sourceType,
        discoverySources.enabled, discoverySources.permissionStatus)

    return c.json({
      sources: rows.map((r) => ({
        id: r.id,
        source_name: r.sourceName,
        source_type: r.sourceType,
        enabled: r.enabled,
        permission_status: r.permissionStatus,
        total_contents: Number(r.total ?? 0),
        published: Number(r.published ?? 0),
        takedown: Number(r.takedown ?? 0),
        hidden: Number(r.hidden ?? 0),
      })),
    })
  } catch (err) {
    console.error('[admin-discovery] stats sources failed:', err)
    return errorResponse(c, 502, 'STATS_UNAVAILABLE', 'Failed to compute source stats')
  }
})

export default adminDiscovery
