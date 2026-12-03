/**
 * AI INSIGHT 1.0 — Ad Slots Service
 */

import { and, asc, eq, or, sql } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightAdSlots } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'

export interface ListActiveSlotsFilter {
  pageType?: string
  position?: string
}

export async function listActiveSlots(
  env: Env,
  filter: ListActiveSlotsFilter = {},
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  const conditions: any[] = [
    eq(insightAdSlots.isActive, 1),
    sql`(${insightAdSlots.startAt} IS NULL OR ${insightAdSlots.startAt} <= ${now})`,
    sql`(${insightAdSlots.endAt} IS NULL OR ${insightAdSlots.endAt} >= ${now})`,
  ]
  if (filter.pageType) conditions.push(eq(insightAdSlots.pageType, filter.pageType as any))
  if (filter.position) conditions.push(eq(insightAdSlots.position, filter.position as any))

  return await db
    .select()
    .from(insightAdSlots)
    .where(and(...conditions))
    .orderBy(asc(insightAdSlots.sortOrder))
}

export async function getSlot(env: Env, slotKey: string) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightAdSlots)
    .where(or(eq(insightAdSlots.id, slotKey), eq(insightAdSlots.slotKey, slotKey)))
    .limit(1)
  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'AD_SLOT_NOT_FOUND', 'Ad slot not found')
  return row
}

export async function listAllSlots(env: Env) {
  const db = createDb(env)
  return await db
    .select()
    .from(insightAdSlots)
    .orderBy(asc(insightAdSlots.pageType), asc(insightAdSlots.position), asc(insightAdSlots.sortOrder))
}

export async function createSlot(
  env: Env,
  input: {
    slotKey: string
    slotNameZh: string
    slotNameEn: string
    position: string
    pageType: string
    content?: string
    isSponsored?: boolean
    sponsorName?: string
    sortOrder?: number
    startAt?: string
    endAt?: string
  },
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  const row: any = {
    id,
    slotKey: input.slotKey,
    slotNameZh: input.slotNameZh,
    slotNameEn: input.slotNameEn,
    position: input.position,
    pageType: input.pageType,
    content: input.content ?? null,
    isSponsored: input.isSponsored ? 1 : 0,
    sponsorName: input.sponsorName ?? null,
    isActive: 1,
    sortOrder: input.sortOrder ?? 0,
    startAt: input.startAt ?? null,
    endAt: input.endAt ?? null,
    createdAt: now,
    updatedAt: now,
  }

  await db.insert(insightAdSlots).values(row)

  await audit(db, actor?.id ?? null, 'insight.ad_slot_created', 'insight_ad_slot', id)
  return row
}

export async function updateSlot(
  env: Env,
  id: string,
  input: {
    slotNameZh?: string
    slotNameEn?: string
    position?: string
    pageType?: string
    content?: string
    isSponsored?: boolean
    sponsorName?: string
    isActive?: boolean
    sortOrder?: number
    startAt?: string
    endAt?: string
  },
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  const setValues: Record<string, unknown> = { updatedAt: now }
  if (input.slotNameZh !== undefined) setValues.slotNameZh = input.slotNameZh
  if (input.slotNameEn !== undefined) setValues.slotNameEn = input.slotNameEn
  if (input.position !== undefined) setValues.position = input.position
  if (input.pageType !== undefined) setValues.pageType = input.pageType
  if (input.content !== undefined) setValues.content = input.content
  if (input.isSponsored !== undefined) setValues.isSponsored = input.isSponsored ? 1 : 0
  if (input.sponsorName !== undefined) setValues.sponsorName = input.sponsorName
  if (input.isActive !== undefined) setValues.isActive = input.isActive ? 1 : 0
  if (input.sortOrder !== undefined) setValues.sortOrder = input.sortOrder
  if (input.startAt !== undefined) setValues.startAt = input.startAt
  if (input.endAt !== undefined) setValues.endAt = input.endAt

  await db.update(insightAdSlots).set(setValues).where(eq(insightAdSlots.id, id))

  await audit(db, actor.id, 'insight.ad_slot_updated', 'insight_ad_slot', id)
  return getSlot(env, id)
}

export async function toggleSlot(
  env: Env,
  id: string,
  isActive: boolean,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightAdSlots)
    .set({ isActive: isActive ? 1 : 0, updatedAt: now })
    .where(eq(insightAdSlots.id, id))

  await audit(db, actor.id, 'insight.ad_slot_toggled', 'insight_ad_slot', id, { isActive })
  return getSlot(env, id)
}

export async function deleteSlot(
  env: Env,
  id: string,
  actor: User,
): Promise<void> {
  const db = createDb(env)
  await db.delete(insightAdSlots).where(eq(insightAdSlots.id, id))

  await audit(db, actor.id, 'insight.ad_slot_deleted', 'insight_ad_slot', id)
}
