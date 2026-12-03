/**
 * AI INSIGHT 1.0 — Analytics Service
 *
 * 日粒度聚合视图计数。increment 是高频调用，按日 upsert。
 */

import { and, desc, eq, gte, lte, sql, sum } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightAnalyticsDaily, insightArticles } from '../../db/schema'
import type { Env } from '../../types/env'

// ============ 写入 ============

function todayIso(): string {
  // UTC YYYY-MM-DD
  return new Date().toISOString().slice(0, 10)
}

export async function incrementArticleView(
  env: Env,
  articleId: string,
  path?: string,
  country?: string,
): Promise<void> {
  const db = createDb(env)
  const dateKey = todayIso()
  const pagePath = path ?? `/insight/articles/${articleId}`

  // 先查是否已有今日记录
  const existing = await db
    .select()
    .from(insightAnalyticsDaily)
    .where(
      and(
        eq(insightAnalyticsDaily.statDate, dateKey),
        eq(insightAnalyticsDaily.pagePath, pagePath),
      ),
    )
    .limit(1)

  if (existing.length > 0) {
    await db.run(sql`UPDATE insight_analytics_daily SET views = views + 1 WHERE stat_date = ${dateKey} AND page_path = ${pagePath}`)
  } else {
    await db
      .insert(insightAnalyticsDaily)
      .values({
        statDate: dateKey,
        articleId,
        pagePath,
        views: 1,
        uniqueViews: 1,
        country: country ?? null,
      })
  }
}

// ============ 聚合查询 ============

export interface DailyStatsFilter {
  articleId?: string
  categoryId?: string
  days?: number
}

export async function getDailyStats(
  env: Env,
  arg1: string | { days?: number },
  arg2?: string,
  _filter: DailyStatsFilter = {},
) {
  const db = createDb(env)
  const now = new Date()

  // 兼容两种调用方式：
  // getDailyStats(env, startDate, endDate, filter)
  // getDailyStats(env, { days }, filter?)
  let startDate: string
  let endDate: string

  if (typeof arg1 === 'string') {
    startDate = arg1
    endDate = arg2 ?? todayIso()
  } else {
    const days = arg1.days ?? 7
    const from = new Date(now)
    from.setDate(from.getDate() - days)
    startDate = from.toISOString().slice(0, 10)
    endDate = todayIso()
  }

  return await db
    .select()
    .from(insightAnalyticsDaily)
    .where(
      and(
        gte(insightAnalyticsDaily.statDate, startDate),
        lte(insightAnalyticsDaily.statDate, endDate),
      ),
    )
    .orderBy(desc(insightAnalyticsDaily.statDate))
}

export async function getSiteOverview(env: Env) {
  const db = createDb(env)
  const daysAgo = (n: number) => {
    const d = new Date()
    d.setDate(d.getDate() - n)
    return d.toISOString().slice(0, 10)
  }
  const today = todayIso()

  // Today
  const todayViews = await db
    .select({ v: sum(insightAnalyticsDaily.views).mapWith(Number) })
    .from(insightAnalyticsDaily)
    .where(eq(insightAnalyticsDaily.statDate, today))
  const todayArticles = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightArticles)
    .where(and(eq(insightArticles.articleStatus, 'published'), gte(insightArticles.publishedAt, daysAgo(1))))

  // Week
  const weekViews = await db
    .select({ v: sum(insightAnalyticsDaily.views).mapWith(Number) })
    .from(insightAnalyticsDaily)
    .where(gte(insightAnalyticsDaily.statDate, daysAgo(7)))
  const weekArticles = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightArticles)
    .where(and(eq(insightArticles.articleStatus, 'published'), gte(insightArticles.publishedAt, daysAgo(7))))

  // Month
  const monthViews = await db
    .select({ v: sum(insightAnalyticsDaily.views).mapWith(Number) })
    .from(insightAnalyticsDaily)
    .where(gte(insightAnalyticsDaily.statDate, daysAgo(30)))
  const monthArticles = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightArticles)
    .where(and(eq(insightArticles.articleStatus, 'published'), gte(insightArticles.publishedAt, daysAgo(30))))

  // Total
  const totalViews = await db
    .select({ v: sum(insightAnalyticsDaily.views).mapWith(Number) })
    .from(insightAnalyticsDaily)
  const totalArticles = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightArticles)
    .where(eq(insightArticles.articleStatus, 'published'))

  return {
    today: { views: todayViews[0]?.v ?? 0, articles: todayArticles[0]?.count ?? 0 },
    week: { views: weekViews[0]?.v ?? 0, articles: weekArticles[0]?.count ?? 0 },
    month: { views: monthViews[0]?.v ?? 0, articles: monthArticles[0]?.count ?? 0 },
    total: { views: totalViews[0]?.v ?? 0, articles: totalArticles[0]?.count ?? 0 },
  }
}
