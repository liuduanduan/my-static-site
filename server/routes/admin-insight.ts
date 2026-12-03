/**
 * AI INSIGHT 1.0 — Admin API Routes (Migration 0019+)
 * 挂载到 /api/admin/insight
 * 所有写操作：requireRole('admin') + csrfProtect
 * 读操作：requireRole('admin', 'moderator')
 */

import { Hono } from 'hono'
import { requireRole, csrfProtect } from '../middleware/auth'
import { errorResponse } from '../utils/http'
import { InsightServiceError } from '../services/insight/articles'
import {
  createArticle, getArticleById, listArticles, updateArticle, changeStatus,
  publishArticle, withdrawArticle, restoreArticle,
  toggleFeatured, toggleBreaking,
} from '../services/insight/articles'
import {
  listCategories, createCategory, updateCategory, toggleCategory,
} from '../services/insight/categories'
import {
  listAuthors, createAuthor, updateAuthor, toggleAuthor,
} from '../services/insight/authors'
import {
  listTags, createTag, updateTag, deleteTag,
} from '../services/insight/tags'
import {
  listTopics, createTopic, updateTopic, toggleTopic,
} from '../services/insight/topics'
import {
  listSources, createSource, updateSource, toggleSource,
  deleteSource, triggerDiscovery,
} from '../services/insight/sources'
import {
  listDiscoveryItems, promoteToArticle, markDuplicate, retryItem,
} from '../services/insight/discovery'
import {
  listProviders, createProvider, updateProvider, deleteProvider,
  processWithAI, confirmAIOutput,
} from '../services/insight/ai-provider'
import {
  listAllSlots, createSlot, updateSlot, deleteSlot,
} from '../services/insight/ads'
import {
  getDailyStats, getSiteOverview,
} from '../services/insight/analytics'
import {
  submitReview, listReviews, pendingReviewCount,
} from '../services/insight/editorial-review'
import { listRevisions } from '../services/insight/revisions'

const adminInsight = new Hono()

function getError(c: any, e: unknown) {
  if (e instanceof InsightServiceError) return errorResponse(c, e.status as any, e.code, e.message)
  return errorResponse(c, 500 as any, 'INTERNAL_ERROR', e instanceof Error ? e.message : 'Internal error')
}

function mustUser(c: any) {
  const u = c.get('user')
  if (!u) throw new InsightServiceError(401, 'UNAUTHORIZED', 'Not authenticated')
  return u
}

// ============ Stats ============
adminInsight.get('/stats/overview', requireRole('admin', 'moderator'), async (c) => {
  try { return c.json({ ok: true, data: await getSiteOverview(c.env) }) } catch (e) { return getError(c, e) }
})

adminInsight.get('/stats/daily', requireRole('admin', 'moderator'), async (c) => {
  const days = Math.min(30, parseInt(c.req.query('days') || '7'))
  try { return c.json({ ok: true, data: await getDailyStats(c.env, { days }) }) } catch (e) { return getError(c, e) }
})

// ============ Articles ============
adminInsight.get('/articles', requireRole('admin', 'moderator'), async (c) => {
  const q = c.req.query()
  const filter: any = { page: Math.max(1, parseInt(q.page || '1')), limit: Math.min(50, parseInt(q.limit || '20')) }
  if (q.lang) filter.lang = q.lang
  if (q.status) filter.articleStatus = q.status
  if (q.category) filter.categoryId = q.category
  if (q.topic) filter.topicId = q.topic
  if (q.q) filter.q = q.q
  try { return c.json({ ok: true, data: await listArticles(c.env, filter) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/articles', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await createArticle(c.env, body, mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.get('/articles/:id', requireRole('admin', 'moderator'), async (c) => {
  try { return c.json({ ok: true, data: await getArticleById(c.env, c.req.param('id')) }) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/articles/:id', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await updateArticle(c.env, c.req.param('id'), body, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/articles/:id/status', requireRole('admin'), csrfProtect, async (c) => {
  const { toStatus, note } = await c.req.json()
  try { return c.json({ ok: true, data: await changeStatus(c.env, c.req.param('id'), toStatus, mustUser(c), note) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/articles/:id/publish', requireRole('admin'), csrfProtect, async (c) => {
  try { return c.json({ ok: true, data: await publishArticle(c.env, c.req.param('id'), mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/articles/:id/withdraw', requireRole('admin'), csrfProtect, async (c) => {
  const { reason } = await c.req.json().catch(() => ({}))
  try { return c.json({ ok: true, data: await withdrawArticle(c.env, c.req.param('id'), mustUser(c), reason) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/articles/:id/restore', requireRole('admin'), csrfProtect, async (c) => {
  try { return c.json({ ok: true, data: await restoreArticle(c.env, c.req.param('id'), mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/articles/:id/featured', requireRole('admin'), csrfProtect, async (c) => {
  const { isFeatured } = await c.req.json()
  try { return c.json({ ok: true, data: await toggleFeatured(c.env, c.req.param('id'), !!isFeatured, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/articles/:id/breaking', requireRole('admin'), csrfProtect, async (c) => {
  const { isBreaking } = await c.req.json()
  try { return c.json({ ok: true, data: await toggleBreaking(c.env, c.req.param('id'), !!isBreaking, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.get('/articles/:id/revisions', requireRole('admin', 'moderator'), async (c) => {
  try { return c.json({ ok: true, data: await listRevisions(c.env, c.req.param('id')) }) } catch (e) { return getError(c, e) }
})

// ============ Categories ============
adminInsight.get('/categories', requireRole('admin', 'moderator'), async (c) => {
  const inc = c.req.query('include_inactive') === '1'
  return c.json({ ok: true, data: await listCategories(c.env, inc) })
})

adminInsight.post('/categories', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await createCategory(c.env, body, mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/categories/:id', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await updateCategory(c.env, c.req.param('id'), body, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/categories/:id/toggle', requireRole('admin'), csrfProtect, async (c) => {
  const { enabled } = await c.req.json()
  try { return c.json({ ok: true, data: await toggleCategory(c.env, c.req.param('id'), !!enabled, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

// ============ Tags ============
adminInsight.get('/tags', requireRole('admin', 'moderator'), async (c) => {
  return c.json({ ok: true, data: await listTags(c.env) })
})

adminInsight.post('/tags', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await createTag(c.env, body, mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/tags/:id', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await updateTag(c.env, c.req.param('id'), body, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.delete('/tags/:id', requireRole('admin'), csrfProtect, async (c) => {
  try { await deleteTag(c.env, c.req.param('id'), mustUser(c)); return c.json({ ok: true }) } catch (e) { return getError(c, e) }
})

// ============ Topics ============
adminInsight.get('/topics', requireRole('admin', 'moderator'), async (c) => {
  return c.json({ ok: true, data: await listTopics(c.env) })
})

adminInsight.post('/topics', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await createTopic(c.env, body, mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/topics/:id', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await updateTopic(c.env, c.req.param('id'), body, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/topics/:id/toggle', requireRole('admin'), csrfProtect, async (c) => {
  const { enabled } = await c.req.json()
  try { return c.json({ ok: true, data: await toggleTopic(c.env, c.req.param('id'), !!enabled, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

// ============ Authors ============
adminInsight.get('/authors', requireRole('admin', 'moderator'), async (c) => {
  const inc = c.req.query('include_inactive') === '1'
  return c.json({ ok: true, data: await listAuthors(c.env, inc) })
})

adminInsight.post('/authors', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await createAuthor(c.env, body, mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/authors/:id', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await updateAuthor(c.env, c.req.param('id'), body, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/authors/:id/toggle', requireRole('admin'), csrfProtect, async (c) => {
  const { enabled } = await c.req.json()
  try { return c.json({ ok: true, data: await toggleAuthor(c.env, c.req.param('id'), !!enabled, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

// ============ Sources ============
adminInsight.get('/sources', requireRole('admin', 'moderator'), async (c) => {
  return c.json({ ok: true, data: await listSources(c.env) })
})

adminInsight.post('/sources', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await createSource(c.env, body, mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/sources/:id', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await updateSource(c.env, c.req.param('id'), body, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/sources/:id/toggle', requireRole('admin'), csrfProtect, async (c) => {
  const { enabled } = await c.req.json()
  try { return c.json({ ok: true, data: await toggleSource(c.env, c.req.param('id'), !!enabled, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.delete('/sources/:id', requireRole('admin'), csrfProtect, async (c) => {
  try { await deleteSource(c.env, c.req.param('id'), mustUser(c)); return c.json({ ok: true }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/sources/:id/discover', requireRole('admin'), csrfProtect, async (c) => {
  try { return c.json({ ok: true, data: await triggerDiscovery(c.env, c.req.param('id')) }) } catch (e) { return getError(c, e) }
})

// ============ Discovery ============
adminInsight.get('/discovery', requireRole('admin', 'moderator'), async (c) => {
  const q = c.req.query()
  const filter: any = { page: Math.max(1, parseInt(q.page || '1')), limit: Math.min(50, parseInt(q.limit || '20')) }
  if (q.source) filter.sourceId = q.source
  if (q.status) filter.discoveryStatus = q.status
  if (q.q) filter.q = q.q
  try { return c.json({ ok: true, data: await listDiscoveryItems(c.env, filter) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/discovery/:id/promote', requireRole('admin'), csrfProtect, async (c) => {
  try { return c.json({ ok: true, data: await promoteToArticle(c.env, c.req.param('id'), mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.post('/discovery/:id/duplicate', requireRole('admin'), csrfProtect, async (c) => {
  const { targetId } = await c.req.json()
  try { return c.json({ ok: true, data: await markDuplicate(c.env, c.req.param('id'), targetId, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/discovery/:id/retry', requireRole('admin'), csrfProtect, async (c) => {
  try { await retryItem(c.env, c.req.param('id')); return c.json({ ok: true }) } catch (e) { return getError(c, e) }
})

// ============ AI Providers ============
adminInsight.get('/ai-providers', requireRole('admin', 'moderator'), async (c) => {
  return c.json({ ok: true, data: await listProviders(c.env) })
})

adminInsight.post('/ai-providers', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await createProvider(c.env, body, mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/ai-providers/:id', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await updateProvider(c.env, c.req.param('id'), body, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.delete('/ai-providers/:id', requireRole('admin'), csrfProtect, async (c) => {
  try { await deleteProvider(c.env, c.req.param('id'), mustUser(c)); return c.json({ ok: true }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/articles/:id/ai', requireRole('admin'), csrfProtect, async (c) => {
  const { processingType, providerId, overrides } = await c.req.json()
  try { return c.json({ ok: true, data: await processWithAI(c.env, c.req.param('id'), processingType, providerId, overrides) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/ai-processings/:id/confirm', requireRole('admin'), csrfProtect, async (c) => {
  const { acceptedText } = await c.req.json().catch(() => ({}))
  try { return c.json({ ok: true, data: await confirmAIOutput(c.env, c.req.param('id'), mustUser(c), acceptedText) }) } catch (e) { return getError(c, e) }
})

// ============ Reviews ============
adminInsight.get('/reviews', requireRole('admin', 'moderator'), async (c) => {
  const articleId = c.req.query('article_id')
  try { return c.json({ ok: true, data: articleId ? await listReviews(c.env, articleId) : await listReviews(c.env) }) } catch (e) { return getError(c, e) }
})

adminInsight.get('/reviews/pending-count', requireRole('admin', 'moderator'), async (c) => {
  try { return c.json({ ok: true, data: await pendingReviewCount(c.env) }) } catch (e) { return getError(c, e) }
})

adminInsight.post('/reviews', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await submitReview(c.env, body.articleId, mustUser(c).id, body.reviewType, body.decision, body.comment) }, 201) } catch (e) { return getError(c, e) }
})

// ============ Ad Slots ============
adminInsight.get('/ad-slots', requireRole('admin', 'moderator'), async (c) => {
  return c.json({ ok: true, data: await listAllSlots(c.env) })
})

adminInsight.post('/ad-slots', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await createSlot(c.env, body, mustUser(c)) }, 201) } catch (e) { return getError(c, e) }
})

adminInsight.patch('/ad-slots/:id', requireRole('admin'), csrfProtect, async (c) => {
  const body = await c.req.json()
  try { return c.json({ ok: true, data: await updateSlot(c.env, c.req.param('id'), body, mustUser(c)) }) } catch (e) { return getError(c, e) }
})

adminInsight.delete('/ad-slots/:id', requireRole('admin'), csrfProtect, async (c) => {
  try { await deleteSlot(c.env, c.req.param('id'), mustUser(c)); return c.json({ ok: true }) } catch (e) { return getError(c, e) }
})

export { adminInsight }
export default adminInsight
