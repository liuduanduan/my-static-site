import { and, count, desc, eq, isNull } from 'drizzle-orm'
import { createDb } from '../db'
import {
  bookmarks, categories, problems, solutionBookmarks, solutions, users,
  type User,
} from '../db/schema'
import type { Env } from '../types/env'
import { audit } from '../utils/audit'
import type { BookmarkListQuery } from '../validators/community'

export class BookmarkServiceError extends Error {
  constructor(
    public readonly status: 404 | 409,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'BookmarkServiceError'
  }
}

export async function toggleProblemBookmark(env: Env, problemId: string, actor: User) {
  const db = createDb(env)
  const problem = await db.select({ id: problems.id }).from(problems)
    .where(and(eq(problems.id, problemId), isNull(problems.deletedAt))).get()
  if (!problem) throw new BookmarkServiceError(404, 'PROBLEM_NOT_FOUND', 'Problem not found')

  const existing = await db.select({ id: bookmarks.id }).from(bookmarks)
    .where(and(eq(bookmarks.userId, actor.id), eq(bookmarks.problemId, problemId))).get()
  let bookmarked: boolean
  if (existing) {
    await db.delete(bookmarks).where(eq(bookmarks.id, existing.id))
    bookmarked = false
  } else {
    await db.insert(bookmarks).values({
      id: crypto.randomUUID(),
      userId: actor.id,
      problemId,
      createdAt: new Date().toISOString(),
    }).onConflictDoNothing()
    bookmarked = true
  }
  const [totalRow] = await db.select({ total: count() }).from(bookmarks)
    .where(eq(bookmarks.problemId, problemId))
  await audit(db, actor.id, bookmarked ? 'bookmark.problem_added' : 'bookmark.problem_removed',
    'problem', problemId, {})
  return { bookmarked, count: Number(totalRow?.total ?? 0) }
}

export async function toggleSolutionBookmark(env: Env, solutionId: string, actor: User) {
  const db = createDb(env)
  const solution = await db.select({ id: solutions.id })
    .from(solutions)
    .innerJoin(problems, eq(problems.id, solutions.problemId))
    .where(and(
      eq(solutions.id, solutionId),
      isNull(solutions.deletedAt),
      isNull(problems.deletedAt),
    )).get()
  if (!solution) throw new BookmarkServiceError(404, 'SOLUTION_NOT_FOUND', 'Solution not found')

  const existing = await db.select({ id: solutionBookmarks.id }).from(solutionBookmarks)
    .where(and(
      eq(solutionBookmarks.userId, actor.id),
      eq(solutionBookmarks.solutionId, solutionId),
    )).get()
  let bookmarked: boolean
  if (existing) {
    await db.delete(solutionBookmarks).where(eq(solutionBookmarks.id, existing.id))
    bookmarked = false
  } else {
    await db.insert(solutionBookmarks).values({
      id: crypto.randomUUID(),
      userId: actor.id,
      solutionId,
      createdAt: new Date().toISOString(),
    }).onConflictDoNothing()
    bookmarked = true
  }
  await audit(db, actor.id, bookmarked ? 'bookmark.solution_added' : 'bookmark.solution_removed',
    'solution', solutionId, {})
  return { bookmarked }
}

export async function listProblemBookmarks(env: Env, actor: User, query: BookmarkListQuery) {
  const db = createDb(env)
  const where = and(eq(bookmarks.userId, actor.id), isNull(problems.deletedAt))
  const [totalRow] = await db.select({ total: count() }).from(bookmarks)
    .innerJoin(problems, eq(problems.id, bookmarks.problemId)).where(where)
  const total = Number(totalRow?.total ?? 0)
  const rows = await db.select({
    id: problems.id,
    title: problems.title,
    status: problems.status,
    createdAt: problems.createdAt,
    categoryName: categories.name,
    authorUsername: users.username,
    authorDisplayName: users.displayName,
    bookmarkedAt: bookmarks.createdAt,
  }).from(bookmarks)
    .innerJoin(problems, eq(problems.id, bookmarks.problemId))
    .innerJoin(users, eq(users.id, problems.authorId))
    .leftJoin(categories, eq(categories.id, problems.categoryId))
    .where(where)
    .orderBy(desc(bookmarks.createdAt))
    .limit(query.limit)
    .offset((query.page - 1) * query.limit)
  return {
    items: rows.map((row) => ({ ...row, bookmarkedAt: row.bookmarkedAt })),
    pagination: {
      page: query.page, limit: query.limit, total,
      totalPages: Math.ceil(total / query.limit),
    },
  }
}

export async function listSolutionBookmarks(env: Env, actor: User, query: BookmarkListQuery) {
  const db = createDb(env)
  const where = and(
    eq(solutionBookmarks.userId, actor.id),
    isNull(solutions.deletedAt),
    isNull(problems.deletedAt),
  )
  const [totalRow] = await db.select({ total: count() }).from(solutionBookmarks)
    .innerJoin(solutions, eq(solutions.id, solutionBookmarks.solutionId))
    .innerJoin(problems, eq(problems.id, solutions.problemId)).where(where)
  const total = Number(totalRow?.total ?? 0)
  const rows = await db.select({
    id: solutions.id,
    title: solutions.title,
    status: solutions.status,
    problemId: solutions.problemId,
    problemTitle: problems.title,
    bookmarkedAt: solutionBookmarks.createdAt,
  }).from(solutionBookmarks)
    .innerJoin(solutions, eq(solutions.id, solutionBookmarks.solutionId))
    .innerJoin(problems, eq(problems.id, solutions.problemId))
    .where(where)
    .orderBy(desc(solutionBookmarks.createdAt))
    .limit(query.limit)
    .offset((query.page - 1) * query.limit)
  return {
    items: rows,
    pagination: {
      page: query.page, limit: query.limit, total,
      totalPages: Math.ceil(total / query.limit),
    },
  }
}

export async function isSolutionBookmarked(env: Env, solutionId: string, userId?: string) {
  if (!userId) return false
  const row = await createDb(env).select({ id: solutionBookmarks.id }).from(solutionBookmarks)
    .where(and(
      eq(solutionBookmarks.userId, userId),
      eq(solutionBookmarks.solutionId, solutionId),
    )).get()
  return Boolean(row)
}
