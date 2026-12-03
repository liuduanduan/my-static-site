/**
 * SOLVE ONE — Discovery Sources Service (Migration 0017)
 */

import { eq } from 'drizzle-orm'
import { createDb, type Database } from '../../db'
import { discoverySources, type User } from '../../db/schema'
import type { Env } from '../../types/env'
import { audit } from '../../utils/audit'
import { parseConfig } from './connector-base'
import type {
  DiscoverySourceCreateInput, DiscoverySourceUpdateInput,
} from '../../validators/discovery'

export class DiscoveryServiceError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 500,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'DiscoveryServiceError'
  }
}

// ============ Sources ============

export async function listSources(env: Env) {
  const db = createDb(env)
  return await db.select().from(discoverySources).orderBy(discoverySources.createdAt)
}

export async function getSource(env: Env, id: string) {
  const db = createDb(env)
  const [row] = await db.select().from(discoverySources).where(eq(discoverySources.id, id))
  if (!row) throw new DiscoveryServiceError(404, 'SOURCE_NOT_FOUND', 'Source not found')
  return row
}

export async function createSource(
  env: Env,
  input: DiscoverySourceCreateInput,
  actor: User | null,
) {
  const db = createDb(env)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  const [row] = await db.insert(discoverySources).values({
    id,
    sourceName: input.source_name,
    sourceType: input.source_type,
    websiteUrl: input.website_url,
    apiEndpoint: input.api_endpoint ?? null,
    permissionStatus: input.permission_status,
    commercialUseAllowed: input.commercial_use_allowed ? 1 : 0,
    apiTermsUrl: input.api_terms_url ?? null,
    contentLicensePolicy: input.content_license_policy ?? null,
    enabled: input.enabled ? 1 : 0,
    config: JSON.stringify(input.config),
    createdAt: now,
    updatedAt: now,
  }).returning()

  await audit(db, actor?.id ?? null, 'admin.discovery.source_created', 'discovery_source', id, {
    sourceType: row.sourceType,
    permissionStatus: row.permissionStatus,
    enabled: row.enabled,
  })

  return row
}

export async function updateSource(
  env: Env,
  id: string,
  input: DiscoverySourceUpdateInput,
  actor: User,
) {
  const db = createDb(env)
  const existing = await getSource(env, id)

  const changes: Partial<Record<string, unknown>> = {}
  const now = new Date().toISOString()
  void existing // used for change detection below

  const fieldMap: Record<string, [string, unknown]> = {
    source_name: ['sourceName', input.source_name],
    website_url: ['websiteUrl', input.website_url],
    api_endpoint: ['apiEndpoint', input.api_endpoint ?? null],
    permission_status: ['permissionStatus', input.permission_status],
    commercial_use_allowed: ['commercialUseAllowed', input.commercial_use_allowed ? 1 : 0],
    api_terms_url: ['apiTermsUrl', input.api_terms_url ?? null],
    content_license_policy: ['contentLicensePolicy', input.content_license_policy ?? null],
    enabled: ['enabled', input.enabled ? 1 : 0],
    config: ['config', input.config !== undefined ? JSON.stringify(input.config) : undefined],
  }

  for (const [, [dbCol, value]] of Object.entries(fieldMap)) {
    if (value !== undefined && value !== existing[dbCol as keyof typeof existing]) {
      changes[dbCol] = value
    }
  }

  if (Object.keys(changes).length === 0) return existing

  changes.updatedAt = now

  const [row] = await db.update(discoverySources).set(changes).where(eq(discoverySources.id, id)).returning()

  await audit(db, actor.id, 'admin.discovery.source_updated', 'discovery_source', id, {
    permissionStatus: changes.permissionStatus,
    enabled: changes.enabled,
    oldPermissionStatus: existing.permissionStatus,
    oldEnabled: existing.enabled,
  })

  // 如果被改为 prohibited + enabled，触发级联下架
  if (changes.permissionStatus === 'prohibited' && existing.permissionStatus !== 'prohibited') {
    await cascadeDismissSource(id, db, actor.id)
  }

  return row
}

export async function toggleSource(
  env: Env,
  id: string,
  enabled: boolean,
  actor: User,
) {
  const db = createDb(env)
  const existing = await getSource(env, id)
  void existing // existence check

  const [row] = await db.update(discoverySources).set({
    enabled: enabled ? 1 : 0,
    updatedAt: new Date().toISOString(),
  }).where(eq(discoverySources.id, id)).returning()

  await audit(db, actor.id, 'admin.discovery.source_toggled', 'discovery_source', id, {
    enabled: row.enabled,
  })

  return row
}

/** 运行时检查来源是否允许 API 调用。 */
export function isSourceAllowed(source: { permissionStatus: string; enabled: number }): boolean {
  if (source.enabled !== 1) return false
  if (source.permissionStatus === 'prohibited') return false
  return true
}

/** 来源 config 解析（暴露给 connector 使用）。 */
export function getSourceConfig(source: { config: string }) {
  return parseConfig(source.config)
}

// ============ 内部 ============

async function cascadeDismissSource(
  sourceId: string,
  db: Database,
  actorId: string,
) {
  const { discoveryImports, problems } = await import('../../db/schema')
  const { and, eq, isNull } = await import('drizzle-orm')

  // 把该来源所有 approved 的 import 改为 dismissed
  const now = new Date().toISOString()
  await db.update(discoveryImports).set({
    reviewStatus: 'dismissed',
    dismissalReason: 'Source permission changed to prohibited',
    dismissedAt: now,
  }).where(and(
    eq(discoveryImports.sourceId, sourceId),
    eq(discoveryImports.reviewStatus, 'approved'),
  ))

  // 软删除关联的 problems
  await db.update(problems).set({ deletedAt: now }).where(and(
    eq(problems.sourceId, sourceId),
    isNull(problems.deletedAt),
  ))

  await audit(db, actorId, 'admin.discovery.source_cascade_dismissed', 'discovery_source', sourceId, {
    reason: 'permission_status changed to prohibited',
  })
}
