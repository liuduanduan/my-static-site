/**
 * SOLVE ONE — Discovery Licenses Service (Discovery 1.0)
 */

import { desc, eq } from 'drizzle-orm'
import { createDb } from '../../db'
import {
  discoveryContents as dc,
  discoveryLicenses as dl,
  type DiscoveryLicense,
  type User,
} from '../../db/schema'
import type { Env } from '../../types/env'
import { audit } from '../../utils/audit'
import { DiscoveryServiceError } from './sources'

export interface RecordLicenseInput {
  contentId: string
  proofType: DiscoveryLicense['proofType']
  proofUrl?: string | null
  proofText?: string | null
  expiresAt?: string | null
  notes?: string | null
}

export async function recordLicenseProof(
  env: Env,
  input: RecordLicenseInput,
  actor: User | null = null,
): Promise<DiscoveryLicense> {
  const db = createDb(env)

  const [content] = await db.select().from(dc).where(eq(dc.id, input.contentId))
  if (!content) {
    throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')
  }

  const [row] = await db.insert(dl).values({
    id: crypto.randomUUID(),
    contentId: input.contentId,
    proofType: input.proofType,
    proofUrl: input.proofUrl ?? null,
    proofText: input.proofText ?? null,
    verifiedBy: null,
    verifiedAt: null,
    expiresAt: input.expiresAt ?? null,
    notes: input.notes ?? null,
    createdAt: new Date().toISOString(),
  }).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'LICENSE_INSERT_FAILED', 'Failed to insert license proof')
  }

  await audit(db, actor?.id ?? null, 'admin.discovery.license_recorded', 'discovery_content', input.contentId, {
    proofType: input.proofType,
  })

  return row
}

export async function listLicenses(
  env: Env,
  contentId: string,
): Promise<DiscoveryLicense[]> {
  const db = createDb(env)
  return await db.select().from(dl)
    .where(eq(dl.contentId, contentId))
    .orderBy(desc(dl.verifiedAt))
}

export async function verifyLicense(
  env: Env,
  contentId: string,
  actor: User | null = null,
): Promise<DiscoveryLicense> {
  const db = createDb(env)
  const [content] = await db.select().from(dc).where(eq(dc.id, contentId))
  if (!content) throw new DiscoveryServiceError(404, 'CONTENT_NOT_FOUND', 'Discovery content not found')

  // 取最新一条未验证的 license
  const candidates = await db.select().from(dl)
    .where(eq(dl.contentId, contentId))
    .orderBy(desc(dl.createdAt))
    .limit(1)
  if (!candidates.length) {
    throw new DiscoveryServiceError(400, 'NO_LICENSE_PROOF', 'No license proof recorded for this content')
  }

  const now = new Date().toISOString()
  const licenseId = candidates[0].id
  const [row] = await db.update(dl).set({
    verifiedAt: now,
    verifiedBy: actor?.id ?? null,
  }).where(eq(dl.id, licenseId)).returning()

  if (!row) {
    throw new DiscoveryServiceError(500, 'LICENSE_VERIFY_FAILED', 'Failed to verify license')
  }

  await audit(db, actor?.id ?? null, 'admin.discovery.license_verified', 'discovery_content', contentId, {
    licenseId,
  })

  return row
}

export async function getLicense(env: Env, id: string): Promise<DiscoveryLicense> {
  const db = createDb(env)
  const [row] = await db.select().from(dl).where(eq(dl.id, id))
  if (!row) throw new DiscoveryServiceError(404, 'LICENSE_NOT_FOUND', 'License not found')
  return row
}
