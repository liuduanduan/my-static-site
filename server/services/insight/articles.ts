/**
 * AI INSIGHT 1.0 — Articles Service
 *
 * 状态机：drafted → fact_check → reviewed → published → updated / withdrawn
 */

import { and, desc, eq, isNull, like, or, sql } from 'drizzle-orm'
import { createDb } from '../../db'
import {
  insightArticles,
  insightCategories,
  insightTopics,
  insightArticleTags,
  type User,
} from '../../db/schema'
import { audit } from '../../utils/audit'
import { recordRevision } from './revisions'
import { submitReview } from './editorial-review'
import type { Env } from '../../types/env'

export class InsightServiceError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'InsightServiceError'
  }
}

// ============ Slug 生成 ============

/**
 * 生成 slug：kebab-case + 6 位随机 hex
 */
export function slugifyTitle(title: string): string {
  const kebab = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '') // 保留字母、数字、空格、连字符
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'untitled'

  const hex = Math.random().toString(16).slice(2, 8)
  return `${kebab}-${hex}`
}

// ============ 类型 ============

export type InsightArticleStatus = 'drafted' | 'fact_check' | 'reviewed' | 'published' | 'updated' | 'withdrawn'

export interface CreateArticleInput {
  slug?: string
  lang: 'zh-CN' | 'en'
  categoryId: string
  authorId: string
  title: string
  summary: string
  bodyMarkdown: string
  bodyHtml?: string
  coverImage?: string
  coverCaption?: string
  topicId?: string
  primarySource?: string
  secondarySources?: string
  readingTimeMin?: number
  wordCount?: number
  seoTitle?: string
  seoDescription?: string
  canonicalUrl?: string
  noindex?: boolean
  publishedAt?: string
  isFeatured?: boolean
  isBreaking?: boolean
  tagIds?: string[]
}

export interface ListArticlesFilter {
  lang?: string
  categoryId?: string
  topicId?: string
  authorId?: string
  articleStatus?: InsightArticleStatus
  isFeatured?: boolean
  isBreaking?: boolean
  q?: string
  page?: number
  limit?: number
}

// ============ CRUD ============

export async function createArticle(
  env: Env,
  input: CreateArticleInput,
  actor?: User | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()
  const canonicalId = crypto.randomUUID()
  const slug = input.slug ?? slugifyTitle(input.title)

  const row = {
    id,
    slug,
    lang: input.lang,
    categoryId: input.categoryId,
    authorId: input.authorId,
    title: input.title,
    summary: input.summary,
    bodyMarkdown: input.bodyMarkdown,
    bodyHtml: input.bodyHtml ?? null,
    canonicalId,
    coverImage: input.coverImage ?? null,
    coverCaption: input.coverCaption ?? null,
    articleStatus: 'drafted' as const,
    isFeatured: input.isFeatured ? 1 : 0,
    isBreaking: input.isBreaking ? 1 : 0,
    readingTimeMin: input.readingTimeMin ?? null,
    wordCount: input.wordCount ?? null,
    seoTitle: input.seoTitle ?? null,
    seoDescription: input.seoDescription ?? null,
    canonicalUrl: input.canonicalUrl ?? null,
    noindex: input.noindex ? 1 : 0,
    viewCount: 0,
    bookmarkCount: 0,
    shareCount: 0,
    primarySource: input.primarySource ?? null,
    secondarySources: input.secondarySources ?? null,
    topicId: input.topicId ?? null,
    publishedAt: input.publishedAt ?? null,
    scheduledAt: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  }

  await db.insert(insightArticles).values(row)

  // 插入文章标签关联
  if (input.tagIds && input.tagIds.length > 0) {
    await db
      .insert(insightArticleTags)
      .values(input.tagIds.map((tagId) => ({ articleId: id, tagId })))
  }

  await audit(db, actor?.id ?? null, 'insight.article_created', 'insight_article', id, {
    lang: row.lang,
    slug: row.slug,
  })

  // 自动 recordRevision
  await recordRevision(env, id, 'create', actor?.id ?? null)

  return row
}

export async function getArticle(
  env: Env,
  lang: 'zh-CN' | 'en',
  slug: string,
) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightArticles)
    .where(and(
      eq(insightArticles.lang, lang),
      eq(insightArticles.slug, slug),
      isNull(insightArticles.deletedAt),
    ))
    .limit(1)

  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'ARTICLE_NOT_FOUND', 'Article not found')

  // 同时查询标签
  const tagRows = await db
    .select({ tagId: insightArticleTags.tagId })
    .from(insightArticleTags)
    .where(eq(insightArticleTags.articleId, row.id))

  return { ...row, tagIds: tagRows.map((t) => t.tagId) }
}

export async function getArticleById(env: Env, id: string) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightArticles)
    .where(eq(insightArticles.id, id))
    .limit(1)

  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'ARTICLE_NOT_FOUND', 'Article not found')

  return row
}

export async function listArticles(
  env: Env,
  filter: ListArticlesFilter = {},
) {
  const db = createDb(env)
  const page = filter.page ?? 1
  const limit = filter.limit ?? 20
  const offset = (page - 1) * limit

  // 条件组装
  const conditions: any[] = [isNull(insightArticles.deletedAt)]
  if (filter.lang) conditions.push(eq(insightArticles.lang, filter.lang as 'zh-CN' | 'en'))
  if (filter.categoryId) conditions.push(eq(insightArticles.categoryId, filter.categoryId))
  if (filter.topicId) conditions.push(eq(insightArticles.topicId, filter.topicId))
  if (filter.authorId) conditions.push(eq(insightArticles.authorId, filter.authorId))
  if (filter.articleStatus) conditions.push(eq(insightArticles.articleStatus, filter.articleStatus))
  if (filter.isFeatured) conditions.push(eq(insightArticles.isFeatured, 1))
  if (filter.isBreaking) conditions.push(eq(insightArticles.isBreaking, 1))
  if (filter.q) {
    const q = `%${filter.q}%`
    conditions.push(or(
      like(insightArticles.title, q),
      like(insightArticles.summary, q),
    ))
  }

  const items = await db
    .select()
    .from(insightArticles)
    .where(and(...conditions))
    .orderBy(desc(insightArticles.createdAt))
    .limit(limit)
    .offset(offset)

  // 单独 count query
  const totalRows = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightArticles)
    .where(and(...conditions))
  const total = totalRows[0]?.count ?? 0

  return { items, total, page, limit }
}

export async function updateArticle(
  env: Env,
  id: string,
  input: Partial<CreateArticleInput>,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  // 存在性检查
  const existing = await getArticleById(env, id)

  const setValues: Record<string, unknown> = { updatedAt: now }

  if (input.title !== undefined) setValues.title = input.title
  if (input.summary !== undefined) setValues.summary = input.summary
  if (input.bodyMarkdown !== undefined) setValues.bodyMarkdown = input.bodyMarkdown
  if (input.bodyHtml !== undefined) setValues.bodyHtml = input.bodyHtml
  if (input.coverImage !== undefined) setValues.coverImage = input.coverImage
  if (input.coverCaption !== undefined) setValues.coverCaption = input.coverCaption
  if (input.categoryId !== undefined) setValues.categoryId = input.categoryId
  if (input.topicId !== undefined) setValues.topicId = input.topicId
  if (input.authorId !== undefined) setValues.authorId = input.authorId
  if (input.primarySource !== undefined) setValues.primarySource = input.primarySource
  if (input.secondarySources !== undefined) setValues.secondarySources = input.secondarySources
  if (input.readingTimeMin !== undefined) setValues.readingTimeMin = input.readingTimeMin
  if (input.wordCount !== undefined) setValues.wordCount = input.wordCount
  if (input.seoTitle !== undefined) setValues.seoTitle = input.seoTitle
  if (input.seoDescription !== undefined) setValues.seoDescription = input.seoDescription
  if (input.canonicalUrl !== undefined) setValues.canonicalUrl = input.canonicalUrl
  if (input.noindex !== undefined) setValues.noindex = input.noindex ? 1 : 0
  if (input.slug !== undefined) setValues.slug = input.slug

  // 已发布文章被编辑 → 状态改为 updated
  if (existing.articleStatus === 'published') {
    setValues.articleStatus = 'updated' as const
  }

  await db.update(insightArticles).set(setValues).where(eq(insightArticles.id, id))

  // 更新标签关联
  if (input.tagIds !== undefined) {
    await db.delete(insightArticleTags).where(eq(insightArticleTags.articleId, id))
    if (input.tagIds.length > 0) {
      await db
        .insert(insightArticleTags)
        .values(input.tagIds.map((tagId) => ({ articleId: id, tagId })))
    }
  }

  await audit(db, actor.id, 'insight.article_updated', 'insight_article', id, {
    changedFields: Object.keys(input),
  })

  await recordRevision(env, id, 'edit', actor.id, 'Article updated')

  return getArticleById(env, id)
}

// ============ 状态流转 ============

const VALID_TRANSITIONS: Record<InsightArticleStatus, InsightArticleStatus[]> = {
  drafted: ['fact_check', 'withdrawn'],
  fact_check: ['reviewed', 'drafted', 'withdrawn'],
  reviewed: ['published', 'fact_check', 'withdrawn'],
  published: ['updated', 'withdrawn'],
  updated: ['published', 'withdrawn'],
  withdrawn: ['drafted'],
}

export async function changeStatus(
  env: Env,
  id: string,
  toStatus: InsightArticleStatus,
  actor: User,
  note?: string,
) {
  const db = createDb(env)
  const existing = await getArticleById(env, id)

  const allowed = VALID_TRANSITIONS[existing.articleStatus as InsightArticleStatus] ?? []
  const prevStatus = existing.articleStatus as InsightArticleStatus
  if (!allowed.includes(toStatus)) {
    throw new InsightServiceError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot transition from ${prevStatus} to ${toStatus}`,
    )
  }

  const now = new Date().toISOString()
  await db
    .update(insightArticles)
    .set({ articleStatus: toStatus, updatedAt: now })
    .where(eq(insightArticles.id, id))

  await audit(db, actor.id, 'insight.article_status_changed', 'insight_article', id, {
    from: prevStatus,
    to: toStatus,
    note,
  })

  await recordRevision(env, id, 'status_change', actor.id, note ?? `Status changed ${prevStatus} → ${toStatus}`)

  // 如果进入 fact_check 或 reviewed 阶段，自动创建一条空的 review
  if (toStatus === 'fact_check') {
    await submitReview(env, id, actor.id, 'fact_check', 'approve', null)
  } else if (toStatus === 'reviewed') {
    await submitReview(env, id, actor.id, 'final', 'approve', null)
  }

  return { id, status: toStatus, prevStatus }
}

export async function publishArticle(env: Env, id: string, actor: User) {
  const db = createDb(env)
  const existing = await getArticleById(env, id)
  const now = new Date().toISOString()

  const toStatus: InsightArticleStatus = 'published'
  await db
    .update(insightArticles)
    .set({
      articleStatus: toStatus,
      publishedAt: existing.publishedAt ?? now,
      scheduledAt: null,
      updatedAt: now,
    })
    .where(eq(insightArticles.id, id))

  await audit(db, actor.id, 'insight.article_published', 'insight_article', id, {
    prevStatus: existing.articleStatus,
  })

  await recordRevision(env, id, 'publish', actor.id, 'Article published')

  return { id, status: toStatus, publishedAt: existing.publishedAt ?? now }
}

export async function withdrawArticle(
  env: Env,
  id: string,
  actor: User,
  reason?: string,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightArticles)
    .set({
      articleStatus: 'withdrawn',
      deletedAt: now,
      updatedAt: now,
    })
    .where(eq(insightArticles.id, id))

  await audit(db, actor.id, 'insight.article_withdrawn', 'insight_article', id, { reason })
  await recordRevision(env, id, 'withdraw', actor.id, reason ?? 'Withdrawn')

  return { id, status: 'withdrawn' as InsightArticleStatus, deletedAt: now }
}

export async function restoreArticle(env: Env, id: string, actor: User) {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightArticles)
    .set({
      articleStatus: 'drafted',
      deletedAt: null,
      updatedAt: now,
    })
    .where(eq(insightArticles.id, id))

  await audit(db, actor.id, 'insight.article_restored', 'insight_article', id)
  await recordRevision(env, id, 'restore', actor.id, 'Restored to drafted')

  return { id, status: 'drafted' as InsightArticleStatus }
}

// ============ 首页 / 推荐 ============

export async function getHomeAggregate(
  env: Env,
  lang: 'zh-CN' | 'en',
) {
  const db = createDb(env)

  // Featured: isFeatured=1, status='published', lang
  const featured = await db
    .select()
    .from(insightArticles)
    .where(and(
      eq(insightArticles.lang, lang),
      eq(insightArticles.articleStatus, 'published'),
      eq(insightArticles.isFeatured, 1),
      isNull(insightArticles.deletedAt),
    ))
    .orderBy(desc(insightArticles.publishedAt))
    .limit(6)

  // Latest: status='published', lang
  const latest = await db
    .select()
    .from(insightArticles)
    .where(and(
      eq(insightArticles.lang, lang),
      eq(insightArticles.articleStatus, 'published'),
      isNull(insightArticles.deletedAt),
    ))
    .orderBy(desc(insightArticles.publishedAt))
    .limit(10)

  // Deep Dive: category slug='deep-dive'
  const deepDiveCategory = await db
    .select()
    .from(insightCategories)
    .where(eq(insightCategories.slug, 'deep-dive'))
    .limit(1)
  const deepDive = deepDiveCategory.length > 0
    ? await db
        .select()
        .from(insightArticles)
        .where(and(
          eq(insightArticles.lang, lang),
          eq(insightArticles.articleStatus, 'published'),
          eq(insightArticles.categoryId, deepDiveCategory[0].id),
          isNull(insightArticles.deletedAt),
        ))
        .orderBy(desc(insightArticles.publishedAt))
        .limit(4)
    : []

  // Model: category slug='models'
  const modelCategory = await db
    .select()
    .from(insightCategories)
    .where(eq(insightCategories.slug, 'models'))
    .limit(1)
  const model = modelCategory.length > 0
    ? await db
        .select()
        .from(insightArticles)
        .where(and(
          eq(insightArticles.lang, lang),
          eq(insightArticles.articleStatus, 'published'),
          eq(insightArticles.categoryId, modelCategory[0].id),
          isNull(insightArticles.deletedAt),
        ))
        .orderBy(desc(insightArticles.publishedAt))
        .limit(4)
    : []

  // Industry: category slug='industry'
  const industryCategory = await db
    .select()
    .from(insightCategories)
    .where(eq(insightCategories.slug, 'industry'))
    .limit(1)
  const industry = industryCategory.length > 0
    ? await db
        .select()
        .from(insightArticles)
        .where(and(
          eq(insightArticles.lang, lang),
          eq(insightArticles.articleStatus, 'published'),
          eq(insightArticles.categoryId, industryCategory[0].id),
          isNull(insightArticles.deletedAt),
        ))
        .orderBy(desc(insightArticles.publishedAt))
        .limit(4)
    : []

  // Topics: 活跃 topics + 文章数
  const topics = await db
    .select({
      id: insightTopics.id,
      slug: insightTopics.slug,
      titleZh: insightTopics.titleZh,
      titleEn: insightTopics.titleEn,
      articleCount: insightTopics.articleCount,
      isFeatured: insightTopics.isFeatured,
    })
    .from(insightTopics)
    .where(eq(insightTopics.status, 'active'))
    .orderBy(desc(insightTopics.isFeatured), desc(insightTopics.articleCount))
    .limit(8)

  return {
    featured,
    latest,
    deepDive,
    model,
    industry,
    topics: topics.map((t) => ({
      id: t.id,
      slug: t.slug,
      name: lang === 'zh-CN' ? t.titleZh : t.titleEn,
      articleCount: t.articleCount,
    })),
  }
}

export async function recommendRelated(
  env: Env,
  articleId: string,
  lang: 'zh-CN' | 'en',
  limit = 8,
) {
  const db = createDb(env)
  const current = await getArticleById(env, articleId)

  // 同 category 的文章，排除自身
  return await db
    .select()
    .from(insightArticles)
    .where(and(
      eq(insightArticles.lang, lang),
      eq(insightArticles.articleStatus, 'published'),
      eq(insightArticles.categoryId, current.categoryId),
      isNull(insightArticles.deletedAt),
      sql`${insightArticles.id} != ${articleId}`,
    ))
    .orderBy(desc(insightArticles.publishedAt))
    .limit(limit)
}

// ============ 计数器 / 标记 ============

export async function incrementViewCount(env: Env, id: string) {
  const db = createDb(env)
  await db.run(sql`UPDATE insight_articles SET view_count = view_count + 1 WHERE id = ${id}`)
  return { id, incremented: true }
}

export async function toggleFeatured(
  env: Env,
  id: string,
  isFeatured: boolean,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightArticles)
    .set({ isFeatured: isFeatured ? 1 : 0, updatedAt: now })
    .where(eq(insightArticles.id, id))

  await audit(db, actor.id, 'insight.article_featured_toggled', 'insight_article', id, {
    isFeatured,
  })
  return { id, isFeatured }
}

export async function toggleBreaking(
  env: Env,
  id: string,
  isBreaking: boolean,
  actor: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()

  await db
    .update(insightArticles)
    .set({ isBreaking: isBreaking ? 1 : 0, updatedAt: now })
    .where(eq(insightArticles.id, id))

  await audit(db, actor.id, 'insight.article_breaking_toggled', 'insight_article', id, {
    isBreaking,
  })
  return { id, isBreaking }
}

export async function schedulePublish(
  env: Env,
  id: string,
  scheduledAt: string,
  actor: User,
) {
  const db = createDb(env)

  await db
    .update(insightArticles)
    .set({ scheduledAt, updatedAt: new Date().toISOString() })
    .where(eq(insightArticles.id, id))

  await audit(db, actor.id, 'insight.article_scheduled', 'insight_article', id, {
    scheduledAt,
  })
  return { id, scheduledAt }
}
