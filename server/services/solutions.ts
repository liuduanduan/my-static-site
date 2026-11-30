import { and, asc, desc, eq, isNull, or, sql, type SQL } from 'drizzle-orm'
import { createDb, type Database } from '../db'
import {
  auditLogs, comments, problems, solutions, solutionBookmarks, users,
  verificationRecords, votes, type User,
} from '../db/schema'
import type { Env } from '../types/env'
import {
  type CommentCreateInput, type CommentUpdateInput, type CreateSolutionInput,
  type SolutionListQuery, type UpdateSolutionInput, type VerificationCreateInput,
  type VerificationReviewInput,
} from '../validators/solutions'
import { recordContribution } from './contributions'
import { notify } from './notifications'

type SolutionErrorStatus = 400 | 403 | 404 | 409 | 410

export class SolutionServiceError extends Error {
  constructor(
    public readonly status: SolutionErrorStatus,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'SolutionServiceError'
  }
}

interface ProblemRow {
  id: string
  authorId: string
  title: string
  status: 'open' | 'in_progress' | 'solved' | 'unresolved'
  acceptedSolutionId: string | null
  deletedAt: string | null
}

interface SolutionRow {
  id: string
  problemId: string
  authorId: string
  title: string | null
  body: string
  steps: string | null
  originalLanguage: string
  status: 'proposed' | 'testing' | 'verified' | 'failed'
  acceptedAt: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  authorUsername: string
  authorDisplayName: string
  authorAvatarUrl: string | null
  voteScore: number
  commentCount: number
  verificationCount: number
  passedCount: number
  failedCount: number
  partialCount: number
  confirmedPassedCount: number
  viewerVote: number | null
  viewerVerificationId: string | null
  viewerBookmarked: number
}

function nextVersion(previous: string) {
  return new Date(Math.max(Date.now(), Date.parse(previous) + 1)).toISOString()
}

function parseSteps(value: string | null): string[] {
  if (!value) return []
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is string => typeof item === 'string')
  } catch {
    return []
  }
}

function canManage(user: User | undefined, authorId: string) {
  return Boolean(user && (user.id === authorId || user.role === 'admin'))
}

async function audit(
  db: Database,
  actorId: string | null,
  action: string,
  targetType: string,
  targetId: string,
  detail: Record<string, unknown>,
) {
  await db.insert(auditLogs).values({
    id: crypto.randomUUID(),
    actorId,
    action,
    targetType,
    targetId,
    detail: JSON.stringify(detail),
    createdAt: new Date().toISOString(),
  })
}

async function loadProblem(db: Database, problemId: string): Promise<ProblemRow> {
  const row = await db.select({
    id: problems.id,
    authorId: problems.authorId,
    title: problems.title,
    status: problems.status,
    acceptedSolutionId: problems.acceptedSolutionId,
    deletedAt: problems.deletedAt,
  }).from(problems).where(eq(problems.id, problemId)).get()
  if (!row) throw new SolutionServiceError(404, 'PROBLEM_NOT_FOUND', 'Problem not found')
  return row
}

async function loadActiveProblem(db: Database, problemId: string): Promise<ProblemRow> {
  const problem = await loadProblem(db, problemId)
  if (problem.deletedAt) throw new SolutionServiceError(404, 'PROBLEM_NOT_FOUND', 'Problem not found')
  return problem
}

function voteScoreExpr() {
  return sql<number>`coalesce((SELECT sum(v.value) FROM ${votes} v WHERE v.target_type = 'solution' AND v.target_id = ${solutions.id}), 0)`
}

function countExpr(where: SQL) {
  return sql<number>`(SELECT count(*) FROM ${verificationRecords} v WHERE ${where})`
}

function solutionColumns(viewerId?: string) {
  return {
    id: solutions.id,
    problemId: solutions.problemId,
    authorId: solutions.authorId,
    title: solutions.title,
    body: solutions.body,
    steps: solutions.steps,
    originalLanguage: solutions.originalLanguage,
    status: solutions.status,
    acceptedAt: solutions.acceptedAt,
    createdAt: solutions.createdAt,
    updatedAt: solutions.updatedAt,
    deletedAt: solutions.deletedAt,
    authorUsername: users.username,
    authorDisplayName: users.displayName,
    authorAvatarUrl: users.avatarUrl,
    voteScore: voteScoreExpr().as('vote_score'),
    commentCount: sql<number>`(SELECT count(*) FROM ${comments} c WHERE c.solution_id = ${solutions.id} AND c.deleted_at IS NULL)`.as('comment_count'),
    verificationCount: countExpr(sql`v.solution_id = ${solutions.id}`).as('verification_count'),
    passedCount: countExpr(sql`v.solution_id = ${solutions.id} AND v.result = 'passed'`).as('passed_count'),
    failedCount: countExpr(sql`v.solution_id = ${solutions.id} AND v.result = 'failed'`).as('failed_count'),
    partialCount: countExpr(sql`v.solution_id = ${solutions.id} AND v.result = 'partial'`).as('partial_count'),
    confirmedPassedCount: countExpr(sql`v.solution_id = ${solutions.id} AND v.result = 'passed' AND v.platform_status = 'confirmed'`).as('confirmed_passed_count'),
    viewerVote: viewerId
      ? sql<number | null>`(SELECT v.value FROM ${votes} v WHERE v.target_type = 'solution' AND v.target_id = ${solutions.id} AND v.user_id = ${viewerId})`.as('viewer_vote')
      : sql<number | null>`NULL`.as('viewer_vote'),
    viewerVerificationId: viewerId
      ? sql<string | null>`(SELECT v.id FROM ${verificationRecords} v WHERE v.solution_id = ${solutions.id} AND v.verifier_id = ${viewerId})`.as('viewer_verification_id')
      : sql<string | null>`NULL`.as('viewer_verification_id'),
    viewerBookmarked: viewerId
      ? sql<number>`EXISTS (SELECT 1 FROM ${solutionBookmarks} b WHERE b.solution_id = ${solutions.id} AND b.user_id = ${viewerId})`.as('viewer_bookmarked')
      : sql<number>`0`.as('viewer_bookmarked'),
  }
}

function toSolutionDto(row: SolutionRow, problem: ProblemRow, viewer?: User) {
  const manager = canManage(viewer, row.authorId)
  const accepted = problem.acceptedSolutionId === row.id
  return {
    id: row.id,
    problemId: row.problemId,
    title: row.title,
    body: row.body,
    steps: parseSteps(row.steps),
    originalLanguage: row.originalLanguage,
    status: row.status,
    accepted,
    acceptedAt: row.acceptedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(manager ? { deletedAt: row.deletedAt } : {}),
    author: {
      id: row.authorId,
      username: row.authorUsername,
      displayName: row.authorDisplayName,
      avatarUrl: row.authorAvatarUrl,
    },
    stats: {
      votes: Number(row.voteScore),
      comments: Number(row.commentCount),
      verifications: {
        total: Number(row.verificationCount),
        passed: Number(row.passedCount),
        failed: Number(row.failedCount),
        partial: Number(row.partialCount),
        confirmedPassed: Number(row.confirmedPassedCount),
      },
    },
    viewerVote: row.viewerVote === null || row.viewerVote === undefined ? null : Number(row.viewerVote),
    viewerVerificationId: row.viewerVerificationId ?? null,
    viewerBookmarked: Boolean(row.viewerBookmarked),
    canManage: manager,
    canVote: Boolean(viewer && viewer.id !== row.authorId && !row.deletedAt),
    canAccept: Boolean(
      viewer && viewer.id === problem.authorId && !accepted &&
      !row.deletedAt && problem.status !== 'solved' && !problem.deletedAt,
    ),
    canVerify: Boolean(
      viewer && viewer.id !== row.authorId && viewer.id !== problem.authorId &&
      !row.deletedAt && !row.viewerVerificationId,
    ),
  }
}

export async function listSolutions(
  env: Env,
  problemId: string,
  query: SolutionListQuery,
  viewer?: User,
) {
  const db = createDb(env)
  const problem = await loadActiveProblem(db, problemId)
  const where = and(eq(solutions.problemId, problemId), isNull(solutions.deletedAt))
  const [totalRow] = await db.select({ total: sql<number>`count(*)` }).from(solutions).where(where)
  const total = Number(totalRow?.total ?? 0)

  const order = query.sort === 'votes'
    ? [desc(voteScoreExpr()), desc(solutions.createdAt), desc(solutions.id)]
    : [desc(solutions.createdAt), desc(solutions.id)]

  const rows = await db.select(solutionColumns(viewer?.id)).from(solutions)
    .innerJoin(users, eq(users.id, solutions.authorId))
    .where(where)
    .orderBy(...order)
    .limit(query.limit)
    .offset((query.page - 1) * query.limit)

  return {
    items: rows.map((row) => toSolutionDto(row as SolutionRow, problem, viewer)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  }
}

export async function getSolution(env: Env, id: string, viewer?: User) {
  const db = createDb(env)
  const row = await db.select(solutionColumns(viewer?.id)).from(solutions)
    .innerJoin(users, eq(users.id, solutions.authorId))
    .where(eq(solutions.id, id)).get()
  if (!row) throw new SolutionServiceError(404, 'SOLUTION_NOT_FOUND', 'Solution not found')
  const problem = await loadProblem(db, row.problemId)
  if (problem.deletedAt || (row.deletedAt && !canManage(viewer, row.authorId))) {
    throw new SolutionServiceError(404, 'SOLUTION_NOT_FOUND', 'Solution not found')
  }
  const problemAuthor = await db.select({
    username: users.username,
    displayName: users.displayName,
    avatarUrl: users.avatarUrl,
  }).from(users).where(eq(users.id, problem.authorId)).get()
  return {
    solution: toSolutionDto(row as SolutionRow, problem, viewer),
    problem: {
      id: problem.id,
      title: problem.title,
      status: problem.status,
      acceptedSolutionId: problem.acceptedSolutionId,
      author: {
        id: problem.authorId,
        username: problemAuthor?.username ?? '',
        displayName: problemAuthor?.displayName ?? '',
        avatarUrl: problemAuthor?.avatarUrl ?? null,
      },
    },
  }
}

async function loadSolutionWithProblem(db: Database, id: string) {
  const row = await db.select({ solution: solutions, problem: problems })
    .from(solutions)
    .innerJoin(problems, eq(problems.id, solutions.problemId))
    .where(eq(solutions.id, id)).get()
  if (!row) throw new SolutionServiceError(404, 'SOLUTION_NOT_FOUND', 'Solution not found')
  return row
}

export async function createSolution(
  env: Env,
  problemId: string,
  input: CreateSolutionInput,
  actor: User,
) {
  const db = createDb(env)
  const problem = await loadActiveProblem(db, problemId)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db.insert(solutions).values({
    id,
    problemId,
    authorId: actor.id,
    title: input.title,
    body: input.content,
    steps: JSON.stringify(input.steps),
    originalLanguage: input.language,
    status: 'proposed',
    createdAt: now,
    updatedAt: now,
  })
  if (problem.status === 'open') {
    const promoted = await db.update(problems).set({
      status: 'in_progress',
      updatedAt: now,
    }).where(and(
      eq(problems.id, problemId), eq(problems.status, 'open'), isNull(problems.deletedAt),
    )).returning({ id: problems.id })
    if (promoted.length) {
      await audit(db, actor.id, 'problem.status_changed', 'problem', problemId, {
        from: 'open', to: 'in_progress', reason: 'solution.submitted', solutionId: id,
      })
    }
  }
  await audit(db, actor.id, 'solution.created', 'solution', id, {
    problemId, language: input.language, stepCount: input.steps.length,
  })
  await recordContribution(env, {
    userId: actor.id, eventType: 'solution.created', targetType: 'solution', targetId: id,
  })
  await notify(db, {
    userId: problem.authorId,
    actorId: actor.id,
    type: 'problem.solution_created',
    targetType: 'solution',
    targetId: id,
    data: { problemId, title: input.title },
  })
  return getSolution(env, id, actor)
}

export async function updateSolution(
  env: Env,
  id: string,
  input: UpdateSolutionInput,
  actor: User,
) {
  const db = createDb(env)
  const row = await loadSolutionWithProblem(db, id)
  if (row.solution.deletedAt) {
    throw new SolutionServiceError(410, 'SOLUTION_DELETED', 'Deleted solutions cannot be modified')
  }
  if (row.problem.deletedAt) {
    throw new SolutionServiceError(410, 'PROBLEM_DELETED', 'Solutions of a deleted problem cannot be modified')
  }
  if (!canManage(actor, row.solution.authorId)) {
    throw new SolutionServiceError(403, 'FORBIDDEN', 'Only the author or an administrator can manage this solution')
  }
  if (row.problem.acceptedSolutionId === id) {
    throw new SolutionServiceError(409, 'SOLUTION_ACCEPTED', 'Accepted solutions cannot be edited')
  }
  if (row.solution.status === 'verified') {
    throw new SolutionServiceError(409, 'SOLUTION_VERIFIED', 'Verified solutions cannot be edited')
  }

  const values: Partial<typeof solutions.$inferInsert> = { updatedAt: nextVersion(row.solution.updatedAt) }
  if (input.title !== undefined) values.title = input.title
  if (input.content !== undefined) values.body = input.content
  if (input.steps !== undefined) values.steps = JSON.stringify(input.steps)
  if (input.language !== undefined) values.originalLanguage = input.language

  const updated = await db.update(solutions).set(values).where(and(
    eq(solutions.id, id),
    eq(solutions.updatedAt, input.expected_updated_at),
    isNull(solutions.deletedAt),
  )).returning({ id: solutions.id })
  if (!updated.length) {
    throw new SolutionServiceError(409, 'VERSION_CONFLICT', 'The solution was modified by another request')
  }
  await audit(db, actor.id, 'solution.updated', 'solution', id, {
    fields: Object.keys(values).filter((key) => key !== 'updatedAt'),
  })
  return getSolution(env, id, actor)
}

export async function deleteSolution(env: Env, id: string, actor: User) {
  const db = createDb(env)
  const row = await loadSolutionWithProblem(db, id)
  if (!canManage(actor, row.solution.authorId)) {
    throw new SolutionServiceError(403, 'FORBIDDEN', 'Only the author or an administrator can delete this solution')
  }
  if (row.solution.deletedAt) return { ok: true }
  if (row.problem.acceptedSolutionId === id) {
    throw new SolutionServiceError(409, 'SOLUTION_ACCEPTED', 'Accepted solutions cannot be deleted')
  }
  const now = nextVersion(row.solution.updatedAt)
  await db.update(solutions).set({ deletedAt: now, updatedAt: now })
    .where(and(eq(solutions.id, id), isNull(solutions.deletedAt)))
  await audit(db, actor.id, 'solution.deleted', 'solution', id, { problemId: row.problem.id })
  return { ok: true }
}

export async function acceptSolution(env: Env, id: string, actor: User) {
  const db = createDb(env)
  const row = await loadSolutionWithProblem(db, id)
  if (row.problem.deletedAt) {
    throw new SolutionServiceError(404, 'PROBLEM_NOT_FOUND', 'Problem not found')
  }
  if (row.solution.deletedAt) {
    throw new SolutionServiceError(409, 'SOLUTION_DELETED', 'Deleted solutions cannot be accepted')
  }
  if (actor.id !== row.problem.authorId) {
    throw new SolutionServiceError(403, 'FORBIDDEN', 'Only the problem author can accept a solution')
  }
  if (row.problem.status === 'solved') {
    throw new SolutionServiceError(409, 'PROBLEM_ALREADY_SOLVED', 'A solved problem cannot accept another solution')
  }

  const now = new Date().toISOString()
  const updated = await db.update(problems).set({
    acceptedSolutionId: id,
    status: sql`CASE WHEN ${problems.status} = 'open' THEN 'in_progress' ELSE ${problems.status} END`,
    updatedAt: now,
  }).where(and(
    eq(problems.id, row.problem.id),
    isNull(problems.deletedAt),
    or(isNull(problems.acceptedSolutionId), eq(problems.acceptedSolutionId, id)),
  )).returning({ id: problems.id })
  if (!updated.length) {
    throw new SolutionServiceError(409, 'SOLUTION_ALREADY_ACCEPTED', 'The problem already has another accepted solution')
  }

  await db.update(solutions).set({ acceptedAt: now }).where(and(
    eq(solutions.id, id), isNull(solutions.deletedAt),
  ))
  await audit(db, actor.id, 'solution.accepted', 'solution', id, {
    problemId: row.problem.id, previousAccepted: row.problem.acceptedSolutionId,
  })
  await recordContribution(env, {
    userId: row.solution.authorId,
    eventType: 'solution.accepted',
    targetType: 'solution',
    targetId: id,
  })
  await notify(db, {
    userId: row.solution.authorId,
    actorId: actor.id,
    type: 'solution.accepted',
    targetType: 'solution',
    targetId: id,
    data: { problemId: row.problem.id, problemTitle: row.problem.title },
  })
  return getSolution(env, id, actor)
}

export async function voteSolution(env: Env, id: string, value: number, actor: User) {
  const db = createDb(env)
  const row = await loadSolutionWithProblem(db, id)
  if (row.problem.deletedAt) {
    throw new SolutionServiceError(404, 'PROBLEM_NOT_FOUND', 'Problem not found')
  }
  if (row.solution.deletedAt) {
    throw new SolutionServiceError(410, 'SOLUTION_DELETED', 'Deleted solutions cannot be voted on')
  }
  if (actor.id === row.solution.authorId) {
    throw new SolutionServiceError(403, 'SELF_VOTE_DENIED', 'You cannot vote on your own solution')
  }

  if (value === 0) {
    await db.delete(votes).where(and(
      eq(votes.userId, actor.id), eq(votes.targetType, 'solution'), eq(votes.targetId, id),
    ))
  } else {
    await db.insert(votes).values({
      id: crypto.randomUUID(),
      userId: actor.id,
      targetType: 'solution',
      targetId: id,
      value,
      createdAt: new Date().toISOString(),
    }).onConflictDoUpdate({
      target: [votes.userId, votes.targetType, votes.targetId],
      set: { value },
    })
  }

  const [scoreRow] = await db.select({ score: sql<number>`coalesce(sum(value), 0)` })
    .from(votes).where(and(eq(votes.targetType, 'solution'), eq(votes.targetId, id)))
  const mine = await db.select({ value: votes.value }).from(votes).where(and(
    eq(votes.userId, actor.id), eq(votes.targetType, 'solution'), eq(votes.targetId, id),
  )).get()
  return { score: Number(scoreRow?.score ?? 0), myVote: mine?.value ?? null }
}

// ============ comments ============

interface CommentRow {
  id: string
  body: string
  authorId: string
  problemId: string
  solutionId: string | null
  parentId: string | null
  createdAt: string
  updatedAt: string
  deletedAt: string | null
  authorUsername: string
  authorDisplayName: string
  authorAvatarUrl: string | null
}

function commentColumns() {
  return {
    id: comments.id,
    body: comments.body,
    authorId: comments.authorId,
    problemId: comments.problemId,
    solutionId: comments.solutionId,
    parentId: comments.parentId,
    createdAt: comments.createdAt,
    updatedAt: comments.updatedAt,
    deletedAt: comments.deletedAt,
    authorUsername: users.username,
    authorDisplayName: users.displayName,
    authorAvatarUrl: users.avatarUrl,
  }
}

function toCommentDto(row: CommentRow, viewer?: User) {
  return {
    id: row.id,
    solutionId: row.solutionId,
    problemId: row.problemId,
    parentId: row.parentId,
    body: row.body,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    author: {
      id: row.authorId,
      username: row.authorUsername,
      displayName: row.authorDisplayName,
      avatarUrl: row.authorAvatarUrl,
    },
    canManage: canManage(viewer, row.authorId),
  }
}

export async function listSolutionComments(env: Env, solutionId: string, viewer?: User) {
  const db = createDb(env)
  const row = await loadSolutionWithProblem(db, solutionId)
  if (row.problem.deletedAt || row.solution.deletedAt) {
    throw new SolutionServiceError(404, 'SOLUTION_NOT_FOUND', 'Solution not found')
  }
  const rows = await db.select(commentColumns()).from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(and(eq(comments.solutionId, solutionId), isNull(comments.deletedAt)))
    .orderBy(asc(comments.createdAt), asc(comments.id))
  return { items: rows.map((comment) => toCommentDto(comment as CommentRow, viewer)) }
}

export async function createSolutionComment(
  env: Env,
  solutionId: string,
  input: CommentCreateInput,
  actor: User,
) {
  const db = createDb(env)
  const row = await loadSolutionWithProblem(db, solutionId)
  if (row.problem.deletedAt || row.solution.deletedAt) {
    throw new SolutionServiceError(404, 'SOLUTION_NOT_FOUND', 'Solution not found')
  }
  let parentAuthorId: string | null = null
  if (input.parent_id) {
    const parent = await db.select({
      authorId: comments.authorId,
      solutionId: comments.solutionId,
      problemId: comments.problemId,
      deletedAt: comments.deletedAt,
    }).from(comments).where(eq(comments.id, input.parent_id)).get()
    if (!parent || parent.deletedAt) {
      throw new SolutionServiceError(404, 'COMMENT_NOT_FOUND', 'Parent comment not found')
    }
    if (parent.solutionId !== solutionId && parent.problemId !== row.problem.id) {
      throw new SolutionServiceError(400, 'INVALID_PARENT', 'Parent comment belongs to another thread')
    }
    parentAuthorId = parent.authorId
  }
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db.insert(comments).values({
    id,
    problemId: row.problem.id,
    solutionId,
    parentId: input.parent_id ?? null,
    authorId: actor.id,
    body: input.content,
    originalLanguage: input.language,
    createdAt: now,
    updatedAt: now,
  })
  await audit(db, actor.id, 'comment.created', 'comment', id, {
    problemId: row.problem.id, solutionId, reply: Boolean(input.parent_id),
  })
  await recordContribution(env, {
    userId: actor.id, eventType: 'comment.valid', targetType: 'comment', targetId: id,
  })
  await notify(db, {
    userId: row.solution.authorId,
    actorId: actor.id,
    type: 'solution.comment_created',
    targetType: 'solution',
    targetId: solutionId,
    data: { commentId: id, problemId: row.problem.id },
  })
  if (parentAuthorId) {
    await notify(db, {
      userId: parentAuthorId,
      actorId: actor.id,
      type: 'comment.reply',
      targetType: 'comment',
      targetId: id,
      data: { solutionId, problemId: row.problem.id },
    })
  }
  const created = await db.select(commentColumns()).from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.id, id)).get()
  return { comment: toCommentDto(created as CommentRow, actor) }
}

// ============ 问题评论 ============

export async function listProblemComments(env: Env, problemId: string, viewer?: User) {
  const db = createDb(env)
  const problem = await loadActiveProblem(db, problemId)
  const rows = await db.select(commentColumns()).from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(and(
      eq(comments.problemId, problem.id),
      isNull(comments.solutionId),
      isNull(comments.deletedAt),
    ))
    .orderBy(asc(comments.createdAt), asc(comments.id))
  return { items: rows.map((comment) => toCommentDto(comment as CommentRow, viewer)) }
}

export async function createProblemComment(
  env: Env,
  problemId: string,
  input: CommentCreateInput,
  actor: User,
) {
  const db = createDb(env)
  const problem = await loadActiveProblem(db, problemId)
  let parentAuthorId: string | null = null
  if (input.parent_id) {
    const parent = await db.select({
      authorId: comments.authorId,
      solutionId: comments.solutionId,
      problemId: comments.problemId,
      deletedAt: comments.deletedAt,
    }).from(comments).where(eq(comments.id, input.parent_id)).get()
    if (!parent || parent.deletedAt) {
      throw new SolutionServiceError(404, 'COMMENT_NOT_FOUND', 'Parent comment not found')
    }
    if (parent.problemId !== problem.id || parent.solutionId !== null) {
      throw new SolutionServiceError(400, 'INVALID_PARENT', 'Parent comment belongs to another thread')
    }
    parentAuthorId = parent.authorId
  }
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db.insert(comments).values({
    id,
    problemId: problem.id,
    solutionId: null,
    parentId: input.parent_id ?? null,
    authorId: actor.id,
    body: input.content,
    originalLanguage: input.language,
    createdAt: now,
    updatedAt: now,
  })
  await audit(db, actor.id, 'comment.created', 'comment', id, {
    problemId: problem.id, reply: Boolean(input.parent_id),
  })
  await recordContribution(env, {
    userId: actor.id, eventType: 'comment.valid', targetType: 'comment', targetId: id,
  })
  await notify(db, {
    userId: problem.authorId,
    actorId: actor.id,
    type: 'problem.comment_created',
    targetType: 'problem',
    targetId: problem.id,
    data: { commentId: id },
  })
  if (parentAuthorId) {
    await notify(db, {
      userId: parentAuthorId,
      actorId: actor.id,
      type: 'comment.reply',
      targetType: 'comment',
      targetId: id,
      data: { problemId: problem.id },
    })
  }
  const created = await db.select(commentColumns()).from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.id, id)).get()
  return { comment: toCommentDto(created as CommentRow, actor) }
}

export async function updateComment(
  env: Env,
  id: string,
  input: CommentUpdateInput,
  actor: User,
) {
  const db = createDb(env)
  const row = await db.select(commentColumns()).from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.id, id)).get()
  if (!row) throw new SolutionServiceError(404, 'COMMENT_NOT_FOUND', 'Comment not found')
  if (row.deletedAt) throw new SolutionServiceError(410, 'COMMENT_DELETED', 'Deleted comments cannot be modified')
  if (!canManage(actor, row.authorId)) {
    throw new SolutionServiceError(403, 'FORBIDDEN', 'Only the author or an administrator can edit this comment')
  }
  const updatedAt = nextVersion(row.updatedAt)
  await db.update(comments).set({ body: input.content, updatedAt })
    .where(and(eq(comments.id, id), isNull(comments.deletedAt)))
  await audit(db, actor.id, 'comment.updated', 'comment', id, {
    problemId: row.problemId, solutionId: row.solutionId,
  })
  return {
    comment: toCommentDto({ ...(row as CommentRow), body: input.content, updatedAt }, actor),
  }
}

export async function deleteComment(env: Env, id: string, actor: User) {
  const db = createDb(env)
  const row = await db.select(commentColumns()).from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(eq(comments.id, id)).get()
  if (!row) throw new SolutionServiceError(404, 'COMMENT_NOT_FOUND', 'Comment not found')
  if (row.deletedAt) return { ok: true }
  if (!canManage(actor, row.authorId)) {
    throw new SolutionServiceError(403, 'FORBIDDEN', 'Only the author or an administrator can delete this comment')
  }
  const now = nextVersion(row.updatedAt)
  await db.update(comments).set({ deletedAt: now, updatedAt: now })
    .where(and(eq(comments.id, id), isNull(comments.deletedAt)))
  await audit(db, actor.id, 'comment.deleted', 'comment', id, {
    problemId: row.problemId, solutionId: row.solutionId,
  })
  return { ok: true }
}

// ============ verifications ============

interface VerificationRow {
  id: string
  solutionId: string
  verifierId: string
  result: 'passed' | 'failed' | 'partial'
  notes: string | null
  process: string | null
  environment: string | null
  evidenceUrl: string | null
  platformStatus: 'submitted' | 'confirmed' | 'rejected'
  reviewedAt: string | null
  createdAt: string
  verifierUsername: string
  verifierDisplayName: string
  verifierAvatarUrl: string | null
}

function verificationColumns() {
  return {
    id: verificationRecords.id,
    solutionId: verificationRecords.solutionId,
    verifierId: verificationRecords.verifierId,
    result: verificationRecords.result,
    notes: verificationRecords.notes,
    process: verificationRecords.process,
    environment: verificationRecords.environment,
    evidenceUrl: verificationRecords.evidenceUrl,
    platformStatus: verificationRecords.platformStatus,
    reviewedAt: verificationRecords.reviewedAt,
    createdAt: verificationRecords.createdAt,
    verifierUsername: users.username,
    verifierDisplayName: users.displayName,
    verifierAvatarUrl: users.avatarUrl,
  }
}

function toVerificationDto(row: VerificationRow, viewer?: User) {
  return {
    id: row.id,
    solutionId: row.solutionId,
    result: row.result,
    notes: row.notes,
    process: row.process,
    environment: row.environment,
    evidenceUrl: row.evidenceUrl,
    platformStatus: row.platformStatus,
    reviewedAt: row.reviewedAt,
    createdAt: row.createdAt,
    verifier: {
      id: row.verifierId,
      username: row.verifierUsername,
      displayName: row.verifierDisplayName,
      avatarUrl: row.verifierAvatarUrl,
    },
    canReview: Boolean(viewer?.role === 'admin' && row.platformStatus === 'submitted'),
  }
}

export async function listVerifications(env: Env, solutionId: string, viewer?: User) {
  const db = createDb(env)
  const row = await loadSolutionWithProblem(db, solutionId)
  if (row.problem.deletedAt || row.solution.deletedAt) {
    throw new SolutionServiceError(404, 'SOLUTION_NOT_FOUND', 'Solution not found')
  }
  const rows = await db.select(verificationColumns()).from(verificationRecords)
    .innerJoin(users, eq(users.id, verificationRecords.verifierId))
    .where(eq(verificationRecords.solutionId, solutionId))
    .orderBy(desc(verificationRecords.createdAt), desc(verificationRecords.id))
  return { items: rows.map((record) => toVerificationDto(record as VerificationRow, viewer)) }
}

export async function createVerification(
  env: Env,
  solutionId: string,
  input: VerificationCreateInput,
  actor: User,
) {
  const db = createDb(env)
  const row = await loadSolutionWithProblem(db, solutionId)
  if (row.problem.deletedAt || row.solution.deletedAt) {
    throw new SolutionServiceError(404, 'SOLUTION_NOT_FOUND', 'Solution not found')
  }
  if (actor.id === row.solution.authorId) {
    throw new SolutionServiceError(403, 'VERIFICATION_SELF', 'Solution authors cannot verify their own solution')
  }
  if (actor.id === row.problem.authorId) {
    throw new SolutionServiceError(403, 'VERIFICATION_PROBLEM_AUTHOR', 'Problem authors cannot verify solutions to their own problem')
  }
  const existing = await db.select({ id: verificationRecords.id }).from(verificationRecords)
    .where(and(
      eq(verificationRecords.solutionId, solutionId),
      eq(verificationRecords.verifierId, actor.id),
    )).get()
  if (existing) {
    throw new SolutionServiceError(409, 'VERIFICATION_EXISTS', 'You already submitted a verification for this solution')
  }

  const id = crypto.randomUUID()
  try {
    await db.insert(verificationRecords).values({
      id,
      solutionId,
      verifierId: actor.id,
      result: input.result,
      notes: input.notes,
      process: input.process ?? null,
      environment: input.environment ?? null,
      evidenceUrl: input.evidence_url ?? null,
      platformStatus: 'submitted',
      createdAt: new Date().toISOString(),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (/unique|constraint/i.test(message)) {
      throw new SolutionServiceError(409, 'VERIFICATION_EXISTS', 'You already submitted a verification for this solution')
    }
    throw error
  }
  await audit(db, actor.id, 'solution.verification_submitted', 'solution', solutionId, {
    verificationId: id, problemId: row.problem.id, result: input.result,
  })
  const created = await db.select(verificationColumns()).from(verificationRecords)
    .innerJoin(users, eq(users.id, verificationRecords.verifierId))
    .where(eq(verificationRecords.id, id)).get()
  return { verification: toVerificationDto(created as VerificationRow, actor) }
}

export async function reviewVerification(
  env: Env,
  verificationId: string,
  input: VerificationReviewInput,
  actor: User,
) {
  const db = createDb(env)
  const record = await db.select({
    verification: verificationRecords,
    solution: solutions,
    problem: problems,
  }).from(verificationRecords)
    .innerJoin(solutions, eq(solutions.id, verificationRecords.solutionId))
    .innerJoin(problems, eq(problems.id, solutions.problemId))
    .where(eq(verificationRecords.id, verificationId)).get()
  if (!record) throw new SolutionServiceError(404, 'VERIFICATION_NOT_FOUND', 'Verification record not found')
  if (record.verification.platformStatus !== 'submitted') {
    throw new SolutionServiceError(409, 'VERIFICATION_ALREADY_REVIEWED', 'This verification has already been reviewed')
  }

  const now = new Date().toISOString()
  const platformStatus = input.action === 'confirm' ? 'confirmed' : 'rejected'
  const updated = await db.update(verificationRecords).set({
    platformStatus,
    reviewedBy: actor.id,
    reviewedAt: now,
  }).where(and(
    eq(verificationRecords.id, verificationId),
    eq(verificationRecords.platformStatus, 'submitted'),
  )).returning({ id: verificationRecords.id })
  if (!updated.length) {
    throw new SolutionServiceError(409, 'VERIFICATION_ALREADY_REVIEWED', 'This verification has already been reviewed')
  }

  if (input.action === 'confirm') {
    if (record.verification.result === 'passed') {
      await db.update(solutions).set({ status: 'verified' })
        .where(and(eq(solutions.id, record.solution.id), isNull(solutions.deletedAt)))
    } else if (record.verification.result === 'failed') {
      const confirmedPass = await db.select({ id: verificationRecords.id }).from(verificationRecords)
        .where(and(
          eq(verificationRecords.solutionId, record.solution.id),
          eq(verificationRecords.result, 'passed'),
          eq(verificationRecords.platformStatus, 'confirmed'),
        )).get()
      if (!confirmedPass && record.solution.status !== 'verified') {
        await db.update(solutions).set({ status: 'failed' })
          .where(and(eq(solutions.id, record.solution.id), isNull(solutions.deletedAt)))
      }
    } else if (record.solution.status === 'proposed') {
      await db.update(solutions).set({ status: 'testing' })
        .where(and(eq(solutions.id, record.solution.id), isNull(solutions.deletedAt)))
    }
  }

  await audit(db, actor.id, 'solution.verification_reviewed', 'verification', verificationId, {
    action: input.action,
    result: record.verification.result,
    solutionId: record.solution.id,
    problemId: record.problem.id,
    ...(input.reason ? { reason: input.reason } : {}),
  })

  if (input.action === 'confirm') {
    await recordContribution(env, {
      userId: record.verification.verifierId,
      eventType: 'verification.confirmed',
      targetType: 'verification',
      targetId: verificationId,
    })
    await notify(db, {
      userId: record.solution.authorId,
      actorId: actor.id,
      type: record.verification.result === 'failed'
        ? 'solution.verification_failed'
        : 'solution.verification_passed',
      targetType: 'solution',
      targetId: record.solution.id,
      data: {
        verificationId,
        problemId: record.problem.id,
        result: record.verification.result,
      },
    })
  }

  const refreshed = await db.select(verificationColumns()).from(verificationRecords)
    .innerJoin(users, eq(users.id, verificationRecords.verifierId))
    .where(eq(verificationRecords.id, verificationId)).get()
  return { verification: toVerificationDto(refreshed as VerificationRow, actor) }
}
