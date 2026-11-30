import { and, count, desc, eq, gte, isNull, like, or, sql } from 'drizzle-orm'
import { createDb } from '../db'
import {
  accountDeletionRequests, aiUsageLogs, categories, comments, problems,
  problemTags, reports, solutions, tags, users, verificationRecords,
  type User,
} from '../db/schema'
import type { Env } from '../types/env'
import { audit } from '../utils/audit'
import { revokeAllUserSessions } from '../auth/session'
import { notify } from './notifications'
import type {
  AdminContentQuery, AdminModerationInput, AdminUserQuery, AdminUserStatusInput,
  CategoryCreateInput, CategoryUpdateInput, TagCreateInput, TagMergeInput,
} from '../validators/admin'

export class AdminServiceError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'AdminServiceError'
  }
}

function todayStart() {
  return `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`
}

function daysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
}

async function dailySeries(
  env: Env,
  table: typeof users | typeof problems,
  since: string,
) {
  const column = table === users ? users.createdAt : problems.createdAt
  const rows = await createDb(env).select({
    date: sql<string>`substr(${column}, 1, 10)`,
    total: count(),
  }).from(table)
    .where(gte(column, since))
    .groupBy(sql`substr(${column}, 1, 10)`)
  return new Map(rows.map((row) => [row.date, Number(row.total)]))
}

export async function getDashboard(env: Env) {
  const db = createDb(env)
  const today = todayStart()
  const since = daysAgo(14)

  const [userTotals] = await db.select({
    total: count(),
    active: sql<number>`sum(CASE WHEN status = 'active' THEN 1 ELSE 0 END)`,
    suspended: sql<number>`sum(CASE WHEN status = 'suspended' THEN 1 ELSE 0 END)`,
    today: sql<number>`sum(CASE WHEN created_at >= ${today} THEN 1 ELSE 0 END)`,
  }).from(users).where(isNull(users.deletedAt))

  const [problemTotals] = await db.select({
    total: count(),
    open: sql<number>`sum(CASE WHEN status = 'open' THEN 1 ELSE 0 END)`,
    inProgress: sql<number>`sum(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END)`,
    solved: sql<number>`sum(CASE WHEN status = 'solved' THEN 1 ELSE 0 END)`,
    unresolved: sql<number>`sum(CASE WHEN status = 'unresolved' THEN 1 ELSE 0 END)`,
    today: sql<number>`sum(CASE WHEN created_at >= ${today} THEN 1 ELSE 0 END)`,
  }).from(problems).where(isNull(problems.deletedAt))

  const [solutionTotals] = await db.select({
    total: count(),
    verified: sql<number>`sum(CASE WHEN status = 'verified' THEN 1 ELSE 0 END)`,
    accepted: sql<number>`sum(CASE WHEN accepted_at IS NOT NULL THEN 1 ELSE 0 END)`,
    today: sql<number>`sum(CASE WHEN created_at >= ${today} THEN 1 ELSE 0 END)`,
  }).from(solutions).where(isNull(solutions.deletedAt))

  const [verificationTotals] = await db.select({
    total: count(),
    submitted: sql<number>`sum(CASE WHEN platform_status = 'submitted' THEN 1 ELSE 0 END)`,
    confirmed: sql<number>`sum(CASE WHEN platform_status = 'confirmed' THEN 1 ELSE 0 END)`,
    rejected: sql<number>`sum(CASE WHEN platform_status = 'rejected' THEN 1 ELSE 0 END)`,
    passed: sql<number>`sum(CASE WHEN result = 'passed' THEN 1 ELSE 0 END)`,
    failed: sql<number>`sum(CASE WHEN result = 'failed' THEN 1 ELSE 0 END)`,
    partial: sql<number>`sum(CASE WHEN result = 'partial' THEN 1 ELSE 0 END)`,
  }).from(verificationRecords)

  const [reportTotals] = await db.select({
    total: count(),
    pending: sql<number>`sum(CASE WHEN status = 'pending' THEN 1 ELSE 0 END)`,
  }).from(reports)

  const [aiTotals] = await db.select({
    calls: count(),
    success: sql<number>`sum(CASE WHEN status = 'success' THEN 1 ELSE 0 END)`,
    errors: sql<number>`sum(CASE WHEN status = 'error' THEN 1 ELSE 0 END)`,
    blocked: sql<number>`sum(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END)`,
    tokens: sql<number>`coalesce(sum(tokens_input + tokens_output), 0)`,
  }).from(aiUsageLogs)

  const userSeries = await dailySeries(env, users, since)
  const problemSeries = await dailySeries(env, problems, since)
  const trend: { date: string; users: number; problems: number }[] = []
  for (let i = 13; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    trend.push({
      date,
      users: userSeries.get(date) ?? 0,
      problems: problemSeries.get(date) ?? 0,
    })
  }

  return {
    users: {
      total: Number(userTotals?.total ?? 0),
      active: Number(userTotals?.active ?? 0),
      suspended: Number(userTotals?.suspended ?? 0),
      today: Number(userTotals?.today ?? 0),
    },
    problems: {
      total: Number(problemTotals?.total ?? 0),
      open: Number(problemTotals?.open ?? 0),
      inProgress: Number(problemTotals?.inProgress ?? 0),
      solved: Number(problemTotals?.solved ?? 0),
      unresolved: Number(problemTotals?.unresolved ?? 0),
      today: Number(problemTotals?.today ?? 0),
    },
    solutions: {
      total: Number(solutionTotals?.total ?? 0),
      verified: Number(solutionTotals?.verified ?? 0),
      accepted: Number(solutionTotals?.accepted ?? 0),
      today: Number(solutionTotals?.today ?? 0),
    },
    verifications: {
      total: Number(verificationTotals?.total ?? 0),
      submitted: Number(verificationTotals?.submitted ?? 0),
      confirmed: Number(verificationTotals?.confirmed ?? 0),
      rejected: Number(verificationTotals?.rejected ?? 0),
      passed: Number(verificationTotals?.passed ?? 0),
      failed: Number(verificationTotals?.failed ?? 0),
      partial: Number(verificationTotals?.partial ?? 0),
    },
    reports: {
      total: Number(reportTotals?.total ?? 0),
      pending: Number(reportTotals?.pending ?? 0),
    },
    ai: {
      calls: Number(aiTotals?.calls ?? 0),
      success: Number(aiTotals?.success ?? 0),
      errors: Number(aiTotals?.errors ?? 0),
      blocked: Number(aiTotals?.blocked ?? 0),
      tokens: Number(aiTotals?.tokens ?? 0),
    },
    trend,
  }
}

export async function listUsers(env: Env, query: AdminUserQuery, viewerRole: string) {
  const db = createDb(env)
  const canSeeEmail = viewerRole === 'admin'
  const conditions = [isNull(users.deletedAt)]
  if (query.role) conditions.push(eq(users.role, query.role))
  if (query.status) conditions.push(eq(users.status, query.status))
  if (query.q) {
    const pattern = `%${query.q.replace(/[\\%_]/g, (character) => `\\${character}`)}%`
    conditions.push(or(
      like(users.username, pattern),
      like(users.displayName, pattern),
      like(users.email, pattern),
    )!)
  }
  const where = and(...conditions)
  const [totalRow] = await db.select({ total: count() }).from(users).where(where)
  const total = Number(totalRow?.total ?? 0)
  const rows = await db.select({
    id: users.id,
    username: users.username,
    email: users.email,
    displayName: users.displayName,
    avatarUrl: users.avatarUrl,
    role: users.role,
    status: users.status,
    reputation: users.reputation,
    emailVerifiedAt: users.emailVerifiedAt,
    createdAt: users.createdAt,
    lastLoginAt: users.lastLoginAt,
    problems: sql<number>`(SELECT count(*) FROM ${problems} WHERE ${problems.authorId} = ${users.id} AND ${problems.deletedAt} IS NULL)`,
    solutions: sql<number>`(SELECT count(*) FROM ${solutions} WHERE ${solutions.authorId} = ${users.id} AND ${solutions.deletedAt} IS NULL)`,
  }).from(users)
    .where(where)
    .orderBy(desc(users.createdAt))
    .limit(query.limit)
    .offset((query.page - 1) * query.limit)

  return {
    items: rows.map((row) => ({
      ...row,
      // 邮箱仅对管理员可见；moderator 只能看到公开资料与管理所需字段。
      email: canSeeEmail ? row.email : null,
      problems: Number(row.problems),
      solutions: Number(row.solutions),
      emailVerified: Boolean(row.emailVerifiedAt),
    })),
    pagination: {
      page: query.page, limit: query.limit, total,
      totalPages: Math.ceil(total / query.limit),
    },
  }
}

export async function setUserStatus(
  env: Env,
  targetId: string,
  input: AdminUserStatusInput,
  admin: User,
) {
  if (targetId === admin.id) {
    throw new AdminServiceError(400, 'SELF_MODERATION_DENIED', 'Administrators cannot change their own status')
  }
  const db = createDb(env)
  const target = await db.select().from(users).where(eq(users.id, targetId)).get()
  if (!target || target.deletedAt) {
    throw new AdminServiceError(404, 'USER_NOT_FOUND', 'User not found')
  }
  if (target.role === 'admin' && input.status === 'suspended') {
    throw new AdminServiceError(403, 'ADMIN_SUSPEND_DENIED', 'Administrator accounts cannot be suspended')
  }
  if (target.status === input.status) {
    return { user: { id: target.id, status: target.status } }
  }
  await db.update(users).set({
    status: input.status,
    updatedAt: new Date().toISOString(),
  }).where(eq(users.id, targetId))
  if (input.status === 'suspended') await revokeAllUserSessions(env, targetId)
  await audit(db, admin.id, `admin.user_${input.status === 'suspended' ? 'suspended' : 'restored'}`,
    'user', targetId, { reason: input.reason ?? null })
  await notify(db, {
    userId: targetId,
    actorId: admin.id,
    type: 'content.moderated',
    targetType: 'user',
    targetId,
    data: { action: input.status === 'suspended' ? 'account_suspended' : 'account_restored', reason: input.reason ?? null },
  })
  return { user: { id: targetId, status: input.status } }
}

export async function listContent(env: Env, query: AdminContentQuery) {
  const db = createDb(env)
  const hidden = query.state === 'hidden'
  const pattern = query.q
    ? `%${query.q.replace(/[\\%_]/g, (character) => `\\${character}`)}%`
    : null

  if (query.type === 'problem') {
    const conditions = [hidden ? sql`${problems.deletedAt} IS NOT NULL` : isNull(problems.deletedAt)]
    if (pattern) conditions.push(or(like(problems.title, pattern), like(problems.body, pattern))!)
    const where = and(...conditions)
    const [totalRow] = await db.select({ total: count() }).from(problems).where(where)
    const total = Number(totalRow?.total ?? 0)
    const rows = await db.select({
      id: problems.id,
      title: problems.title,
      excerpt: sql<string>`substr(${problems.body}, 1, 200)`,
      status: problems.status,
      authorId: problems.authorId,
      authorUsername: users.username,
      authorDisplayName: users.displayName,
      createdAt: problems.createdAt,
      deletedAt: problems.deletedAt,
      reportCount: sql<number>`(SELECT count(*) FROM ${reports} r WHERE r.target_type = 'problem' AND r.target_id = ${problems.id} AND r.status = 'pending')`,
    }).from(problems)
      .innerJoin(users, eq(users.id, problems.authorId))
      .where(where)
      .orderBy(desc(problems.createdAt))
      .limit(query.limit).offset((query.page - 1) * query.limit)
    return {
      items: rows.map((row) => ({ ...row, type: 'problem' as const, reportCount: Number(row.reportCount) })),
      pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
    }
  }

  if (query.type === 'solution') {
    const conditions = [hidden ? sql`${solutions.deletedAt} IS NOT NULL` : isNull(solutions.deletedAt)]
    if (pattern) conditions.push(or(like(solutions.title, pattern), like(solutions.body, pattern))!)
    const where = and(...conditions)
    const [totalRow] = await db.select({ total: count() }).from(solutions).where(where)
    const total = Number(totalRow?.total ?? 0)
    const rows = await db.select({
      id: solutions.id,
      title: solutions.title,
      excerpt: sql<string>`substr(${solutions.body}, 1, 200)`,
      status: solutions.status,
      authorId: solutions.authorId,
      authorUsername: users.username,
      authorDisplayName: users.displayName,
      createdAt: solutions.createdAt,
      deletedAt: solutions.deletedAt,
      problemId: solutions.problemId,
      reportCount: sql<number>`(SELECT count(*) FROM ${reports} r WHERE r.target_type = 'solution' AND r.target_id = ${solutions.id} AND r.status = 'pending')`,
    }).from(solutions)
      .innerJoin(users, eq(users.id, solutions.authorId))
      .where(where)
      .orderBy(desc(solutions.createdAt))
      .limit(query.limit).offset((query.page - 1) * query.limit)
    return {
      items: rows.map((row) => ({ ...row, type: 'solution' as const, reportCount: Number(row.reportCount) })),
      pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
    }
  }

  const conditions = [hidden ? sql`${comments.deletedAt} IS NOT NULL` : isNull(comments.deletedAt)]
  if (pattern) conditions.push(like(comments.body, pattern))
  const where = and(...conditions)
  const [totalRow] = await db.select({ total: count() }).from(comments).where(where)
  const total = Number(totalRow?.total ?? 0)
  const rows = await db.select({
    id: comments.id,
    title: sql<string | null>`NULL`,
    excerpt: sql<string>`substr(${comments.body}, 1, 200)`,
    status: sql<string>`'visible'`,
    authorId: comments.authorId,
    authorUsername: users.username,
    authorDisplayName: users.displayName,
    createdAt: comments.createdAt,
    deletedAt: comments.deletedAt,
    problemId: comments.problemId,
    solutionId: comments.solutionId,
    reportCount: sql<number>`(SELECT count(*) FROM ${reports} r WHERE r.target_type = 'comment' AND r.target_id = ${comments.id} AND r.status = 'pending')`,
  }).from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(where)
    .orderBy(desc(comments.createdAt))
    .limit(query.limit).offset((query.page - 1) * query.limit)
  return {
    items: rows.map((row) => ({ ...row, type: 'comment' as const, reportCount: Number(row.reportCount) })),
    pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
  }
}

export async function moderateContent(
  env: Env,
  targetType: 'problem' | 'solution' | 'comment',
  targetId: string,
  input: AdminModerationInput,
  admin: User,
) {
  const db = createDb(env)
  const now = new Date().toISOString()
  let authorId: string
  let currentlyDeleted: string | null

  if (targetType === 'problem') {
    const row = await db.select({ authorId: problems.authorId, deletedAt: problems.deletedAt })
      .from(problems).where(eq(problems.id, targetId)).get()
    if (!row) throw new AdminServiceError(404, 'CONTENT_NOT_FOUND', 'Content not found')
    authorId = row.authorId
    currentlyDeleted = row.deletedAt
    if (input.action === 'hide' && !row.deletedAt) {
      await db.update(problems).set({ deletedAt: now, updatedAt: now }).where(eq(problems.id, targetId))
    } else if (input.action === 'restore' && row.deletedAt) {
      await db.update(problems).set({ deletedAt: null, updatedAt: now }).where(eq(problems.id, targetId))
    }
  } else if (targetType === 'solution') {
    const row = await db.select({ authorId: solutions.authorId, deletedAt: solutions.deletedAt })
      .from(solutions).where(eq(solutions.id, targetId)).get()
    if (!row) throw new AdminServiceError(404, 'CONTENT_NOT_FOUND', 'Content not found')
    authorId = row.authorId
    currentlyDeleted = row.deletedAt
    if (input.action === 'hide' && !row.deletedAt) {
      await db.update(solutions).set({ deletedAt: now, updatedAt: now }).where(eq(solutions.id, targetId))
    } else if (input.action === 'restore' && row.deletedAt) {
      await db.update(solutions).set({ deletedAt: null, updatedAt: now }).where(eq(solutions.id, targetId))
    }
  } else {
    const row = await db.select({ authorId: comments.authorId, deletedAt: comments.deletedAt })
      .from(comments).where(eq(comments.id, targetId)).get()
    if (!row) throw new AdminServiceError(404, 'CONTENT_NOT_FOUND', 'Content not found')
    authorId = row.authorId
    currentlyDeleted = row.deletedAt
    if (input.action === 'hide' && !row.deletedAt) {
      await db.update(comments).set({ deletedAt: now, updatedAt: now }).where(eq(comments.id, targetId))
    } else if (input.action === 'restore' && row.deletedAt) {
      await db.update(comments).set({ deletedAt: null, updatedAt: now }).where(eq(comments.id, targetId))
    }
  }

  const changed = input.action === 'hide' ? !currentlyDeleted : Boolean(currentlyDeleted)
  await audit(db, admin.id, `admin.content_${input.action}`, targetType, targetId, {
    reason: input.reason, changed,
  })
  if (changed) {
    await notify(db, {
      userId: authorId,
      actorId: admin.id,
      type: 'content.moderated',
      targetType,
      targetId,
      data: { action: input.action, reason: input.reason },
    })
  }
  return { ok: true, changed }
}

export async function listCategories(env: Env) {
  const db = createDb(env)
  const rows = await db.select({
    id: categories.id,
    slug: categories.slug,
    name: categories.name,
    nameTranslations: categories.nameTranslations,
    description: categories.description,
    sortOrder: categories.sortOrder,
    isActive: categories.isActive,
    createdAt: categories.createdAt,
    problemCount: sql<number>`(SELECT count(*) FROM ${problems} WHERE ${problems.categoryId} = ${categories.id} AND ${problems.deletedAt} IS NULL)`,
  }).from(categories).orderBy(categories.sortOrder, categories.slug)
  return {
    items: rows.map((row) => ({
      ...row,
      isActive: row.isActive === 1,
      problemCount: Number(row.problemCount),
    })),
  }
}

export async function createCategory(env: Env, input: CategoryCreateInput, admin: User) {
  const db = createDb(env)
  const existing = await db.select({ id: categories.id }).from(categories)
    .where(eq(categories.slug, input.slug)).get()
  if (existing) throw new AdminServiceError(409, 'CATEGORY_EXISTS', 'Category slug already exists')
  const id = crypto.randomUUID()
  await db.insert(categories).values({
    id,
    slug: input.slug,
    name: input.name,
    nameTranslations: JSON.stringify(input.name_translations ?? {}),
    description: input.description ?? null,
    sortOrder: input.sort_order ?? 0,
    isActive: input.is_active === false ? 0 : 1,
    createdAt: new Date().toISOString(),
  })
  await audit(db, admin.id, 'admin.category_created', 'category', id, { slug: input.slug })
  return { category: { id, slug: input.slug, name: input.name } }
}

export async function updateCategory(
  env: Env,
  id: string,
  input: CategoryUpdateInput,
  admin: User,
) {
  const db = createDb(env)
  const current = await db.select().from(categories).where(eq(categories.id, id)).get()
  if (!current) throw new AdminServiceError(404, 'CATEGORY_NOT_FOUND', 'Category not found')
  if (input.slug && input.slug !== current.slug) {
    const duplicate = await db.select({ id: categories.id }).from(categories)
      .where(eq(categories.slug, input.slug)).get()
    if (duplicate) throw new AdminServiceError(409, 'CATEGORY_EXISTS', 'Category slug already exists')
  }
  const values: Partial<typeof categories.$inferInsert> = {}
  if (input.slug !== undefined) values.slug = input.slug
  if (input.name !== undefined) values.name = input.name
  if (input.description !== undefined) values.description = input.description || null
  if (input.name_translations !== undefined) {
    values.nameTranslations = JSON.stringify(input.name_translations)
  }
  if (input.sort_order !== undefined) values.sortOrder = input.sort_order
  if (input.is_active !== undefined) values.isActive = input.is_active ? 1 : 0
  await db.update(categories).set(values).where(eq(categories.id, id))
  await audit(db, admin.id, 'admin.category_updated', 'category', id, {
    fields: Object.keys(values),
  })
  return { ok: true }
}

export async function listTags(env: Env) {
  const db = createDb(env)
  const rows = await db.select({
    id: tags.id,
    slug: tags.slug,
    name: tags.name,
    description: tags.description,
    createdAt: tags.createdAt,
    usageCount: sql<number>`(SELECT count(*) FROM ${problemTags} WHERE ${problemTags.tagId} = ${tags.id})`,
  }).from(tags).orderBy(tags.name)
  return { items: rows.map((row) => ({ ...row, usageCount: Number(row.usageCount) })) }
}

export async function createTag(env: Env, input: TagCreateInput, admin: User) {
  const db = createDb(env)
  const existing = await db.select({ id: tags.id }).from(tags).where(eq(tags.slug, input.slug)).get()
  if (existing) throw new AdminServiceError(409, 'TAG_EXISTS', 'Tag slug already exists')
  const id = crypto.randomUUID()
  await db.insert(tags).values({
    id,
    slug: input.slug,
    name: input.name,
    description: input.description ?? null,
    createdAt: new Date().toISOString(),
  })
  await audit(db, admin.id, 'admin.tag_created', 'tag', id, { slug: input.slug })
  return { tag: { id, slug: input.slug, name: input.name } }
}

export async function mergeTags(env: Env, input: TagMergeInput, admin: User) {
  const db = createDb(env)
  if (input.source_id === input.target_id) {
    throw new AdminServiceError(400, 'SAME_TAG', 'Source and target tags must be different')
  }
  const source = await db.select().from(tags).where(eq(tags.id, input.source_id)).get()
  const target = await db.select().from(tags).where(eq(tags.id, input.target_id)).get()
  if (!source || !target) throw new AdminServiceError(404, 'TAG_NOT_FOUND', 'Tag not found')

  // 先迁移关联，再删除源标签；主键冲突时忽略重复关联。
  // 每一步都可安全重试：中途失败后再次执行不会产生重复关联或丢失关联。
  await db.run(sql`
    INSERT OR IGNORE INTO problem_tags (problem_id, tag_id, created_at)
    SELECT problem_id, ${target.id}, created_at FROM problem_tags WHERE tag_id = ${source.id}
  `)
  await db.run(sql`DELETE FROM problem_tags WHERE tag_id = ${source.id}`)
  await db.delete(tags).where(eq(tags.id, source.id))
  await audit(db, admin.id, 'admin.tag_merged', 'tag', source.id, {
    targetId: target.id, sourceName: source.name, targetName: target.name,
  })
  return { ok: true, target: { id: target.id, name: target.name } }
}

export async function listDeletionRequests(env: Env, status: 'pending' | 'cancelled' | 'completed') {
  const db = createDb(env)
  const rows = await db.select({
    id: accountDeletionRequests.id,
    userId: accountDeletionRequests.userId,
    reason: accountDeletionRequests.reason,
    status: accountDeletionRequests.status,
    note: accountDeletionRequests.note,
    processedAt: accountDeletionRequests.processedAt,
    createdAt: accountDeletionRequests.createdAt,
    username: users.username,
    email: users.email,
    displayName: users.displayName,
  }).from(accountDeletionRequests)
    .innerJoin(users, eq(users.id, accountDeletionRequests.userId))
    .where(eq(accountDeletionRequests.status, status))
    .orderBy(desc(accountDeletionRequests.createdAt))
    .limit(100)
  return { items: rows }
}
