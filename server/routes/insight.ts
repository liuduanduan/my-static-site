/**
 * AI INSIGHT 1.0 — Public API Routes (Migration 0019+)
 * 挂载到 /api/insight
 * 权限：公开只读（所有端点仅返回 status=published 且 noindex!=1）
 */

import { Hono } from 'hono'
import type { Env, ContextVariables } from '../types/env'
import { errorResponse } from '../utils/http'
import { InsightServiceError } from '../services/insight/articles'
import {
  getHomeAggregate, getArticle as getArticleSvc, listArticles as listArticlesSvc,
  incrementViewCount,
} from '../services/insight/articles'
import { listCategories, getCategory } from '../services/insight/categories'
import { listTopics, getTopic } from '../services/insight/topics'
import { getAuthor as getAuthorSvc, listAuthors } from '../services/insight/authors'
import { listSources, getSource as getSourceSvc } from '../services/insight/sources'
import { listAllSlots } from '../services/insight/ads'

const insight = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

// 捕获 InsightServiceError 的便捷方法
function handleError(c: any, e: unknown) {
  if (e instanceof InsightServiceError) return errorResponse(c, e.status as any, e.code, e.message)
  return errorResponse(c, 500 as any, 'INTERNAL_ERROR', 'Internal error')
}

// ============ GET /api/insight/home?lang=zh-CN ============
insight.get('/home', async (c) => {
  const lang = (c.req.query('lang') || 'zh-CN') as 'zh-CN' | 'en'
  try {
    const data = await getHomeAggregate(c.env, lang)
    return c.json({ ok: true, data })
  } catch (e) {
    return handleError(c, e)
  }
})

// ============ GET /api/insight/articles ============
insight.get('/articles', async (c) => {
  const q = c.req.query()
  const page = Math.max(1, parseInt(q.page || '1'))
  const limit = Math.min(50, Math.max(1, parseInt(q.limit || '20')))
  try {
    const result = await listArticlesSvc(c.env, {
      lang: q.lang || undefined,
      categoryId: q.category || undefined,
      topicId: q.topic || undefined,
      q: q.q || undefined,
      page, limit,
      articleStatus: 'published',
    })
    return c.json({ ok: true, data: result })
  } catch (e) {
    return handleError(c, e)
  }
})

// ============ GET /api/insight/articles/:lang/:slug ============
insight.get('/articles/:lang/:slug', async (c) => {
  const lang = c.req.param('lang') as 'zh-CN' | 'en'
  const slug = c.req.param('slug')
  try {
    const article = await getArticleSvc(c.env, lang, slug)
    await incrementViewCount(c.env, article.id)
    return c.json({ ok: true, data: { article } })
  } catch (e) {
    return handleError(c, e)
  }
})

// ============ GET /api/insight/categories ============
insight.get('/categories', async (c) => {
  const result = await listCategories(c.env, true)
  return c.json({ ok: true, data: result })
})

// ============ GET /api/insight/categories/:slug ============
insight.get('/categories/:slug', async (c) => {
  const slug = c.req.param('slug')
  try {
    const result = await getCategory(c.env, slug)
    return c.json({ ok: true, data: result })
  } catch (e) {
    return handleError(c, e)
  }
})

// ============ GET /api/insight/topics ============
insight.get('/topics', async (c) => {
  const result = await listTopics(c.env)
  return c.json({ ok: true, data: result })
})

// ============ GET /api/insight/topics/:slug ============
insight.get('/topics/:slug', async (c) => {
  const slug = c.req.param('slug')
  try {
    const result = await getTopic(c.env, slug)
    return c.json({ ok: true, data: result })
  } catch (e) {
    return handleError(c, e)
  }
})

// ============ GET /api/insight/authors ============
insight.get('/authors', async (c) => {
  const result = await listAuthors(c.env, true)
  return c.json({ ok: true, data: result })
})

// ============ GET /api/insight/authors/:slug ============
insight.get('/authors/:slug', async (c) => {
  const slug = c.req.param('slug')
  try {
    const result = await getAuthorSvc(c.env, slug)
    return c.json({ ok: true, data: result })
  } catch (e) {
    return handleError(c, e)
  }
})

// ============ GET /api/insight/sources ============
insight.get('/sources', async (c) => {
  const result = await listSources(c.env)
  // 脱敏
  const masked = result.map((s: any) => ({ ...s, apiKeyEnv: s.apiKeyEnv ? '[REDACTED]' : null }))
  return c.json({ ok: true, data: masked })
})

// ============ GET /api/insight/sources/:id ============
insight.get('/sources/:id', async (c) => {
  const id = c.req.param('id')
  try {
    const result = await getSourceSvc(c.env, id)
    const masked = { ...result, apiKeyEnv: result.apiKeyEnv ? '[REDACTED]' : null }
    return c.json({ ok: true, data: masked })
  } catch (e) {
    return handleError(c, e)
  }
})

// ============ GET /api/insight/search ============
insight.get('/search', async (c) => {
  const q = c.req.query()
  const query = q.q || ''
  const page = Math.max(1, parseInt(q.page || '1'))
  const limit = Math.min(50, Math.max(1, parseInt(q.limit || '20')))
  if (!query.trim()) {
    return c.json({ ok: true, data: { items: [], total: 0, page, limit } })
  }
  try {
    const result = await listArticlesSvc(c.env, {
      lang: q.lang || undefined,
      q: query,
      page, limit,
      articleStatus: 'published',
    })
    return c.json({ ok: true, data: result })
  } catch (e) {
    return handleError(c, e)
  }
})

// ============ GET /api/insight/ad-slots ============
insight.get('/ad-slots', async (c) => {
  try {
    const result = await listAllSlots(c.env)
    return c.json({ ok: true, data: result })
  } catch (e) {
    return handleError(c, e)
  }
})

export { insight }
export default insight
