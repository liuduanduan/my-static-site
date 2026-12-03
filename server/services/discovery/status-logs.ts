/**
 * SOLVE ONE — Discovery Status Logs Service (Discovery 1.0)
 *
 * 统一状态变更审计入口。所有 discovery_contents 状态变更 + 重要操作
 * 都调用 logStatusChange，同时写 discovery_status_logs 与 audit_logs。
 */

import { desc, eq } from 'drizzle-orm'
import { createDb } from '../../db'
import {
  discoveryStatusLogs as dsl,
  type DiscoveryStatusLog,
} from '../../db/schema'
import type { Env } from '../../types/env'
import { audit } from '../../utils/audit'
import { DiscoveryServiceError } from './sources'

// ===== 简化校验 =====

function requireString(val: unknown, errCode: string, errMsg: string): string {
  if (typeof val !== 'string' || val.trim().length === 0) {
    throw new DiscoveryServiceError(400, errCode, errMsg)
  }
  return val
}

function nullableString(val: unknown): string | null {
  if (val === null || val === undefined) return null
  if (typeof val !== 'string') return null
  return val
}

// ===== 导出函数 =====

export interface LogStatusChangeInput {
  contentId: string
  fromStatus: string | null
  toStatus: string
  actorId: string | null
  action: string
  detailJson?: Record<string, unknown> | null
}

export async function logStatusChange(
  env: Env,
  input: LogStatusChangeInput,
): Promise<DiscoveryStatusLog> {
  const contentId = requireString(input.contentId, 'BAD_CONTENT_ID', 'contentId is required')
  const toStatus = requireString(input.toStatus, 'BAD_TO_STATUS', 'toStatus is required')
  const action = requireString(input.action, 'BAD_ACTION', 'action is required')

  const fromStatus = nullableString(input.fromStatus)
  const actorId = nullableString(input.actorId)

  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  const [row] = await db.insert(dsl).values({
    id,
    contentId,
    fromStatus,
    toStatus,
    actorId,
    action,
    detailJson: input.detailJson ? JSON.stringify(input.detailJson) : null,
    createdAt: now,
  }).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'STATUS_LOG_INSERT_FAILED', 'Failed to insert status log')
  }

  // 同步写 audit_logs
  await audit(db, actorId, 'app.discovery.status_change', 'discovery_content', contentId, {
    from: fromStatus,
    to: toStatus,
    action,
  })

  return row
}

export async function listStatusLogs(
  env: Env,
  contentId: string,
  limit?: number,
): Promise<DiscoveryStatusLog[]> {
  const db = createDb(env)
  const base = db.select().from(dsl).where(eq(dsl.contentId, contentId)).orderBy(desc(dsl.createdAt))
  if (limit && limit > 0) {
    return await base.limit(limit)
  }
  return await base
}

export async function getStatusLog(env: Env, id: string): Promise<DiscoveryStatusLog> {
  const db = createDb(env)
  const [row] = await db.select().from(dsl).where(eq(dsl.id, id))
  if (!row) {
    throw new DiscoveryServiceError(404, 'STATUS_LOG_NOT_FOUND', 'Status log not found')
  }
  return row
}
