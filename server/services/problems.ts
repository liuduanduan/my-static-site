import { and, asc, desc, eq, inArray, isNull, like, or, sql, type SQL } from 'drizzle-orm'
import { createDb, type Database } from '../db'
import {
  auditLogs, bookmarks, categories, comments, problems, problemTags,
  solutions, tags, users, verificationRecords, votes, type User,
} from '../db/schema'
import type { Env } from '../types/env'
import type {
  CreateProblemInput, ProblemListQuery, ProblemStatus, UpdateProblemInput,
} from '../validators/problems'
import { recordContribution } from './contributions'

type ProblemErrorStatus = 400 | 403 | 404 | 409 | 410

export class ProblemServiceError extends Error {
  constructor(
    public readonly status: ProblemErrorStatus,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ProblemServiceError'
  }
}

interface ProblemQueryRow {
  id: string
  authorId: string
  categoryId: string | null
  title: string
  content: string
  originalLanguage: string
  imageUrl: string | null
  status: ProblemStatus
  viewsCount: number
  acceptedSolutionId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  authorUsername: string
  authorDisplayName: string
  authorAvatarUrl: string | null
  categorySlug: string | null
  categoryName: string | null
  categoryTranslations: string | null
  solutionCount: number
  commentCount: number
  voteScore: number
  bookmarkCount: number
  viewerBookmarked: number
}

const solutionCount = sql<number>`(SELECT count(*) FROM ${solutions} WHERE ${solutions.problemId} = ${problems.id} AND ${solutions.deletedAt} IS NULL)`
const commentCount = sql<number>`(SELECT count(*) FROM ${comments} WHERE ${comments.problemId} = ${problems.id} AND ${comments.deletedAt} IS NULL)`
const voteScore = sql<number>`coalesce((SELECT sum(${votes.value}) FROM ${votes} WHERE ${votes.targetType} = 'problem' AND ${votes.targetId} = ${problems.id}), 0)`
const bookmarkCount = sql<number>`(SELECT count(*) FROM ${bookmarks} WHERE ${bookmarks.problemId} = ${problems.id})`

function selectedProblem(
  content: SQL<string> | typeof problems.body = problems.body,
  viewerId?: string,
) {
  return {
    id: problems.id,
    authorId: problems.authorId,
    categoryId: problems.categoryId,
    title: problems.title,
    content,
    originalLanguage: problems.originalLanguage,
    imageUrl: problems.imageUrl,
    status: problems.status,
    viewsCount: problems.viewsCount,
    acceptedSolutionId: problems.acceptedSolutionId,
    createdAt: problems.createdAt,
    updatedAt: problems.updatedAt,
    deletedAt: problems.deletedAt,
    authorUsername: users.username,
    authorDisplayName: users.displayName,
    authorAvatarUrl: users.avatarUrl,
    categorySlug: categories.slug,
    categoryName: categories.name,
    categoryTranslations: categories.nameTranslations,
    solutionCount: solutionCount.as('solution_count'),
    commentCount: commentCount.as('comment_count'),
    voteScore: voteScore.as('vote_score'),
    bookmarkCount: bookmarkCount.as('bookmark_count'),
    viewerBookmarked: (viewerId
      ? sql<number>`EXISTS (SELECT 1 FROM ${bookmarks} b WHERE b.problem_id = ${problems.id} AND b.user_id = ${viewerId})`
      : sql<number>`0`).as('viewer_bookmarked'),
  }
}

function canManage(user: User | undefined, authorId: string) {
  return Boolean(user && (user.id === authorId || user.role === 'admin'))
}

function translations(value: string | null): Record<string, string> {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
  } catch {
    return {}
  }
}

async function tagsForProblems(db: Database, problemIds: string[]) {
  const result = new Map<string, { id: string; slug: string; name: string }[]>()
  if (!problemIds.length) return result
  const rows = await db.select({
    problemId: problemTags.problemId,
    id: tags.id,
    slug: tags.slug,
    name: tags.name,
  }).from(problemTags).innerJoin(tags, eq(tags.id, problemTags.tagId))
    .where(inArray(problemTags.problemId, problemIds)).orderBy(asc(tags.name))
  for (const row of rows) {
    const list = result.get(row.problemId) ?? []
    list.push({ id: row.id, slug: row.slug, name: row.name })
    result.set(row.problemId, list)
  }
  return result
}

function toDto(row: ProblemQueryRow, tagList: { id: string; slug: string; name: string }[], viewer?: User, full = false) {
  const manager = canManage(viewer, row.authorId)
  return {
    id: row.id,
    title: row.title,
    content: full ? row.content : row.content.slice(0, 280),
    originalLanguage: row.originalLanguage,
    imageUrl: row.imageUrl,
    status: row.status,
    viewsCount: row.viewsCount,
    acceptedSolutionId: row.acceptedSolutionId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(manager ? { deletedAt: row.deletedAt } : {}),
    author: {
      id: row.authorId,
      username: row.authorUsername,
      displayName: row.authorDisplayName,
      avatarUrl: row.authorAvatarUrl,
    },
    category: row.categoryId && row.categorySlug && row.categoryName ? {
      id: row.categoryId,
      slug: row.categorySlug,
      name: row.categoryName,
      nameTranslations: translations(row.categoryTranslations),
    } : null,
    tags: tagList,
    stats: {
      solutions: Number(row.solutionCount),
      comments: Number(row.commentCount),
      votes: Number(row.voteScore),
      bookmarks: Number(row.bookmarkCount),
    },
    canManage: manager,
    isAuthor: viewer?.id === row.authorId,
    viewerBookmarked: Boolean(row.viewerBookmarked),
  }
}

function searchPattern(value: string) {
  return `%${value.replace(/[\\%_]/g, (character) => `\\${character}`)}%`
}

function filters(query: ProblemListQuery, mineAuthorId?: string): SQL[] {
  const conditions: SQL[] = [isNull(problems.deletedAt), isNull(users.deletedAt)]
  if (mineAuthorId) conditions.push(eq(problems.authorId, mineAuthorId))
  if (query.category_id) conditions.push(eq(problems.categoryId, query.category_id))
  if (query.status) conditions.push(eq(problems.status, query.status))
  if (query.q) {
    const pattern = searchPattern(query.q)
    const matches = like(problems.title, pattern)
    const contentMatches = like(problems.body, pattern)
    conditions.push(or(matches, contentMatches, sql`EXISTS (
      SELECT 1 FROM ${problemTags} INNER JOIN ${tags} ON ${tags.id} = ${problemTags.tagId}
      WHERE ${problemTags.problemId} = ${problems.id} AND ${tags.name} LIKE ${pattern} ESCAPE '\\'
    )`)!)
  }
  if (query.tag) {
    conditions.push(sql`EXISTS (
      SELECT 1 FROM ${problemTags}
      WHERE ${problemTags.problemId} = ${problems.id} AND ${problemTags.tagId} = ${query.tag}
    )`)
  }
  return conditions
}

export async function listProblems(env: Env, query: ProblemListQuery, viewer?: User, mine = false) {
  const db = createDb(env)
  const conditions = filters(query, mine ? viewer?.id : undefined)
  const where = and(...conditions)
  const [totalRow] = await db.select({ total: sql<number>`count(*)` })
    .from(problems).innerJoin(users, eq(users.id, problems.authorId)).where(where)
  const total = Number(totalRow?.total ?? 0)
  const excerpt = sql<string>`substr(${problems.body}, 1, 281)`
  let statement = db.select(selectedProblem(excerpt, viewer?.id)).from(problems)
    .innerJoin(users, eq(users.id, problems.authorId))
    .leftJoin(categories, eq(categories.id, problems.categoryId))
    .where(where)
    .$dynamic()
  if (query.sort === 'popular') {
    statement = statement.orderBy(
      desc(sql`(${problems.viewsCount} + ${solutionCount} * 3 + ${voteScore} * 2)`),
      desc(problems.createdAt), desc(problems.id),
    )
  } else {
    statement = statement.orderBy(desc(problems.createdAt), desc(problems.id))
  }
  const rows = await statement.limit(query.limit).offset((query.page - 1) * query.limit)
  const tagMap = await tagsForProblems(db, rows.map((row) => row.id))
  return {
    items: rows.map((row) => toDto(row, tagMap.get(row.id) ?? [], viewer)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  }
}

async function loadProblem(env: Env, id: string, viewer?: User, incrementView = false) {
  const db = createDb(env)
  const row = await db.select(selectedProblem(problems.body, viewer?.id)).from(problems)
    .innerJoin(users, eq(users.id, problems.authorId))
    .leftJoin(categories, eq(categories.id, problems.categoryId))
    .where(eq(problems.id, id)).get()
  if (!row) throw new ProblemServiceError(404, 'PROBLEM_NOT_FOUND', 'Problem not found')
  if (row.deletedAt && !canManage(viewer, row.authorId)) {
    throw new ProblemServiceError(404, 'PROBLEM_NOT_FOUND', 'Problem not found')
  }
  if (incrementView && !row.deletedAt) {
    await db.update(problems).set({ viewsCount: sql`${problems.viewsCount} + 1` })
      .where(and(eq(problems.id, id), isNull(problems.deletedAt)))
    row.viewsCount += 1
  }
  const tagMap = await tagsForProblems(db, [id])
  return toDto(row, tagMap.get(id) ?? [], viewer, true)
}

export async function getProblem(env: Env, id: string, viewer?: User) {
  return loadProblem(env, id, viewer, true)
}

async function validateCategory(db: Database, id: string) {
  const category = await db.select({ id: categories.id }).from(categories)
    .where(and(eq(categories.id, id), eq(categories.isActive, 1))).get()
  if (!category) throw new ProblemServiceError(400, 'INVALID_CATEGORY', 'Category does not exist or is inactive')
}

async function validateTags(db: Database, ids: string[]) {
  if (!ids.length) return
  const rows = await db.select({ id: tags.id }).from(tags).where(inArray(tags.id, ids))
  if (rows.length !== ids.length) {
    throw new ProblemServiceError(400, 'INVALID_TAGS', 'One or more tags do not exist')
  }
}

async function audit(db: Database, actorId: string, action: string, problemId: string, detail: Record<string, unknown>) {
  await db.insert(auditLogs).values({
    id: crypto.randomUUID(), actorId, action, targetType: 'problem', targetId: problemId,
    detail: JSON.stringify(detail), createdAt: new Date().toISOString(),
  })
}

export async function createProblem(env: Env, input: CreateProblemInput, actor: User) {
  const db = createDb(env)
  await validateCategory(db, input.category_id)
  await validateTags(db, input.tags)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db.insert(problems).values({
    id, authorId: actor.id, categoryId: input.category_id, title: input.title, body: input.content,
    originalLanguage: input.language, imageUrl: input.image_url ?? null,
    status: 'open', viewsCount: 0, createdAt: now, updatedAt: now,
  })
  if (input.tags.length) {
    await db.insert(problemTags).values(input.tags.map((tagId) => ({ problemId: id, tagId, createdAt: now })))
  }
  await audit(db, actor.id, 'problem.created', id, { language: input.language })
  await recordContribution(env, {
    userId: actor.id, eventType: 'problem.created', targetType: 'problem', targetId: id,
  })
  return loadProblem(env, id, actor)
}

const transitions: Record<ProblemStatus, readonly ProblemStatus[]> = {
  open: ['open', 'in_progress', 'unresolved'],
  in_progress: ['in_progress', 'open', 'unresolved', 'solved'],
  unresolved: ['unresolved', 'open', 'in_progress'],
  solved: ['solved', 'in_progress'],
}

function nextVersion(previous: string) {
  return new Date(Math.max(Date.now(), Date.parse(previous) + 1)).toISOString()
}

async function ownedProblem(db: Database, id: string, actor: User) {
  const problem = await db.select().from(problems).where(eq(problems.id, id)).get()
  if (!problem) throw new ProblemServiceError(404, 'PROBLEM_NOT_FOUND', 'Problem not found')
  if (!canManage(actor, problem.authorId)) {
    throw new ProblemServiceError(403, 'FORBIDDEN', 'Only the author or an administrator can manage this problem')
  }
  if (problem.deletedAt) throw new ProblemServiceError(410, 'PROBLEM_DELETED', 'Deleted problems cannot be modified')
  return problem
}

export async function updateProblem(env: Env, id: string, input: UpdateProblemInput, actor: User) {
  const db = createDb(env)
  const current = await ownedProblem(db, id, actor)
  if (input.status === 'solved') {
    if (!current.acceptedSolutionId) {
      throw new ProblemServiceError(409, 'ACCEPTED_SOLUTION_REQUIRED', 'A problem requires an accepted solution before it can be solved')
    }
    const accepted = await db.select({ id: solutions.id }).from(solutions).where(and(
      eq(solutions.id, current.acceptedSolutionId), eq(solutions.problemId, id), isNull(solutions.deletedAt),
    )).get()
    if (!accepted) throw new ProblemServiceError(409, 'ACCEPTED_SOLUTION_INVALID', 'The accepted solution is not available for this problem')
    const verified = await db.select({ id: verificationRecords.id }).from(verificationRecords)
      .where(and(
        eq(verificationRecords.solutionId, current.acceptedSolutionId),
        eq(verificationRecords.result, 'passed'),
        eq(verificationRecords.platformStatus, 'confirmed'),
      )).get()
    if (!verified) {
      throw new ProblemServiceError(409, 'VERIFICATION_REQUIRED', 'The accepted solution requires a platform-confirmed passed verification before the problem can be solved')
    }
  }
  if (input.status && !transitions[current.status].includes(input.status)) {
    throw new ProblemServiceError(409, 'INVALID_STATUS_TRANSITION', `Cannot change status from ${current.status} to ${input.status}`)
  }
  if (input.category_id) await validateCategory(db, input.category_id)
  if (input.tags) await validateTags(db, input.tags)

  const updatedAt = nextVersion(current.updatedAt)
  const values: Partial<typeof problems.$inferInsert> = { updatedAt }
  if (input.title !== undefined) values.title = input.title
  if (input.content !== undefined) values.body = input.content
  if (input.category_id !== undefined) values.categoryId = input.category_id
  if (input.language !== undefined) values.originalLanguage = input.language
  if (input.image_url !== undefined) values.imageUrl = input.image_url || null
  if (input.status !== undefined) values.status = input.status
  const updated = await db.update(problems).set(values).where(and(
    eq(problems.id, id), eq(problems.updatedAt, input.expected_updated_at), isNull(problems.deletedAt),
  )).returning({ id: problems.id })
  if (!updated.length) throw new ProblemServiceError(409, 'VERSION_CONFLICT', 'The problem was modified by another request')
  if (input.tags) {
    await db.delete(problemTags).where(eq(problemTags.problemId, id))
    if (input.tags.length) {
      await db.insert(problemTags).values(input.tags.map((tagId) => ({ problemId: id, tagId, createdAt: updatedAt })))
    }
  }
  await audit(db, actor.id, input.status ? 'problem.status_changed' : 'problem.updated', id, {
    ...(input.status ? { from: current.status, to: input.status } : {}),
    fields: Object.keys(values).filter((key) => key !== 'updatedAt'),
  })
  return loadProblem(env, id, actor)
}

export async function deleteProblem(env: Env, id: string, actor: User) {
  const db = createDb(env)
  const current = await ownedProblem(db, id, actor)
  const now = nextVersion(current.updatedAt)
  await db.update(problems).set({ deletedAt: now, updatedAt: now })
    .where(and(eq(problems.id, id), isNull(problems.deletedAt)))
  await audit(db, actor.id, 'problem.deleted', id, { previousStatus: current.status })
}

export async function getProblemMetadata(env: Env) {
  const db = createDb(env)
  const [categoryRows, tagRows] = await Promise.all([
    db.select().from(categories).where(eq(categories.isActive, 1))
      .orderBy(asc(categories.sortOrder), asc(categories.slug)),
    db.select({ id: tags.id, slug: tags.slug, name: tags.name }).from(tags).orderBy(asc(tags.name)).limit(500),
  ])
  return {
    categories: categoryRows.map((category) => ({
      id: category.id, slug: category.slug, name: category.name,
      nameTranslations: translations(category.nameTranslations),
    })),
    tags: tagRows,
  }
}
