/**
 * AI INSIGHT 1.0 — Tags Service (Insight)
 */

import { eq, or } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightTags } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'

export async function listTags(env: Env) {
  const db = createDb(env)
  return await db.select().from(insightTags).orderBy(insightTags.slug)
}

export async function getTag(env: Env, idOrSlug: string) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightTags)
    .where(or(eq(insightTags.id, idOrSlug), eq(insightTags.slug, idOrSlug)))
    .limit(1)
  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'TAG_NOT_FOUND', 'Tag not found')
  return row
}

export async function createTag(
  env: Env,
  input: { slug: string; nameZh?: string; nameEn?: string },
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  const row = {
    id,
    slug: input.slug,
    nameZh: input.nameZh ?? input.nameEn ?? input.slug,
    nameEn: input.nameEn ?? input.nameZh ?? input.slug,
    usageCount: 0,
    createdAt: now,
  }

  await db.insert(insightTags).values(row)

  await audit(db, actor?.id ?? null, 'insight.tag_created', 'insight_tag', id)
  return row
}

export async function updateTag(
  env: Env,
  id: string,
  input: { nameZh?: string; nameEn?: string; usageCount?: number },
  actor: User,
) {
  const db = createDb(env)

  const setValues: Record<string, unknown> = {}
  if (input.nameZh !== undefined) setValues.nameZh = input.nameZh
  if (input.nameEn !== undefined) setValues.nameEn = input.nameEn
  if (input.usageCount !== undefined) setValues.usageCount = input.usageCount

  await db.update(insightTags).set(setValues).where(eq(insightTags.id, id))

  await audit(db, actor.id, 'insight.tag_updated', 'insight_tag', id)
  return getTag(env, id)
}

export async function deleteTag(env: Env, id: string, actor: User): Promise<void> {
  const db = createDb(env)
  await db.delete(insightTags).where(eq(insightTags.id, id))

  await audit(db, actor.id, 'insight.tag_deleted', 'insight_tag', id)
}
