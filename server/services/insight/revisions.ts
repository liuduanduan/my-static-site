/**
 * AI INSIGHT 1.0 — Revisions Service
 *
 * 每次编辑 / 状态变更 / 发布 / 撤回 均自动记录 revision。
 * revertToRevision → 回滚正文 + 创建新 revision。
 */

import { desc, eq, sql } from 'drizzle-orm'
import { createDb } from '../../db'
import { insightArticleRevisions, insightArticles } from '../../db/schema'
import { audit } from '../../utils/audit'
import type { Env } from '../../types/env'
import type { User } from '../../db/schema'
import { InsightServiceError } from './articles'

export type ChangeType = 'create' | 'edit' | 'publish' | 'withdraw' | 'restore' | 'status_change'

export async function recordRevision(
  env: Env,
  articleId: string,
  changeType: ChangeType,
  editorId: string | null,
  diffSummary?: string,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  const id = crypto.randomUUID()

  // 获取当前文章快照
  const articleRows = await db
    .select()
    .from(insightArticles)
    .where(eq(insightArticles.id, articleId))
    .limit(1)
  const article = articleRows[0]

  // 获取下一个版本号
  const maxVersionRows = await db
    .select({ maxV: sql<number>`max(${insightArticleRevisions.versionNo})`.mapWith(Number) })
    .from(insightArticleRevisions)
    .where(eq(insightArticleRevisions.articleId, articleId))
  const nextNo = (maxVersionRows[0]?.maxV ?? 0) + 1

  const row = {
    id,
    articleId,
    versionNo: nextNo,
    title: article?.title ?? '',
    summary: article?.summary ?? null,
    bodyMarkdown: article?.bodyMarkdown ?? '',
    diffSummary: diffSummary ?? null,
    changeType,
    editedBy: editorId,
    editedAt: now,
  }

  await db.insert(insightArticleRevisions).values(row)

  return row
}

export async function listRevisions(
  env: Env,
  articleId: string,
) {
  const db = createDb(env)
  return await db
    .select()
    .from(insightArticleRevisions)
    .where(eq(insightArticleRevisions.articleId, articleId))
    .orderBy(desc(insightArticleRevisions.versionNo))
}

export async function getRevision(
  env: Env,
  id: string,
) {
  const db = createDb(env)
  const rows = await db
    .select()
    .from(insightArticleRevisions)
    .where(eq(insightArticleRevisions.id, id))
    .limit(1)
  const row = rows[0]
  if (!row) throw new InsightServiceError(404, 'REVISION_NOT_FOUND', 'Revision not found')
  return row
}

export async function revertToRevision(
  env: Env,
  articleId: string,
  revisionId: string,
  actor: User,
): Promise<void> {
  const db = createDb(env)
  const revision = await getRevision(env, revisionId)

  if (revision.articleId !== articleId) {
    throw new InsightServiceError(400, 'REVISION_MISMATCH', 'Revision does not belong to this article')
  }

  const now = new Date().toISOString()

  const setValues: Record<string, unknown> = {
    title: revision.title,
    bodyMarkdown: revision.bodyMarkdown,
    updatedAt: now,
  }
  if (revision.summary !== null) setValues.summary = revision.summary
  if (revision.bodyMarkdown !== undefined) setValues.bodyMarkdown = revision.bodyMarkdown

  await db
    .update(insightArticles)
    .set(setValues)
    .where(eq(insightArticles.id, articleId))

  await recordRevision(env, articleId, 'edit', actor.id, `Reverted to v${revision.versionNo}`)

  await audit(db, actor.id, 'insight.article_reverted', 'insight_article', articleId, {
    fromRevision: revisionId,
    toVersion: revision.versionNo,
  })
}
