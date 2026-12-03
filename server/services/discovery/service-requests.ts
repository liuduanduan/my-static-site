/**
 * SOLVE ONE — Discovery Service Requests Service (Discovery 1.0)
 */

import { and, desc, eq } from 'drizzle-orm'
import { createDb } from '../../db'
import {
  discoveryContents as dc,
  discoveryServiceRequests as dsr,
  type DiscoveryServiceRequest,
} from '../../db/schema'
import type { Env } from '../../types/env'
import { audit } from '../../utils/audit'
import { DiscoveryServiceError } from './sources'

export interface CreateServiceRequestInput {
  contentId: string
  userId: string | null
  serviceType: DiscoveryServiceRequest['serviceType']
  description: string
  contact?: string | null
}

export async function createServiceRequest(
  env: Env,
  input: CreateServiceRequestInput,
): Promise<DiscoveryServiceRequest> {
  const db = createDb(env)

  const [content] = await db.select().from(dc).where(eq(dc.id, input.contentId))
  if (!content) {
    throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')
  }

  const [row] = await db.insert(dsr).values({
    id: crypto.randomUUID(),
    contentId: input.contentId,
    userId: input.userId ?? null,
    serviceType: input.serviceType,
    description: input.description,
    contact: input.contact ?? null,
    status: 'new',
    handlerId: null,
    handledAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'SERVICE_REQUEST_INSERT_FAILED', 'Failed to create service request')
  }
  return row
}

export interface HandleServiceRequestInput {
  status: DiscoveryServiceRequest['status']
  note?: string | null
}

export async function handleServiceRequest(
  env: Env,
  id: string,
  handlerId: string,
  input: HandleServiceRequestInput,
): Promise<DiscoveryServiceRequest> {
  const db = createDb(env)
  const now = new Date().toISOString()

  const [existing] = await db.select().from(dsr).where(eq(dsr.id, id))
  if (!existing) throw new DiscoveryServiceError(404, 'SERVICE_REQUEST_NOT_FOUND', 'Service request not found')
  void existing

  const [row] = await db.update(dsr).set({
    status: input.status,
    handlerId,
    handledAt: now,
    updatedAt: now,
  }).where(eq(dsr.id, id)).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'SERVICE_REQUEST_UPDATE_FAILED', 'Failed to handle service request')
  }

  await audit(db, handlerId, 'admin.discovery.service_request_handled', 'discovery_service_request', id, {
    status: input.status,
    note: input.note,
  })

  return row
}

export interface ListServiceRequestsFilter {
  status?: DiscoveryServiceRequest['status']
  content_id?: string
  page?: number
  limit?: number
}

export async function listServiceRequests(
  env: Env,
  filter: ListServiceRequestsFilter,
): Promise<{ items: DiscoveryServiceRequest[]; total: number; page: number; limit: number }> {
  const db = createDb(env)
  const page = Math.max(1, filter.page ?? 1)
  const limit = Math.min(100, Math.max(1, filter.limit ?? 20))
  const offset = (page - 1) * limit

  const conditions: any[] = []
  if (filter.status) conditions.push(eq(dsr.status, filter.status))
  if (filter.content_id) conditions.push(eq(dsr.contentId, filter.content_id))

  const where = conditions.length > 0 ? and(...conditions) : undefined
  const all = await db.select().from(dsr).where(where).orderBy(desc(dsr.createdAt))
  const items = all.slice(offset, offset + limit)

  return { items, total: all.length, page, limit }
}

export async function getServiceRequest(env: Env, id: string): Promise<DiscoveryServiceRequest> {
  const db = createDb(env)
  const [row] = await db.select().from(dsr).where(eq(dsr.id, id))
  if (!row) throw new DiscoveryServiceError(404, 'SERVICE_REQUEST_NOT_FOUND', 'Service request not found')
  return row
}
