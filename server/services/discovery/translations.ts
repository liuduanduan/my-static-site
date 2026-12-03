/**
 * SOLVE ONE — Discovery Translations Service (Discovery 1.0)
 *
 * 内容翻译。discovery_translations 有 UNIQUE(content_id, language_code) 约束，
 * 因此 recordTranslation 使用 UPSERT 覆盖。
 */

import { and, eq } from 'drizzle-orm'
import { createDb } from '../../db'
import {
  discoveryContents as dc,
  discoveryTranslations as dt,
  type DiscoveryTranslation,
} from '../../db/schema'
import type { Env } from '../../types/env'
import { DiscoveryServiceError } from './sources'
import { aiConfigured } from '../ai'

export interface RecordTranslationInput {
  contentId: string
  languageCode: string
  title?: string | null
  body?: string | null
  isAi?: boolean
  actorId?: string | null
}

export async function recordTranslation(
  env: Env,
  input: RecordTranslationInput,
): Promise<DiscoveryTranslation> {
  const db = createDb(env)
  const now = new Date().toISOString()

  const [content] = await db.select().from(dc).where(eq(dc.id, input.contentId))
  if (!content) {
    throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')
  }

  const id = crypto.randomUUID()

  // UPSERT：UNIQUE 冲突覆盖
  await db.insert(dt).values({
    id,
    contentId: input.contentId,
    languageCode: input.languageCode,
    title: input.title ?? null,
    body: input.body ?? null,
    isAi: input.isAi ? 1 : 0,
    createdBy: input.actorId ?? null,
    createdAt: now,
  }).onConflictDoUpdate({
    target: [dt.contentId, dt.languageCode],
    set: {
      title: input.title ?? null,
      body: input.body ?? null,
      isAi: input.isAi ? 1 : 0,
      createdBy: input.actorId ?? null,
      createdAt: now,
    },
  })

  // UPSERT 后重新查询拿到完整记录（避免 D1 onConflictDoUpdate 返回值类型不确定）
  const [row] = await db.select().from(dt).where(and(
    eq(dt.contentId, input.contentId),
    eq(dt.languageCode, input.languageCode),
  ))

  if (!row) {
    throw new DiscoveryServiceError(500, 'TRANSLATION_INSERT_FAILED', 'Failed to record translation')
  }
  return row
}

export async function listTranslations(
  env: Env,
  contentId: string,
): Promise<DiscoveryTranslation[]> {
  const db = createDb(env)
  return await db.select().from(dt)
    .where(eq(dt.contentId, contentId))
}

export async function getTranslation(
  env: Env,
  contentId: string,
  languageCode: string,
): Promise<DiscoveryTranslation> {
  const db = createDb(env)
  const [row] = await db.select().from(dt).where(and(
    eq(dt.contentId, contentId),
    eq(dt.languageCode, languageCode),
  ))
  if (!row) {
    throw new DiscoveryServiceError(404, 'TRANSLATION_NOT_FOUND', 'Translation not found for this language')
  }
  return row
}

/**
 * AI 翻译入口。优先调用 ../ai.ts 的能力；未配置时返回 null 不翻译。
 * 本版本先暴露接口签名，真实 AI 调用待侧通道启用后补齐。
 */
export async function translateAIContent(
  env: Env,
  contentId: string,
  targetLang: string = 'zh-CN',
  actorId?: string | null,
): Promise<DiscoveryTranslation | null> {
  const db = createDb(env)
  const [content] = await db.select().from(dc).where(eq(dc.id, contentId))
  if (!content) {
    throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')
  }

  void targetLang
  void actorId

  if (!aiConfigured(env)) {
    // AI 未配置，返回 null 不翻译
    return null
  }

  // 真实实现：调用 translate 能力，待 ../ai.ts 暴露 discoveryTranslate 后补齐
  return null
}
