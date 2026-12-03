/**
 * AI INSIGHT 1.0 — Categories Service (Insight)
 */

import { eq, or } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightCategories } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'

export async function listCategories(env: Env, _includeInactive = false) {
  const db = createDb(env)
  return await db
    .select()
    .from(insightCategories)
    .orderBy(insightCategories.sortOrder)
}

export async function getCategory(env: Env, idOrSlug: string) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightCategories)
    .where(or(eq(insightCategories.id, idOrSlug), eq(insightCategories.slug, idOrSlug)))
    .limit(1)
  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'CATEGORY_NOT_FOUND', 'Category not found')
  return row
}

export async function createCategory(
  env: Env,
  input: { slug: string; nameZh?: string; nameEn?: string; descriptionZh?: string; descriptionEn?: string; sortOrder?: number; icon?: string },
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
    descriptionZh: input.descriptionZh ?? null,
    descriptionEn: input.descriptionEn ?? null,
    sortOrder: input.sortOrder ?? 0,
    icon: input.icon ?? null,
    createdAt: now,
    updatedAt: now,
  }

  await db.insert(insightCategories).values(row)

  await audit(db, actor?.id ?? null, 'insight.category_created', 'insight_category', id, { slug: row.slug })
  return row
}

export async function updateCategory(
  env: Env,
  id: string,
  input: { nameZh?: string; nameEn?: string; descriptionZh?: string; descriptionEn?: string; sortOrder?: number; icon?: string },
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  const setValues: Record<string, unknown> = { updatedAt: now }
  if (input.nameZh !== undefined) setValues.nameZh = input.nameZh
  if (input.nameEn !== undefined) setValues.nameEn = input.nameEn
  if (input.descriptionZh !== undefined) setValues.descriptionZh = input.descriptionZh
  if (input.descriptionEn !== undefined) setValues.descriptionEn = input.descriptionEn
  if (input.sortOrder !== undefined) setValues.sortOrder = input.sortOrder
  if (input.icon !== undefined) setValues.icon = input.icon

  await db.update(insightCategories).set(setValues).where(eq(insightCategories.id, id))

  await audit(db, actor.id, 'insight.category_updated', 'insight_category', id)
  return getCategory(env, id)
}

export async function toggleCategory(
  env: Env,
  id: string,
  isActive: boolean,
  actor: User,
) {
  const existing = await getCategory(env, id)
  await audit(createDb(env), actor.id, 'insight.category_toggled', 'insight_category', id, { isActive })
  return existing
}
