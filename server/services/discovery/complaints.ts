/**
 * SOLVE ONE — Discovery Complaints Service (Discovery 1.0)
 */

import { and, desc, eq } from 'drizzle-orm'
import { createDb } from '../../db'
import {
  discoveryComplaints as dc,
  type DiscoveryComplaint,
} from '../../db/schema'
import type { Env } from '../../types/env'
import { audit } from '../../utils/audit'
import { DiscoveryServiceError } from './sources'

export interface CreateComplaintInput {
  contentId: string
  reporterId: string | null
  complaintType: DiscoveryComplaint['complaintType']
  reason: string
}

export async function createComplaint(
  env: Env,
  input: CreateComplaintInput,
): Promise<DiscoveryComplaint> {
  const db = createDb(env)

  const [row] = await db.insert(dc).values({
    id: crypto.randomUUID(),
    contentId: input.contentId,
    reporterId: input.reporterId ?? null,
    complaintType: input.complaintType,
    reason: input.reason,
    status: 'open',
    handlingAction: null,
    handledBy: null,
    handledAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'COMPLAINT_INSERT_FAILED', 'Failed to create complaint')
  }

  return row
}

export interface HandleComplaintInput {
  status: DiscoveryComplaint['status']
  handlingAction?: string | null
  note?: string | null
}

export async function handleComplaint(
  env: Env,
  id: string,
  handlerId: string,
  input: HandleComplaintInput,
): Promise<DiscoveryComplaint> {
  const db = createDb(env)

  const [existing] = await db.select().from(dc).where(eq(dc.id, id))
  if (!existing) throw new DiscoveryServiceError(404, 'COMPLAINT_NOT_FOUND', 'Complaint not found')
  void existing

  const now = new Date().toISOString()
  const [row] = await db.update(dc).set({
    status: input.status,
    handlingAction: input.handlingAction ?? null,
    handledBy: handlerId,
    handledAt: now,
    updatedAt: now,
  }).where(eq(dc.id, id)).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'COMPLAINT_UPDATE_FAILED', 'Failed to handle complaint')
  }

  await audit(db, handlerId, 'admin.discovery.complaint_handled', 'discovery_complaint', id, {
    status: input.status,
    handlingAction: input.handlingAction,
    note: input.note,
  })

  return row
}

export interface ListComplaintsFilter {
  status?: DiscoveryComplaint['status']
  content_id?: string
  page?: number
  limit?: number
}

export async function listComplaints(
  env: Env,
  filter: ListComplaintsFilter,
): Promise<{ items: DiscoveryComplaint[]; total: number; page: number; limit: number }> {
  const db = createDb(env)
  const page = Math.max(1, filter.page ?? 1)
  const limit = Math.min(100, Math.max(1, filter.limit ?? 20))
  const offset = (page - 1) * limit

  const conditions: any[] = []
  if (filter.status) conditions.push(eq(dc.status, filter.status))
  if (filter.content_id) conditions.push(eq(dc.contentId, filter.content_id))

  const where = conditions.length > 0 ? and(...conditions) : undefined
  const all = await db.select().from(dc).where(where).orderBy(desc(dc.createdAt))
  const items = all.slice(offset, offset + limit)

  return { items, total: all.length, page, limit }
}

export async function getComplaint(env: Env, id: string): Promise<DiscoveryComplaint> {
  const db = createDb(env)
  const [row] = await db.select().from(dc).where(eq(dc.id, id))
  if (!row) throw new DiscoveryServiceError(404, 'COMPLAINT_NOT_FOUND', 'Complaint not found')
  return row
}
