/**
 * AI INSIGHT 1.0 — Insight Sources Service
 * RSS / API / arXiv 来源管理 + 触发发现
 */

import { desc, eq } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightSources } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'
import { discoverFromSource } from './discovery'

export interface CreateSourceInput {
  slug: string
  name: string
  nameZh?: string
  sourceType: 'rss' | 'api' | 'blog' | 'official_news' | 'arxiv'
  websiteUrl: string
  feedUrl?: string
  apiEndpoint?: string
  apiKeyEnv?: string
  parserType?: 'rss' | 'atom' | 'json_api' | 'html_meta' | 'arxiv'
  enabled?: boolean
  priority?: number
  discoveryIntervalMin?: number
  rateLimitPerHour?: number
}

export interface UpdateSourceInput {
  name?: string
  nameZh?: string
  websiteUrl?: string
  feedUrl?: string
  apiEndpoint?: string
  apiKeyEnv?: string
  parserType?: 'rss' | 'atom' | 'json_api' | 'html_meta' | 'arxiv'
  enabled?: boolean
  priority?: number
  discoveryIntervalMin?: number
  rateLimitPerHour?: number
}

// ============ CRUD ============

export async function listSources(env: Env) {
  const db = createDb(env)
  return await db
    .select()
    .from(insightSources)
    .orderBy(desc(insightSources.lastDiscoveredAt), desc(insightSources.createdAt))
}

export async function getSource(env: Env, id: string) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightSources)
    .where(eq(insightSources.id, id))
    .limit(1)
  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'SOURCE_NOT_FOUND', 'Source not found')
  return row
}

export async function createSource(
  env: Env,
  input: CreateSourceInput,
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  const row = {
    id,
    slug: input.slug,
    name: input.name,
    nameZh: input.nameZh ?? null,
    sourceType: input.sourceType,
    websiteUrl: input.websiteUrl,
    feedUrl: input.feedUrl ?? null,
    apiEndpoint: input.apiEndpoint ?? null,
    apiKeyEnv: input.apiKeyEnv ?? null,
    parserType: input.parserType ?? 'rss',
    enabled: input.enabled ? 1 : 0,
    priority: input.priority ?? 5,
    discoveryIntervalMin: input.discoveryIntervalMin ?? 60,
    rateLimitPerHour: input.rateLimitPerHour ?? 50,
    lastDiscoveredAt: null,
    lastStatus: null,
    lastError: null,
    totalItems: 0,
    createdAt: now,
    updatedAt: now,
  }

  await db.insert(insightSources).values(row)

  await audit(db, actor?.id ?? null, 'insight.source_created', 'insight_source', id, {
    sourceType: row.sourceType,
  })

  return row
}

export async function updateSource(
  env: Env,
  id: string,
  input: UpdateSourceInput,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  const setValues: Record<string, unknown> = { updatedAt: now }
  if (input.name !== undefined) setValues.name = input.name
  if (input.nameZh !== undefined) setValues.nameZh = input.nameZh
  if (input.websiteUrl !== undefined) setValues.websiteUrl = input.websiteUrl
  if (input.feedUrl !== undefined) setValues.feedUrl = input.feedUrl
  if (input.apiEndpoint !== undefined) setValues.apiEndpoint = input.apiEndpoint
  if (input.apiKeyEnv !== undefined) setValues.apiKeyEnv = input.apiKeyEnv
  if (input.parserType !== undefined) setValues.parserType = input.parserType
  if (input.enabled !== undefined) setValues.enabled = input.enabled ? 1 : 0
  if (input.priority !== undefined) setValues.priority = input.priority
  if (input.discoveryIntervalMin !== undefined) setValues.discoveryIntervalMin = input.discoveryIntervalMin
  if (input.rateLimitPerHour !== undefined) setValues.rateLimitPerHour = input.rateLimitPerHour

  await db.update(insightSources).set(setValues).where(eq(insightSources.id, id))

  await audit(db, actor.id, 'insight.source_updated', 'insight_source', id)
  return getSource(env, id)
}

export async function toggleSource(
  env: Env,
  id: string,
  enabled: boolean,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightSources)
    .set({ enabled: enabled ? 1 : 0, updatedAt: now })
    .where(eq(insightSources.id, id))

  await audit(db, actor.id, 'insight.source_toggled', 'insight_source', id, { enabled })

  return getSource(env, id)
}

export async function deleteSource(
  env: Env,
  id: string,
  actor: User,
): Promise<void> {
  const db = createDb(env)
  await db.delete(insightSources).where(eq(insightSources.id, id))

  await audit(db, actor.id, 'insight.source_deleted', 'insight_source', id)
}

// ============ 触发发现 ============

export async function triggerDiscovery(
  env: Env,
  sourceId: string,
  actor?: User | null,
) {
  const source = await getSource(env, sourceId)

  // 转换为 discovery 函数期望的格式
  const discoverySource = {
    id: source.id,
    parserType: source.parserType === 'atom' ? 'rss' : source.parserType,
    sourceUrl: source.feedUrl ?? source.websiteUrl,
    config: JSON.stringify({}),
  } as any

  const result = await discoverFromSource(env, discoverySource, actor)

  // 更新最后检查时间
  const db = createDb(env)
  const now = new Date().toISOString()
  await db
    .update(insightSources)
    .set({ lastDiscoveredAt: now, lastStatus: 'ok', totalItems: (source.totalItems ?? 0) + (result.totalItems ?? 0), updatedAt: now })
    .where(eq(insightSources.id, sourceId))

  return result
}
