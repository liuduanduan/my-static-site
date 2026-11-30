import { and, count, desc, eq, isNull } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import { createDb } from '../db'
import {
  comments, problems, reports, solutions, users, type User,
} from '../db/schema'
import type { Env } from '../types/env'
import { audit } from '../utils/audit'
import { notify } from './notifications'
import type {
  ReportCreateInput, ReportListQuery, ReportResolveInput,
} from '../validators/community'

export class ReportServiceError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ReportServiceError'
  }
}

async function assertTargetExists(env: Env, input: ReportCreateInput, reporterId: string) {
  const db = createDb(env)
  if (input.target_type === 'problem') {
    const row = await db.select({ id: problems.id, authorId: problems.authorId })
      .from(problems).where(and(eq(problems.id, input.target_id), isNull(problems.deletedAt))).get()
    if (!row) throw new ReportServiceError(404, 'TARGET_NOT_FOUND', 'Reported problem not found')
    return row.authorId
  }
  if (input.target_type === 'solution') {
    const row = await db.select({ id: solutions.id, authorId: solutions.authorId })
      .from(solutions).where(and(eq(solutions.id, input.target_id), isNull(solutions.deletedAt))).get()
    if (!row) throw new ReportServiceError(404, 'TARGET_NOT_FOUND', 'Reported solution not found')
    return row.authorId
  }
  if (input.target_type === 'comment') {
    const row = await db.select({ id: comments.id, authorId: comments.authorId })
      .from(comments).where(and(eq(comments.id, input.target_id), isNull(comments.deletedAt))).get()
    if (!row) throw new ReportServiceError(404, 'TARGET_NOT_FOUND', 'Reported comment not found')
    return row.authorId
  }
  const row = await db.select({ id: users.id }).from(users)
    .where(and(eq(users.id, input.target_id), isNull(users.deletedAt))).get()
  if (!row) throw new ReportServiceError(404, 'TARGET_NOT_FOUND', 'Reported user not found')
  if (row.id === reporterId) {
    throw new ReportServiceError(400, 'SELF_REPORT_DENIED', 'You cannot report yourself')
  }
  return row.id
}

export async function createReport(env: Env, input: ReportCreateInput, reporter: User) {
  const db = createDb(env)
  const targetAuthorId = await assertTargetExists(env, input, reporter.id)
  const duplicate = await db.select({ id: reports.id }).from(reports).where(and(
    eq(reports.reporterId, reporter.id),
    eq(reports.targetType, input.target_type),
    eq(reports.targetId, input.target_id),
    eq(reports.status, 'pending'),
  )).get()
  if (duplicate) {
    throw new ReportServiceError(409, 'REPORT_EXISTS', 'You already reported this content')
  }
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db.insert(reports).values({
    id,
    reporterId: reporter.id,
    targetType: input.target_type,
    targetId: input.target_id,
    reason: input.reason,
    details: input.details ?? null,
    status: 'pending',
    createdAt: now,
  })
  await audit(db, reporter.id, 'report.created', input.target_type, input.target_id, {
    reportId: id, reason: input.reason,
  })
  return {
    report: {
      id,
      targetType: input.target_type,
      targetId: input.target_id,
      reason: input.reason,
      status: 'pending' as const,
      createdAt: now,
      targetAuthorId,
    },
  }
}

function toReportDto(row: {
  id: string
  targetType: string
  targetId: string
  reason: string
  details: string | null
  status: string
  resolutionNote: string | null
  resolvedAt: string | null
  createdAt: string
  reporterId: string
  reporterUsername: string
  reporterDisplayName: string
  reporterAvatarUrl: string | null
  resolvedByUsername: string | null
}) {
  return {
    id: row.id,
    targetType: row.targetType,
    targetId: row.targetId,
    reason: row.reason,
    details: row.details,
    status: row.status,
    resolutionNote: row.resolutionNote,
    resolvedAt: row.resolvedAt,
    createdAt: row.createdAt,
    reporter: {
      id: row.reporterId,
      username: row.reporterUsername,
      displayName: row.reporterDisplayName,
      avatarUrl: row.reporterAvatarUrl,
    },
    resolvedBy: row.resolvedByUsername,
  }
}

export async function listReports(env: Env, query: ReportListQuery) {
  const db = createDb(env)
  const resolvedUsers = alias(users, 'resolved_users')
  const conditions = [
    ...(query.status ? [eq(reports.status, query.status)] : []),
    ...(query.target_type ? [eq(reports.targetType, query.target_type)] : []),
  ]
  const where = conditions.length ? and(...conditions) : undefined
  const [totalRow] = await db.select({ total: count() }).from(reports).where(where)
  const total = Number(totalRow?.total ?? 0)
  const rows = await db.select({
    id: reports.id,
    targetType: reports.targetType,
    targetId: reports.targetId,
    reason: reports.reason,
    details: reports.details,
    status: reports.status,
    resolutionNote: reports.resolutionNote,
    resolvedAt: reports.resolvedAt,
    createdAt: reports.createdAt,
    reporterId: reports.reporterId,
    reporterUsername: users.username,
    reporterDisplayName: users.displayName,
    reporterAvatarUrl: users.avatarUrl,
    resolvedByUsername: resolvedUsers.username,
  }).from(reports)
    .innerJoin(users, eq(users.id, reports.reporterId))
    .leftJoin(resolvedUsers, eq(resolvedUsers.id, reports.resolvedBy))
    .where(where)
    .orderBy(desc(reports.createdAt), desc(reports.id))
    .limit(query.limit)
    .offset((query.page - 1) * query.limit)

  return {
    items: rows.map((row) => toReportDto(row)),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  }
}

export async function listMyReports(env: Env, reporterId: string) {
  const db = createDb(env)
  const rows = await db.select({
    id: reports.id,
    targetType: reports.targetType,
    targetId: reports.targetId,
    reason: reports.reason,
    status: reports.status,
    resolutionNote: reports.resolutionNote,
    createdAt: reports.createdAt,
  }).from(reports)
    .where(eq(reports.reporterId, reporterId))
    .orderBy(desc(reports.createdAt))
    .limit(50)
  return { items: rows }
}

export async function resolveReport(
  env: Env,
  reportId: string,
  input: ReportResolveInput,
  admin: User,
) {
  const db = createDb(env)
  const report = await db.select().from(reports).where(eq(reports.id, reportId)).get()
  if (!report) throw new ReportServiceError(404, 'REPORT_NOT_FOUND', 'Report not found')
  if (report.status !== 'pending') {
    throw new ReportServiceError(409, 'REPORT_ALREADY_HANDLED', 'Report has already been handled')
  }
  const status = input.action === 'resolve' ? 'resolved' : 'dismissed'
  const now = new Date().toISOString()
  const updated = await db.update(reports).set({
    status,
    resolvedBy: admin.id,
    resolvedAt: now,
    resolutionNote: input.note ?? null,
  }).where(and(eq(reports.id, reportId), eq(reports.status, 'pending')))
    .returning({ id: reports.id })
  if (!updated.length) {
    throw new ReportServiceError(409, 'REPORT_ALREADY_HANDLED', 'Report has already been handled')
  }
  await audit(db, admin.id, `report.${status}`, report.targetType, report.targetId, {
    reportId, note: input.note ?? null,
  })
  await notify(db, {
    userId: report.reporterId,
    actorId: admin.id,
    type: 'report.resolved',
    targetType: report.targetType,
    targetId: report.targetId,
    data: { status, note: input.note ?? null },
  })
  return {
    report: {
      id: reportId,
      status,
      resolutionNote: input.note ?? null,
      resolvedAt: now,
    },
  }
}

export async function pendingReportCount(env: Env) {
  const [row] = await createDb(env).select({ total: count() }).from(reports)
    .where(eq(reports.status, 'pending'))
  return Number(row?.total ?? 0)
}
