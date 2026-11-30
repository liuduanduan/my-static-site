import { and, count, desc, eq, gte, sql } from 'drizzle-orm'
import { createDb, type Database } from '../db'
import {
  contributionEvents, reputationLogs, users,
} from '../db/schema'
import type { Env } from '../types/env'

/**
 * 贡献积分策略集中配置。
 *
 * 产品规则尚未最终确认，因此默认不发放积分：
 * 只有显式设置 CONTRIBUTION_POINTS_ENABLED=true 时，才按下列数值写入
 * reputation_logs。无论是否启用积分，真实业务事件都会记入
 * contribution_events，用于贡献统计与等级展示。
 */
export const CONTRIBUTION_POLICY = {
  'problem.created': { points: 5, labelKey: 'contributions.events.problemCreated' },
  'solution.created': { points: 10, labelKey: 'contributions.events.solutionCreated' },
  'solution.accepted': { points: 25, labelKey: 'contributions.events.solutionAccepted' },
  'verification.confirmed': { points: 15, labelKey: 'contributions.events.verificationConfirmed' },
  'comment.valid': { points: 1, labelKey: 'contributions.events.commentValid' },
  'governance.action': { points: 2, labelKey: 'contributions.events.governanceAction' },
} as const

export type ContributionEventType = keyof typeof CONTRIBUTION_POLICY

export const CONTRIBUTION_LEVELS = [
  { key: 'newcomer', threshold: 0 },
  { key: 'contributor', threshold: 1 },
  { key: 'builder', threshold: 5 },
  { key: 'solver', threshold: 15 },
  { key: 'expert', threshold: 40 },
  { key: 'guardian', threshold: 100 },
] as const

function pointsEnabled(env: Env) {
  return env.CONTRIBUTION_POINTS_ENABLED === 'true'
}

/**
 * 记录一次真实贡献事件。
 * - UNIQUE(user_id, event_type, target_type, target_id) 保证同一事件不重复发放。
 * - 积分写入 reputation_logs；users.reputation 由数据库触发器累加。
 */
export async function recordContribution(
  env: Env,
  input: {
    userId: string
    eventType: ContributionEventType
    targetType: string
    targetId: string
  },
) {
  const db = createDb(env)
  const policy = CONTRIBUTION_POLICY[input.eventType]
  const points = pointsEnabled(env) ? policy.points : 0
  const inserted = await db.insert(contributionEvents).values({
    id: crypto.randomUUID(),
    userId: input.userId,
    eventType: input.eventType,
    targetType: input.targetType,
    targetId: input.targetId,
    points,
    createdAt: new Date().toISOString(),
  }).onConflictDoNothing().returning({ id: contributionEvents.id })

  if (!inserted.length) return { recorded: false, points: 0 }

  if (points > 0) {
    await db.insert(reputationLogs).values({
      id: crypto.randomUUID(),
      userId: input.userId,
      delta: points,
      reason: `contribution:${input.eventType}`,
      actorId: null,
      targetType: input.targetType,
      targetId: input.targetId,
      createdAt: new Date().toISOString(),
    })
  }
  return { recorded: true, points }
}

export interface ContributionSummary {
  total: number
  counts: Record<string, number>
  reputation: number
  level: string
  levelIndex: number
  nextLevel: string | null
  nextThreshold: number | null
  badges: string[]
}

async function countsByType(db: Database, userId: string, since?: string) {
  const rows = await db.select({
    eventType: contributionEvents.eventType,
    total: count(),
  }).from(contributionEvents)
    .where(and(
      eq(contributionEvents.userId, userId),
      ...(since ? [gte(contributionEvents.createdAt, since)] : []),
    ))
    .groupBy(contributionEvents.eventType)
  const counts: Record<string, number> = {}
  for (const row of rows) counts[row.eventType] = Number(row.total)
  return counts
}

function levelFor(total: number) {
  let index = 0
  for (let i = 0; i < CONTRIBUTION_LEVELS.length; i++) {
    if (total >= CONTRIBUTION_LEVELS[i].threshold) index = i
  }
  const current = CONTRIBUTION_LEVELS[index]
  const next = CONTRIBUTION_LEVELS[index + 1] ?? null
  return {
    level: current.key,
    levelIndex: index,
    nextLevel: next?.key ?? null,
    nextThreshold: next?.threshold ?? null,
  }
}

function badgesFor(counts: Record<string, number>) {
  const badges: string[] = []
  if ((counts['problem.created'] ?? 0) >= 1) badges.push('first_problem')
  if ((counts['solution.created'] ?? 0) >= 1) badges.push('first_solution')
  if ((counts['solution.accepted'] ?? 0) >= 1) badges.push('accepted')
  if ((counts['solution.accepted'] ?? 0) >= 5) badges.push('top_solver')
  if ((counts['verification.confirmed'] ?? 0) >= 1) badges.push('verifier')
  if ((counts['comment.valid'] ?? 0) >= 5) badges.push('communicator')
  if ((counts['governance.action'] ?? 0) >= 1) badges.push('governance')
  return badges
}

export async function getContributionSummary(
  env: Env,
  userId: string,
): Promise<ContributionSummary> {
  const db = createDb(env)
  const counts = await countsByType(db, userId)
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
  const user = await db.select({ reputation: users.reputation }).from(users)
    .where(eq(users.id, userId)).get()
  return {
    total,
    counts,
    reputation: user?.reputation ?? 0,
    ...levelFor(total),
    badges: badgesFor(counts),
  }
}

export async function getContributionTrend(env: Env, userId: string, days = 30) {
  const db = createDb(env)
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
  const rows = await db.select({
    date: sql<string>`substr(${contributionEvents.createdAt}, 1, 10)`,
    total: count(),
  }).from(contributionEvents)
    .where(and(eq(contributionEvents.userId, userId), gte(contributionEvents.createdAt, since)))
    .groupBy(sql`substr(${contributionEvents.createdAt}, 1, 10)`)
    .orderBy(sql`substr(${contributionEvents.createdAt}, 1, 10)`)

  const map = new Map(rows.map((row) => [row.date, Number(row.total)]))
  const trend: { date: string; count: number }[] = []
  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    trend.push({ date, count: map.get(date) ?? 0 })
  }
  return trend
}

export async function listContributionEvents(
  env: Env,
  userId: string,
  options: { page: number; limit: number },
) {
  const db = createDb(env)
  const where = eq(contributionEvents.userId, userId)
  const [totalRow] = await db.select({ total: count() }).from(contributionEvents).where(where)
  const total = Number(totalRow?.total ?? 0)
  const rows = await db.select({
    id: contributionEvents.id,
    eventType: contributionEvents.eventType,
    targetType: contributionEvents.targetType,
    targetId: contributionEvents.targetId,
    points: contributionEvents.points,
    createdAt: contributionEvents.createdAt,
  }).from(contributionEvents)
    .where(where)
    .orderBy(desc(contributionEvents.createdAt), desc(contributionEvents.id))
    .limit(options.limit)
    .offset((options.page - 1) * options.limit)

  return {
    items: rows.map((row) => ({
      ...row,
      labelKey: CONTRIBUTION_POLICY[row.eventType as ContributionEventType]?.labelKey ?? null,
    })),
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      totalPages: Math.ceil(total / options.limit),
    },
    pointsEnabled: pointsEnabled(env),
  }
}

export async function contributionLeaderboard(
  env: Env,
  options: { period: 'all' | '30d'; limit: number },
) {
  const db = createDb(env)
  const since = options.period === '30d'
    ? new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString()
    : null

  const rows = await db.select({
    userId: contributionEvents.userId,
    username: users.username,
    displayName: users.displayName,
    avatarUrl: users.avatarUrl,
    reputation: users.reputation,
    total: count(),
  }).from(contributionEvents)
    .innerJoin(users, eq(users.id, contributionEvents.userId))
    .where(and(
      eq(users.status, 'active'),
      // 贡献可见性关闭的用户不出现在公开排行榜。
      sql`COALESCE(json_extract(${users.profileVisibility}, '$.contributions'), 1) <> 0`,
      ...(since ? [gte(contributionEvents.createdAt, since)] : []),
    ))
    .groupBy(
      contributionEvents.userId, users.username, users.displayName,
      users.avatarUrl, users.reputation,
    )
    .orderBy(desc(count()), desc(users.reputation))
    .limit(options.limit)

  return {
    items: rows.map((row, index) => ({
      rank: index + 1,
      user: {
        id: row.userId,
        username: row.username,
        displayName: row.displayName,
        avatarUrl: row.avatarUrl,
      },
      total: Number(row.total),
      reputation: row.reputation,
      ...levelFor(Number(row.total)),
    })),
    period: options.period,
    pointsEnabled: pointsEnabled(env),
  }
}
