import { and, count, desc, eq, isNull, sql } from 'drizzle-orm'
import { createDb, type Database } from '../db'
import { notifications, users } from '../db/schema'
import type { Env } from '../types/env'

export const notificationTypes = [
  'problem.solution_created',
  'problem.comment_created',
  'comment.reply',
  'solution.comment_created',
  'solution.accepted',
  'solution.verification_passed',
  'solution.verification_failed',
  'content.moderated',
  'report.resolved',
  'security.alert',
] as const

export type NotificationType = (typeof notificationTypes)[number]

export interface NotifyInput {
  userId: string
  actorId?: string | null
  type: NotificationType
  targetType?: string | null
  targetId?: string | null
  data?: Record<string, unknown>
}

/** 生成站内通知；自己操作自己的内容不产生通知。 */
export async function notify(db: Database, input: NotifyInput) {
  if (!input.userId || input.userId === input.actorId) return
  await db.insert(notifications).values({
    id: crypto.randomUUID(),
    userId: input.userId,
    actorId: input.actorId ?? null,
    type: input.type,
    targetType: input.targetType ?? null,
    targetId: input.targetId ?? null,
    data: JSON.stringify(input.data ?? {}),
    createdAt: new Date().toISOString(),
  })
}

function parseData(value: string | null): Record<string, unknown> {
  if (!value) return {}
  try {
    const parsed: unknown = JSON.parse(value)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {}
  } catch {
    return {}
  }
}

function toDto(row: {
  id: string
  type: string
  targetType: string | null
  targetId: string | null
  data: string | null
  readAt: string | null
  createdAt: string
  actorUsername: string | null
  actorDisplayName: string | null
  actorAvatarUrl: string | null
}) {
  return {
    id: row.id,
    type: row.type,
    targetType: row.targetType,
    targetId: row.targetId,
    data: parseData(row.data),
    readAt: row.readAt,
    unread: row.readAt === null,
    createdAt: row.createdAt,
    actor: row.actorUsername
      ? {
          username: row.actorUsername,
          displayName: row.actorDisplayName,
          avatarUrl: row.actorAvatarUrl,
        }
      : null,
  }
}

export async function listNotifications(
  env: Env,
  userId: string,
  options: { page: number; limit: number; unreadOnly?: boolean },
) {
  const db = createDb(env)
  const where = options.unreadOnly
    ? and(eq(notifications.userId, userId), isNull(notifications.readAt))
    : eq(notifications.userId, userId)

  const [totalRow] = await db.select({ total: count() }).from(notifications).where(where)
  const total = Number(totalRow?.total ?? 0)

  const rows = await db.select({
    id: notifications.id,
    type: notifications.type,
    targetType: notifications.targetType,
    targetId: notifications.targetId,
    data: notifications.data,
    readAt: notifications.readAt,
    createdAt: notifications.createdAt,
    actorUsername: users.username,
    actorDisplayName: users.displayName,
    actorAvatarUrl: users.avatarUrl,
  }).from(notifications)
    .leftJoin(users, eq(users.id, notifications.actorId))
    .where(where)
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
    .limit(options.limit)
    .offset((options.page - 1) * options.limit)

  return {
    items: rows.map(toDto),
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      totalPages: Math.ceil(total / options.limit),
    },
  }
}

export async function unreadCount(env: Env, userId: string) {
  const db = createDb(env)
  const [row] = await db.select({ total: count() }).from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
  return Number(row?.total ?? 0)
}

export async function markNotificationRead(env: Env, userId: string, id: string) {
  const db = createDb(env)
  const updated = await db.update(notifications).set({ readAt: new Date().toISOString() })
    .where(and(
      eq(notifications.id, id),
      eq(notifications.userId, userId),
      isNull(notifications.readAt),
    ))
    .returning({ id: notifications.id })
  return updated.length > 0
}

export async function markAllNotificationsRead(env: Env, userId: string) {
  const db = createDb(env)
  const result = await db.update(notifications).set({ readAt: new Date().toISOString() })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id })
  return result.length
}

export async function notificationStats(env: Env) {
  const [row] = await createDb(env).select({
    total: count(),
    unread: sql<number>`sum(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END)`,
  }).from(notifications)
  return { total: Number(row?.total ?? 0), unread: Number(row?.unread ?? 0) }
}
