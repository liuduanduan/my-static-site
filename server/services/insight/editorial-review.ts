/**
 * AI INSIGHT 1.0 — Editorial Review Service
 *
 * 三阶段 review：fact_check → content_quality → final
 */

import { desc, eq, sql } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightEditorialReviews, insightArticles } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'

export type ReviewType = 'fact_check' | 'content_quality' | 'final'
export type ReviewDecision = 'approve' | 'request_changes' | 'reject'

export async function submitReview(
  env: Env,
  articleId: string,
  reviewerId: string,
  type: ReviewType,
  decision: ReviewDecision,
  comment: string | null,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  const row = {
    id,
    articleId,
    reviewType: type,
    decision,
    reviewerId,
    comment,
    reviewedAt: now,
  }

  await db.insert(insightEditorialReviews).values(row)

  await audit(db, reviewerId, 'insight.review_submitted', 'insight_article', articleId, {
    reviewType: type,
    decision,
  })

  return row
}

export async function listReviews(
  env: Env,
  articleId?: string,
) {
  const db = createDb(env)
  if (articleId) {
    return await db
      .select()
      .from(insightEditorialReviews)
      .where(eq(insightEditorialReviews.articleId, articleId))
      .orderBy(desc(insightEditorialReviews.reviewedAt))
  }
  return await db
    .select()
    .from(insightEditorialReviews)
    .orderBy(desc(insightEditorialReviews.reviewedAt))
}

export async function pendingReviewCount(
  env: Env,
) {
  const db = createDb(env)

  const draftedCount = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightArticles)
    .where(eq(insightArticles.articleStatus, 'drafted'))
  const factCheckCount = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightArticles)
    .where(eq(insightArticles.articleStatus, 'fact_check'))
  const reviewedCount = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(insightArticles)
    .where(eq(insightArticles.articleStatus, 'reviewed'))

  return {
    drafted: draftedCount[0]?.count ?? 0,
    fact_check: factCheckCount[0]?.count ?? 0,
    reviewed: reviewedCount[0]?.count ?? 0,
  }
}
