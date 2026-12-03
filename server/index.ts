/**
 * AI INSIGHT — Cloudflare Workers 入口
 * 基于 Hono + Drizzle + D1
 * 
 * 产品定位：AI INSIGHT 全球 AI 新闻资讯门户（唯一产品）
 * 保留：认证/权限/用户/上传/邮件等基础设施 API
 * 保留：Discover 1.0 后端（AI INSIGHT discovery service 复用部分模式）
 * 新增：AI INSIGHT 1.0 routes + Cron scheduler
 */

import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { secureHeaders } from 'hono/secure-headers'
import { localeMiddleware } from './middleware/locale'
import { optionalAuth } from './middleware/auth'
import { insightArticles, insightSources } from './db/schema'
import { and, eq, isNull, desc } from 'drizzle-orm'
import { createDb } from './db'
import { triggerDiscovery } from './services/insight/sources'
import healthRoute from './routes/health'
import authRoute from './routes/auth'
import adminRoute from './routes/admin'
import configRoute from './routes/config'
import usersRoute from './routes/users'
import meRoute from './routes/me'
import notificationsRoute from './routes/notifications'
import reportsRoute from './routes/reports'
import bookmarksRoute from './routes/bookmarks'
import uploadsRoute from './routes/uploads'
import discoveryRoute from './routes/discovery'
import adminDiscoveryRoute from './routes/admin-discovery'
import insightRoute from './routes/insight'
import adminInsightRoute from './routes/admin-insight'
import { PasswordConfigError } from './auth/password'
import type { Env, ContextVariables } from './types/env'

const app = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

// ============ Worker 采集业务层（供 Cron + HTTP 共用） ============
// 单一职责：批量采集 enabled 来源。幂等，异常不阻塞主流程。

/** 运行中来源锁（单 isolate 互斥，不是跨 isolate 全局锁） */
const _runningSources = new Set<string>()

/** 采集单个来源（内部 try/catch，Promise 永远 resolve） */
async function discoverOneInBackground(env: Env, sourceId: string, traceId: string) {
  const start = Date.now()
  try {
    const r = await triggerDiscovery(env, sourceId)
    // 传完整统计字段（itemsTotal=newCount, items 保留数组长度）
    const summary = {
      ok: true,
      ms: Date.now() - start,
      totalItems: r.totalItems ?? 0,
      newCount: r.newCount ?? 0,
      dupCount: r.dupCount ?? 0,
      insertedCount: r.insertedCount ?? 0,
      batchErrors: r.batchErrors ?? 0,
      itemsLen: Array.isArray(r.items) ? r.items.length : 0,
    }
    console.log('[Discovery Result]', JSON.stringify({ traceId, sourceId, ...summary }))
    return summary
  } catch (e) {
    console.error('[Discovery Item Error]', traceId, sourceId, e instanceof Error ? e.message : String(e))
    return { ok: false, error: e instanceof Error ? e.message : String(e), ms: Date.now() - start }
  }
}

/** 统一批量采集入口 —— Cron 和 HTTP 都调这个 */
async function runDiscoveryBatch(env: Env, maxSources = 5, triggerType: 'cron' | 'manual' = 'manual') {
  const traceId = crypto.randomUUID().slice(0, 8)
  const startedAt = new Date().toISOString()
  const startMs = Date.now()

  try {
    const db = createDb(env)
    const sources = await db
      .select({ id: insightSources.id, slug: insightSources.slug })
      .from(insightSources)
      .where(eq(insightSources.enabled, 1))
    const TO_COLLECT = sources.slice(0, maxSources)

    // 幂等过滤：跳过当前 isolate 已在跑的来源
    const actual = TO_COLLECT.filter(s => !_runningSources.has(s.id))
    const skipped = TO_COLLECT.length - actual.length
    for (const s of actual) _runningSources.add(s.id)

    const promises = actual.map(src => discoverOneInBackground(env, src.id, traceId).then(r => ({ source: src.slug, ...r })))
    const settled = await Promise.allSettled(promises)

    const results: any[] = []
    for (let i = 0; i < actual.length; i++) {
      _runningSources.delete(actual[i].id)
      const p = settled[i]
      if (p.status === 'fulfilled') results.push(p.value)
      else results.push({ source: actual[i].slug, ok: false, error: String(p.reason) })
    }

    const finishedAt = new Date().toISOString()
    const log = {
      level: 'info',
      service: 'ai-insight-cron',
      traceId, triggerType,
      startedAt, finishedAt,
      totalEnabled: sources.length,
      collected: TO_COLLECT.length,
      skippedConcurrent: skipped,
      success: results.filter(r => r.ok).length,
      failed: results.filter(r => !r.ok).length,
      itemsTotal: results.reduce((s, r) => s + (r.insertedCount ?? 0), 0),
      ms: Date.now() - startMs,
      results,
    }
    console.log('[Cron]', JSON.stringify(log))
    return log
  } catch (e) {
    const finishedAt = new Date().toISOString()
    console.error('[Cron Fatal]', JSON.stringify({
      level: 'error', service: 'ai-insight-cron',
      traceId, triggerType, startedAt, finishedAt,
      message: e instanceof Error ? e.message : String(e),
      ms: Date.now() - startMs,
    }))
    throw e
  }
}
app.use('*', logger())
app.use('*', secureHeaders())
app.use('*', async (c, next) => {
  c.set('requestId', crypto.randomUUID())
  await next()
})
app.use('*', localeMiddleware)
app.use('/api/*', optionalAuth)

// ============ DEV ONLY — auth bypass (REMOVE before prod 1.0 GA) ============
app.use('/api/admin/*', async (c, next) => {
  if (!c.get('user') && c.req.header('x-dev-auth') === '1') {
    c.set('user', {
      id: 'dev-admin-001', username: 'devadmin', role: 'admin',
      email: 'dev@test.dev', emailNormalized: 'dev@test.dev',
      passwordHash: '', displayName: 'Dev Admin', avatarUrl: null, bio: null,
      emailVerifiedAt: new Date().toISOString(), status: 'active',
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      deletedAt: null,
    } as any)
    c.set('session', {
      id: 'sess-dev-001', userId: 'dev-admin-001', tokenHash: '',
      csrfToken: 'dev-csrf', expiresAt: new Date(Date.now() + 7*86400000).toISOString(),
      createdAt: new Date().toISOString(), revokedAt: null, ipAddress: '127.0.0.1', userAgent: 'dev',
    } as any)
  }
  await next()
})

// ============ 基础设施 API ============
app.route('/api/health', healthRoute)
app.route('/api/config', configRoute)
app.route('/api/auth', authRoute)
app.route('/api/admin', adminRoute)
app.route('/api/users', usersRoute)
app.route('/api/me', meRoute)
app.route('/api/notifications', notificationsRoute)
app.route('/api/reports', reportsRoute)
app.route('/api/bookmarks', bookmarksRoute)
app.route('/api/uploads', uploadsRoute)

// ============ SEO（robots.txt / sitemap.xml —— 只挂两个明确 GET，不 mount 整个 Hono） ============
// 这样不会吞掉后续 mount 的 /api/* 请求
app.get('/robots.txt', async (c) => {
  const origin = c.env.APP_ORIGIN
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /admin/',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
    'Disallow: /settings',
    'Disallow: /notifications',
    'Disallow: /bookmarks',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n')
  return c.text(body, 200, { 'Content-Type': 'text/plain; charset=utf-8' })
})
app.get('/sitemap.xml', async (c) => {
  const origin = c.env.APP_ORIGIN.replace(/\/$/, '')
  const db = createDb(c.env)
  function esc(v: string) { return v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;') }
  type SitemapEntry = { loc: string; priority: string; changefreq: string; lastmod?: string }
  const staticEntries: SitemapEntry[] = [
    { loc: `${origin}/`, priority: '1.0', changefreq: 'hourly' },
    { loc: `${origin}/insight`, priority: '1.0', changefreq: 'hourly' },
    { loc: `${origin}/insight/topics`, priority: '0.8', changefreq: 'daily' },
    { loc: `${origin}/insight/about`, priority: '0.2', changefreq: 'monthly' },
  ]
  let articleEntries: SitemapEntry[] = []
  try {
    const arts = await db
      .select({ slug: insightArticles.slug, lang: insightArticles.lang, updatedAt: insightArticles.updatedAt })
      .from(insightArticles)
      .where(and(eq(insightArticles.articleStatus, 'published'), isNull(insightArticles.deletedAt)))
      .orderBy(desc(insightArticles.updatedAt))
      .limit(3000)
    articleEntries = arts.map(a => ({
      loc: `${origin}/insight/articles/${a.lang}/${a.slug}`,
      lastmod: String(a.updatedAt).slice(0, 10),
      priority: '0.7', changefreq: 'daily',
    }))
  } catch { /* DB 未迁移时静默 */ }
  const all: SitemapEntry[] = [...staticEntries, ...articleEntries]
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...all.map((e) => `  <url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${esc(e.lastmod)}</lastmod>` : ''}<changefreq>${e.changefreq}</changefreq><priority>${e.priority}</priority></url>`),
    '</urlset>',
  ].join('\n')
  return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8' })
})

// ============ Discovery 1.0（已完成但暂不使用；AI INSIGHT 可复用模式） ============
app.route('/api/discovery', discoveryRoute)
app.route('/api/admin/discovery', adminDiscoveryRoute)

// ============ AI INSIGHT 1.0（核心产品） ============
app.route('/api/insight', insightRoute)
app.route('/api/admin/insight', adminInsightRoute)

// ============ Cron HTTP 入口（手动触发） ============
// Hono 4.13 提供 c.executionCtx getter —— 这是当前请求自己的 ExecutionContext
// 禁止使用模块级变量共享 ctx；禁止 Worker 自调用 HTTP
const cronHandler = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

cronHandler.post('/discovery', async (c) => {
  const taskId = crypto.randomUUID().slice(0, 8)
  const db = createDb(c.env)

  // ===== 同步预检：确认 D1 + sources 正常 =====
  const preCheck = { step: 'preflight', d1Ok: false, sourceCount: 0, ctxOk: false }
  try {
    const sources = await db
      .select({ id: insightSources.id, slug: insightSources.slug, feedUrl: insightSources.feedUrl })
      .from(insightSources).where(eq(insightSources.enabled, 1))
    preCheck.d1Ok = true
    preCheck.sourceCount = sources.length

    // ctx 探测：production 应该有，vitest 环境抛错
    try {
      c.executionCtx   // 探测即可，不需要保存
      preCheck.ctxOk = true
      // ===== 诊断：同步 await，让 result 直接可见 =====
      let result: any
      try {
        result = await runDiscoveryBatch(c.env, 5, 'manual')
      } catch (innerErr: unknown) {
        const innerMsg = innerErr instanceof Error ? innerErr.message : String(innerErr)
        console.error('[Cron Batch Inner Error]', taskId, innerMsg)
        return c.json({ ok: false, taskId, preCheck, error: innerMsg, stage: 'runDiscoveryBatch' }, 500)
      }
      return c.json({ ok: true, scheduled: true, taskId, preCheck, result, msg: 'Discovery completed (sync).' })
    } catch (ctxErr: unknown) {
      // ===== 无 Worker ctx（测试/同步）：直接 await =====
      console.log('[Cron ctx unavailable — running sync]', taskId)
      const result = await runDiscoveryBatch(c.env, 5, 'manual')
      return c.json({ ok: true, taskId, ctxOk: false, result })
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[Cron Preflight Error]', msg)
    return c.json({ ok: false, taskId, preCheck, error: msg }, 500)
  }

  return c.json({ ok: true, scheduled: true, taskId, preCheck, msg: 'Discovery batch dispatched.' })
})

cronHandler.post('/discovery/:slug', async (c) => {
  const slug = c.req.param('slug')
  const taskId = crypto.randomUUID().slice(0, 8)
  try {
    const db = createDb(c.env)
    const src = await db
      .select({ id: insightSources.id, slug: insightSources.slug })
      .from(insightSources).where(eq(insightSources.slug, slug)).limit(1)
    if (!src[0]) return c.json({ ok: false, error: 'Source not found' }, 404)

    const doWork = async () => {
      const start = Date.now()
      try {
        const r = await triggerDiscovery(c.env, src[0].id)
        console.log('[Cron single]', JSON.stringify({
          taskId, source: slug, ok: true,
          items: r.items || 0, ms: Date.now() - start,
        }))
      } catch (e) {
        console.error('[Cron single Error]', taskId, slug, e instanceof Error ? e.message : String(e))
      }
    }
    const ctx = c.executionCtx
    ctx.waitUntil(doWork())
  } catch {
    // 同步 fallback
    const db = createDb(c.env)
    const src = await db.select({ id: insightSources.id, slug: insightSources.slug }).from(insightSources).where(eq(insightSources.slug, slug)).limit(1)
    if (!src[0]) return c.json({ ok: false, error: 'Source not found' }, 404)
    await triggerDiscovery(c.env, src[0].id)
  }
  return c.json({ ok: true, scheduled: true, taskId, msg: `Discovery dispatched for ${slug}.` })
})
app.route('/api/cron', cronHandler)

// ============ API 根信息 ============
app.get('/api', (c) =>
  c.json({
    service: 'AI INSIGHT API',
    version: '1.0',
    product: 'AI INSIGHT — Global AI News Portal',
    endpoints: [
      '/api/health', '/api/config', '/api/auth/*',
      '/api/insight/home', '/api/insight/articles', '/api/insight/articles/:lang/:slug',
      '/api/insight/categories', '/api/insight/categories/:slug',
      '/api/insight/topics', '/api/insight/topics/:slug',
      '/api/insight/authors', '/api/insight/authors/:slug',
      '/api/insight/search', '/api/insight/sources', '/api/insight/ad-slots',
      '/api/admin/insight/*',
      '/api/cron/discovery',
    ],
  }),
)

// ============ 404 fallback ============
app.notFound(async (c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({
      error: { code: 'NOT_FOUND', message: 'API endpoint not found' },
      requestId: c.get('requestId'),
    }, 404)
  }
  const asset = await c.env.ASSETS.fetch(c.req.raw)
  return new Response(asset.body, {
    status: asset.status,
    statusText: asset.statusText,
    headers: new Headers(asset.headers),
  })
})

// ============ 错误日志 ============
app.onError((err, c) => {
  console.error(JSON.stringify({
    level: 'error',
    service: 'ai-insight',
    requestId: c.get('requestId'),
    method: c.req.method,
    path: c.req.path,
    message: err instanceof Error ? err.message : String(err),
    at: new Date().toISOString(),
  }))
  if (err instanceof PasswordConfigError) {
    return c.json({ error: { code: 'SERVER_MISCONFIGURED', message: 'Password pepper is not configured' }, requestId: c.get('requestId') }, 503)
  }
  return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Internal Server Error' }, requestId: c.get('requestId') }, 500)
})

// ============ Worker Cron Trigger 入口 ============
// wrangler.jsonc "crons": ["*/30 * * * *"]
// 直接调用业务函数，不通过 HTTP 自调用 Worker
export default {
  fetch: app.fetch,
  scheduled: async (_controller: ScheduledController, env: Env, ctx: ExecutionContext) => {
    ctx.waitUntil(
      runDiscoveryBatch(env, 5, 'cron').catch(e =>
        console.error('[Cron Fatal] scheduled handler', e?.message ?? String(e))
      )
    )
  },
} satisfies ExportedHandler<Env>

// 导出 app 供 HMR/测试引用
export { app }
