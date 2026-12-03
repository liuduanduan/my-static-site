/**
 * AI INSIGHT 1.0 — Topics Service (Insight)
 */

import { desc, eq, or } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightTopics } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'

export async function listTopics(env: Env, _categoryId?: string) {
  const db = createDb(env)
  return await db
    .select()
    .from(insightTopics)
    .where(eq(insightTopics.status, 'active'))
    .orderBy(desc(insightTopics.isFeatured), desc(insightTopics.createdAt))
}

export async function getTopic(env: Env, idOrSlug: string) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightTopics)
    .where(or(eq(insightTopics.id, idOrSlug), eq(insightTopics.slug, idOrSlug)))
    .limit(1)
  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'TOPIC_NOT_FOUND', 'Topic not found')
  return row
}

export async function createTopic(
  env: Env,
  input: { slug: string; titleZh?: string; titleEn?: string; summaryZh?: string; summaryEn?: string; isFeatured?: boolean; startDate?: string; endDate?: string; coverImage?: string },
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  const row = {
    id,
    slug: input.slug,
    titleZh: input.titleZh ?? input.titleEn ?? input.slug,
    titleEn: input.titleEn ?? input.titleZh ?? input.slug,
    summaryZh: input.summaryZh ?? null,
    summaryEn: input.summaryEn ?? null,
    coverImage: input.coverImage ?? null,
    status: 'active' as const,
    startDate: input.startDate ?? null,
    endDate: input.endDate ?? null,
    isFeatured: input.isFeatured ? 1 : 0,
    articleCount: 0,
    createdAt: now,
    updatedAt: now,
  }

  await db.insert(insightTopics).values(row)

  await audit(db, actor?.id ?? null, 'insight.topic_created', 'insight_topic', id)
  return row
}

export async function updateTopic(
  env: Env,
  id: string,
  input: { titleZh?: string; titleEn?: string; summaryZh?: string; summaryEn?: string; isFeatured?: boolean; status?: string; startDate?: string; endDate?: string; coverImage?: string },
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  const setValues: Record<string, unknown> = { updatedAt: now }
  if (input.titleZh !== undefined) setValues.titleZh = input.titleZh
  if (input.titleEn !== undefined) setValues.titleEn = input.titleEn
  if (input.summaryZh !== undefined) setValues.summaryZh = input.summaryZh
  if (input.summaryEn !== undefined) setValues.summaryEn = input.summaryEn
  if (input.isFeatured !== undefined) setValues.isFeatured = input.isFeatured ? 1 : 0
  if (input.status !== undefined) setValues.status = input.status
  if (input.startDate !== undefined) setValues.startDate = input.startDate
  if (input.endDate !== undefined) setValues.endDate = input.endDate
  if (input.coverImage !== undefined) setValues.coverImage = input.coverImage

  await db.update(insightTopics).set(setValues).where(eq(insightTopics.id, id))

  await audit(db, actor.id, 'insight.topic_updated', 'insight_topic', id)
  return getTopic(env, id)
}

export async function toggleTopic(
  env: Env,
  id: string,
  isActive: boolean,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightTopics)
    .set({ status: isActive ? 'active' : 'archived', updatedAt: now })
    .where(eq(insightTopics.id, id))

  await audit(db, actor.id, 'insight.topic_toggled', 'insight_topic', id, { isActive })
  return getTopic(env, id)
}
