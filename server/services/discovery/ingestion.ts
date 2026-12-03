/**
 * SOLVE ONE — Discovery Ingestion Service (Migration 0017)
 */

import { and, desc, eq, or } from 'drizzle-orm'
import { createDb } from '../../db'
import { discoveryIngestion, discoverySources, type User } from '../../db/schema'
import type { Env } from '../../types/env'
import { audit } from '../../utils/audit'
import { DiscoveryServiceError } from './sources'

export interface CreateIngestionInput {
  sourceId: string
  params: Record<string, unknown>
  apiEndpoint?: string
  apiVersion?: string
}

export interface CompleteIngestionInput {
  itemsTotal?: number
  itemsCollected?: number
  itemsRejected?: number
  durationMs?: number
  cursorPosition?: string
  status?: 'completed' | 'partial'
}

export async function createIngestion(
  env: Env,
  input: CreateIngestionInput,
  actor: User | null,
) {
  const db = createDb(env)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()

  const [row] = await db.insert(discoveryIngestion).values({
    id,
    sourceId: input.sourceId,
    triggeredBy: actor?.id ?? null,
    triggeredAt: now,
    paramsJson: JSON.stringify(input.params),
    apiEndpoint: input.apiEndpoint ?? null,
    apiVersion: input.apiVersion ?? null,
    createdAt: now,
  }).returning()

  return row
}

export async function completeIngestion(
  env: Env,
  id: string,
  input: CompleteIngestionInput,
) {
  const db = createDb(env)
  const [row] = await db.update(discoveryIngestion).set({
    itemsTotal: input.itemsTotal ?? null,
    itemsCollected: input.itemsCollected ?? null,
    itemsRejected: input.itemsRejected ?? null,
    durationMs: input.durationMs ?? null,
    cursorPosition: input.cursorPosition ?? null,
    status: input.status ?? 'completed',
  }).where(eq(discoveryIngestion.id, id)).returning()
  if (!row) throw new DiscoveryServiceError(404, 'INGESTION_NOT_FOUND', 'Ingestion not found')
  return row
}

export async function failIngestion(
  env: Env,
  id: string,
  errorMessage: string,
  partialItemsCollected?: number,
) {
  const db = createDb(env)
  const [row] = await db.update(discoveryIngestion).set({
    status: partialItemsCollected !== undefined ? 'partial' : 'failed',
    errorMessage,
    itemsCollected: partialItemsCollected ?? null,
  }).where(eq(discoveryIngestion.id, id)).returning()
  if (!row) throw new DiscoveryServiceError(404, 'INGESTION_NOT_FOUND', 'Ingestion not found')
  return row
}

export async function listIngestions(
  env: Env,
  query: { source_id?: string; status?: string; page?: number; limit?: number },
) {
  const db = createDb(env)
  const offset = ((query.page ?? 1) - 1) * (query.limit ?? 20)

  const conditions: ReturnType<typeof and>[] = []
  if (query.source_id) conditions.push(eq(discoveryIngestion.sourceId, query.source_id))
  if (query.status) conditions.push(eq(discoveryIngestion.status, query.status as any))
  const where = conditions.length > 0 ? and(...conditions) : undefined

  const all = await db.select().from(discoveryIngestion)
    .where(where)
    .orderBy(desc(discoveryIngestion.triggeredAt))

  const page = all.slice(offset, offset + (query.limit ?? 20))

  const sourceIds = [...new Set(page.map((i) => i.sourceId))]
  const sources = sourceIds.length
    ? await db.select().from(discoverySources).where(
        or(...sourceIds.map((s) => eq(discoverySources.id, s))),
      )
    : []
  const sourceMap = new Map(sources.map((s) => [s.id, s]))

  return {
    items: page.map((ing) => ({
      ...ing,
      source: sourceMap.get(ing.sourceId),
    })),
    total: all.length,
    page: query.page ?? 1,
    limit: query.limit ?? 20,
  }
}

export async function getIngestion(env: Env, id: string) {
  const db = createDb(env)
  const [row] = await db.select().from(discoveryIngestion).where(eq(discoveryIngestion.id, id))
  if (!row) throw new DiscoveryServiceError(404, 'INGESTION_NOT_FOUND', 'Ingestion not found')
  return row
}

export async function retryIngestion(
  env: Env,
  id: string,
  actor: User,
) {
  const db = createDb(env)
  const existing = await getIngestion(env, id)

  await audit(db, actor.id, 'admin.discovery.ingestion_retry', 'discovery_ingestion', id, {
    sourceId: existing.sourceId,
    apiEndpoint: existing.apiEndpoint,
  })

  return {
    ingestionId: existing.id,
    sourceId: existing.sourceId,
    params: JSON.parse(existing.paramsJson),
    cursorPosition: existing.cursorPosition,
  }
}
