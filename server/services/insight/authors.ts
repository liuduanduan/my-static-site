/**
 * AI INSIGHT 1.0 — Authors Service (Insight)
 */

import { and, eq, isNull, or } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightAuthors } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'

export async function listAuthors(env: Env, _includeInactive = false) {
  const db = createDb(env)
  return await db.select().from(insightAuthors).where(isNull(insightAuthors.deletedAt))
}

export async function getAuthor(env: Env, id: string) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightAuthors)
    .where(and(or(eq(insightAuthors.id, id), eq(insightAuthors.slug, id)), isNull(insightAuthors.deletedAt)))
    .limit(1)
  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'AUTHOR_NOT_FOUND', 'Author not found')
  return row
}

export async function createAuthor(
  env: Env,
  input: { slug?: string; displayNameZh?: string; displayNameEn?: string; bioZh?: string; bioEn?: string; avatarUrl?: string; userId?: string; role?: string; twitterUrl?: string; githubUrl?: string; linkedinUrl?: string },
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  const slug = input.slug ?? `author-${id.slice(0, 8)}`

  const row = {
    id,
    userId: input.userId ?? null,
    slug,
    displayNameZh: input.displayNameZh ?? input.displayNameEn ?? slug,
    displayNameEn: input.displayNameEn ?? input.displayNameZh ?? slug,
    bioZh: input.bioZh ?? null,
    bioEn: input.bioEn ?? null,
    avatarUrl: input.avatarUrl ?? null,
    role: input.role ?? 'editor',
    twitterUrl: input.twitterUrl ?? null,
    githubUrl: input.githubUrl ?? null,
    linkedinUrl: input.linkedinUrl ?? null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  await db.insert(insightAuthors).values(row)

  await audit(db, actor?.id ?? null, 'insight.author_created', 'insight_author', id)
  return row
}

export async function updateAuthor(
  env: Env,
  id: string,
  input: { displayNameZh?: string; displayNameEn?: string; bioZh?: string; bioEn?: string; avatarUrl?: string; role?: string; twitterUrl?: string; githubUrl?: string; linkedinUrl?: string; userId?: string },
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  const setValues: Record<string, unknown> = { updatedAt: now }
  if (input.displayNameZh !== undefined) setValues.displayNameZh = input.displayNameZh
  if (input.displayNameEn !== undefined) setValues.displayNameEn = input.displayNameEn
  if (input.bioZh !== undefined) setValues.bioZh = input.bioZh
  if (input.bioEn !== undefined) setValues.bioEn = input.bioEn
  if (input.avatarUrl !== undefined) setValues.avatarUrl = input.avatarUrl
  if (input.role !== undefined) setValues.role = input.role
  if (input.twitterUrl !== undefined) setValues.twitterUrl = input.twitterUrl
  if (input.githubUrl !== undefined) setValues.githubUrl = input.githubUrl
  if (input.linkedinUrl !== undefined) setValues.linkedinUrl = input.linkedinUrl
  if (input.userId !== undefined) setValues.userId = input.userId

  await db.update(insightAuthors).set(setValues).where(eq(insightAuthors.id, id))

  await audit(db, actor.id, 'insight.author_updated', 'insight_author', id)
  return getAuthor(env, id)
}

export async function toggleAuthor(
  env: Env,
  id: string,
  isActive: boolean,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  if (isActive) {
    await db
      .update(insightAuthors)
      .set({ deletedAt: null, updatedAt: now })
      .where(eq(insightAuthors.id, id))
  } else {
    await db
      .update(insightAuthors)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(insightAuthors.id, id))
  }

  await audit(db, actor.id, 'insight.author_toggled', 'insight_author', id, { isActive })
  return getAuthor(env, id)
}
