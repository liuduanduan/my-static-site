/**
 * SOLVE ONE — Discovery Versions Service (Discovery 1.0)
 *
 * 编辑历史。recordVersion 自动递增 versionNo。
 */

import { desc, eq } from 'drizzle-orm'
import { createDb } from '../../db'
import {
  discoveryContents as dc,
  discoveryVersions as dv,
  type DiscoveryVersion,
} from '../../db/schema'
import type { Env } from '../../types/env'
import { DiscoveryServiceError } from './sources'

export interface RecordVersionInput {
  contentId: string
  editedBody?: string | null
  editedTitle?: string | null
  diffSummary?: string | null
  changeType?: DiscoveryVersion['changeType']
  editorId?: string | null
}

export async function recordVersion(
  env: Env,
  input: RecordVersionInput,
): Promise<DiscoveryVersion> {
  const db = createDb(env)

  // 确认 content 存在
  const [content] = await db.select().from(dc).where(eq(dc.id, input.contentId))
  if (!content) {
    throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')
  }

  // 计算下一个 versionNo
  const existing = await db.select({ v: dv.versionNo }).from(dv)
    .where(eq(dv.contentId, input.contentId))
    .orderBy(desc(dv.versionNo))
    .limit(1)
  const versionNo = existing.length ? existing[0].v + 1 : 1

  const [row] = await db.insert(dv).values({
    id: crypto.randomUUID(),
    contentId: input.contentId,
    versionNo,
    editedBody: input.editedBody ?? null,
    editedTitle: input.editedTitle ?? null,
    diffSummary: input.diffSummary ?? null,
    changeType: input.changeType ?? 'edit',
    editedBy: input.editorId ?? null,
    editedAt: new Date().toISOString(),
  }).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'VERSION_INSERT_FAILED', 'Failed to record version')
  }
  return row
}

export async function listVersions(
  env: Env,
  contentId: string,
): Promise<DiscoveryVersion[]> {
  const db = createDb(env)
  return await db.select().from(dv)
    .where(eq(dv.contentId, contentId))
    .orderBy(desc(dv.versionNo))
}

export async function getVersion(env: Env, id: string): Promise<DiscoveryVersion> {
  const db = createDb(env)
  const [row] = await db.select().from(dv).where(eq(dv.id, id))
  if (!row) throw new DiscoveryServiceError(404, 'VERSION_NOT_FOUND', 'Version not found')
  return row
}
