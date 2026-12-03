/**
 * AI INSIGHT 1.0 — Cron Routes
 * 挂载到 /api/cron
 * Worker Cron Trigger 入口：每 30 分钟触发所有 enabled 来源采集
 * 
 * 鉴权：X-Cron-Secret header（env.CRON_SECRET，Worker Secret 注入）
 */

import { Hono } from 'hono'
import type { Env, ContextVariables } from '../types/env'
import { insightSources } from '../db/schema'
import { createDb } from '../db'
import { eq } from 'drizzle-orm'
import { triggerDiscovery } from '../services/insight/sources'

const cron = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

// 鉴权
cron.use('*', async (c, next) => {
  const secret = c.env.CRON_SECRET || ''
  const header = c.req.header('x-cron-secret') || ''
  if (secret && header !== secret) {
    return c.json({ ok: false, error: 'Unauthorized' }, 401)
  }
  await next()
})

// POST /api/cron/discovery — 采集所有 enabled 来源
cron.post('/discovery', async (c) => {
  const db = createDb(c.env)
  const sources = await db
    .select()
    .from(insightSources)
    .where(eq(insightSources.enabled, 1))
  const results: Record<string, unknown>[] = []
  const MAX_SOURCES = 5

  for (const src of sources.slice(0, MAX_SOURCES)) {
    const start = Date.now()
    try {
      const r = await triggerDiscovery(c.env, src.id)
      const items = r.items || 0
      results.push({ source: src.slug, ok: true, items, ms: Date.now() - start })
    } catch (e) {
      results.push({
        source: src.slug,
        ok: false,
        error: e instanceof Error ? e.message : String(e),
        ms: Date.now() - start,
      })
    }
  }

  const success = results.filter(r => r.ok).length
  const totalNew = results.reduce((s, r: any) => s + (r.items || 0), 0)

  return c.json({
    ok: true,
    summary: `Collected ${success}/${sources.length} sources. ${totalNew} new items.`,
    results,
  })
})

// POST /api/cron/discovery/:slug
cron.post('/discovery/:slug', async (c) => {
  const slug = c.req.param('slug')
  const db = createDb(c.env)
  const src = await db
    .select()
    .from(insightSources)
    .where(eq(insightSources.slug, slug))
    .limit(1)
  if (!src[0]) return c.json({ ok: false, error: 'Source not found' }, 404)
  try {
    const r = await triggerDiscovery(c.env, src[0].id)
    return c.json({ ok: true, source: slug, result: r })
  } catch (e) {
    return c.json({ ok: false, source: slug, error: e instanceof Error ? e.message : String(e) }, 500)
  }
})

export { cron }
export default cron
