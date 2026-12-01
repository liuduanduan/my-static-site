/**
 * SOLVE ONE — Cloudflare Workers 入口
 * 基于 Hono + Drizzle + D1
 */

import { Hono } from 'hono'
import { logger } from 'hono/logger'
import { secureHeaders } from 'hono/secure-headers'
import { localeMiddleware } from './middleware/locale'
import { optionalAuth } from './middleware/auth'
import healthRoute from './routes/health'
import authRoute from './routes/auth'
import adminRoute from './routes/admin'
import problemsRoute from './routes/problems'
import solutionsRoute, { problemSolutionsRoute } from './routes/solutions'
import commentsRoute from './routes/comments'
import verificationsRoute from './routes/verifications'
import usersRoute from './routes/users'
import meRoute from './routes/me'
import notificationsRoute from './routes/notifications'
import reportsRoute from './routes/reports'
import bookmarksRoute from './routes/bookmarks'
import contributionsRoute from './routes/contributions'
import uploadsRoute from './routes/uploads'
import aiRoute from './routes/ai'
import configRoute from './routes/config'
import seoRoute from './routes/seo'
import homeRoute from './routes/home'
import { PasswordConfigError } from './auth/password'
import type { Env, ContextVariables } from './types/env'

const app = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

// ============ 全局中间件 ============
app.use('*', logger())
app.use('*', secureHeaders())
app.use('*', async (c, next) => {
  c.set('requestId', crypto.randomUUID())
  await next()
})
app.use('*', localeMiddleware)

// 同源部署不启用反射型 CORS；Session Cookie 仅发送给同源请求。
app.use('/api/*', optionalAuth)

// ============ API 路由 ============
app.route('/api/health', healthRoute)
app.route('/api/config', configRoute)
app.route('/api/home', homeRoute)
app.route('/api/auth', authRoute)
app.route('/api/admin', adminRoute)
app.route('/api/users', usersRoute)
app.route('/api/me', meRoute)
app.route('/api/notifications', notificationsRoute)
app.route('/api/reports', reportsRoute)
app.route('/api/bookmarks', bookmarksRoute)
app.route('/api/contributions', contributionsRoute)
app.route('/api/uploads', uploadsRoute)
app.route('/api/ai', aiRoute)
app.route('/api/problems', problemsRoute)
app.route('/api/problems', problemSolutionsRoute)
app.route('/api/solutions', solutionsRoute)
app.route('/api/comments', commentsRoute)
app.route('/api/verifications', verificationsRoute)

// ============ SEO（根路径，不属于 /api） ============
app.route('/', seoRoute)

app.get('/api', (c) =>
  c.json({
    service: 'SOLVE ONE API',
    stage: 10,
    endpoints: [
      '/api/health', '/api/config', '/api/home',
      '/api/auth/register', '/api/auth/login', '/api/auth/logout', '/api/auth/me',
      '/api/auth/sessions', '/api/auth/verify-email', '/api/auth/resend-verification',
      '/api/auth/forgot-password', '/api/auth/reset-password',
      '/api/problems', '/api/problems/mine', '/api/problems/meta', '/api/problems/:id',
      '/api/problems/:id/comments', '/api/problems/:id/solutions',
      '/api/solutions/:id', '/api/solutions/:id/accept', '/api/solutions/:id/vote',
      '/api/solutions/:id/comments', '/api/solutions/:id/verifications',
      '/api/comments/:id', '/api/verifications/:id/review',
      '/api/users/:username', '/api/me/profile', '/api/me/password', '/api/me/security',
      '/api/me/deletion-request', '/api/me/contributions', '/api/me/contributions/events',
      '/api/contributions/leaderboard',
      '/api/notifications', '/api/notifications/count',
      '/api/reports', '/api/reports/mine',
      '/api/bookmarks/problems', '/api/bookmarks/solutions',
      '/api/uploads', '/api/uploads/:id/file',
      '/api/ai/status', '/api/ai/analyze', '/api/ai/similar',
      '/api/ai/summarize-solutions', '/api/ai/assist-solution', '/api/ai/translate',
      '/api/admin/dashboard', '/api/admin/users', '/api/admin/content',
      '/api/admin/reports', '/api/admin/categories', '/api/admin/tags',
      '/api/admin/deletion-requests',
      '/sitemap.xml', '/robots.txt',
    ],
  }),
)

// 404 for unknown /api routes
app.notFound(async (c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({
      error: { code: 'NOT_FOUND', message: 'API endpoint not found' },
      requestId: c.get('requestId'),
    }, 404)
  }
  // 非 API 路径 fallback 到静态资源（SPA 深层链接）。
  // ASSETS.fetch 返回的响应头不可变，需复制为可写 Response，否则 secureHeaders 会抛错。
  const asset = await c.env.ASSETS.fetch(c.req.raw)
  return new Response(asset.body, {
    status: asset.status,
    statusText: asset.statusText,
    headers: new Headers(asset.headers),
  })
})

// 结构化错误日志：仅记录请求元信息与错误摘要，绝不记录 Cookie、Token 或请求正文。
app.onError((err, c) => {
  console.error(JSON.stringify({
    level: 'error',
    service: 'solve-one',
    requestId: c.get('requestId'),
    method: c.req.method,
    path: c.req.path,
    message: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack?.split('\n').slice(0, 4).join(' | ') : undefined,
    at: new Date().toISOString(),
  }))
  if (err instanceof PasswordConfigError) {
    return c.json({ error: { code: 'SERVER_MISCONFIGURED', message: 'Password pepper is not configured' }, requestId: c.get('requestId') }, 503)
  }
  return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Internal Server Error' }, requestId: c.get('requestId') }, 500)
})

export default app
