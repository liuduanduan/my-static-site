import { and, count, desc, eq, isNull, sql } from 'drizzle-orm'
import { createDb } from '../db'
import {
  accountDeletionRequests, categories, problems, sessions as sessionsTable,
  solutions, users, verificationRecords, type User,
} from '../db/schema'
import type { Env } from '../types/env'
import { audit } from '../utils/audit'
import { hashPassword, verifyPassword, passwordPepper } from '../auth/password'
import { revokeAllUserSessions } from '../auth/session'
import {
  getContributionSummary, getContributionTrend, type ContributionSummary,
} from './contributions'
import { notify } from './notifications'
import type { ProfileUpdateInput, AccountDeletionInput } from '../validators/profile'

export class ProfileServiceError extends Error {
  constructor(
    public readonly status: 400 | 403 | 404 | 409 | 410,
    public readonly code: string,
    message: string,
  ) {
    super(message)
    this.name = 'ProfileServiceError'
  }
}

export const DEFAULT_VISIBILITY = {
  bio: true,
  location: true,
  contributions: true,
  problems: true,
  solutions: true,
} as const

export type ProfileVisibility = {
  bio: boolean
  location: boolean
  contributions: boolean
  problems: boolean
  solutions: boolean
}

function parseVisibility(value: string | null): ProfileVisibility {
  if (!value) return { ...DEFAULT_VISIBILITY }
  try {
    const parsed: unknown = JSON.parse(value)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_VISIBILITY }
    }
    const source = parsed as Record<string, unknown>
    return {
      bio: source.bio !== false,
      location: source.location !== false,
      contributions: source.contributions !== false,
      problems: source.problems !== false,
      solutions: source.solutions !== false,
    }
  } catch {
    return { ...DEFAULT_VISIBILITY }
  }
}

export function toProfileUser(user: User, viewer?: User) {
  const self = viewer?.id === user.id
  const privileged = Boolean(viewer && (self || viewer.role === 'admin'))
  const visibility = parseVisibility(user.profileVisibility)
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bio: visibility.bio || privileged ? user.bio : null,
    location: visibility.location || privileged ? user.location : null,
    role: user.role,
    reputation: visibility.contributions || privileged ? user.reputation : null,
    locale: user.locale,
    emailVerified: Boolean(user.emailVerifiedAt),
    createdAt: user.createdAt,
    visibility,
    ...(privileged
      ? {
          email: user.email,
          status: user.status,
          emailVerifiedAt: user.emailVerifiedAt,
        }
      : {}),
  }
}

interface ProfileStats {
  problems: number
  solutions: number
  accepted: number
  verified: number
  verificationsSubmitted: number
}

async function loadStats(env: Env, userId: string): Promise<ProfileStats> {
  const db = createDb(env)
  const [problemRow] = await db.select({ total: count() }).from(problems)
    .where(and(eq(problems.authorId, userId), isNull(problems.deletedAt)))
  const [solutionRow] = await db.select({ total: count() }).from(solutions)
    .where(and(eq(solutions.authorId, userId), isNull(solutions.deletedAt)))
  const [acceptedRow] = await db.select({ total: count() }).from(solutions)
    .where(and(
      eq(solutions.authorId, userId),
      isNull(solutions.deletedAt),
      sql`${solutions.acceptedAt} IS NOT NULL`,
    ))
  const [verifiedRow] = await db.select({ total: count() }).from(solutions)
    .where(and(
      eq(solutions.authorId, userId),
      isNull(solutions.deletedAt),
      eq(solutions.status, 'verified'),
    ))
  const [verificationRow] = await db.select({ total: count() }).from(verificationRecords)
    .where(eq(verificationRecords.verifierId, userId))
  return {
    problems: Number(problemRow?.total ?? 0),
    solutions: Number(solutionRow?.total ?? 0),
    verified: Number(verifiedRow?.total ?? 0),
    verificationsSubmitted: Number(verificationRow?.total ?? 0),
    accepted: Number(acceptedRow?.total ?? 0),
  }
}

export async function getPublicProfile(
  env: Env,
  username: string,
  viewer?: User,
) {
  const db = createDb(env)
  const user = await db.select().from(users)
    .where(and(eq(users.username, username), isNull(users.deletedAt))).get()
  if (!user) throw new ProfileServiceError(404, 'USER_NOT_FOUND', 'User not found')
  if (user.status === 'suspended' && viewer?.role !== 'admin' && viewer?.id !== user.id) {
    throw new ProfileServiceError(404, 'USER_NOT_FOUND', 'User not found')
  }

  const visibility = parseVisibility(user.profileVisibility)
  const self = viewer?.id === user.id
  const privileged = Boolean(viewer && (self || viewer.role === 'admin'))
  const stats = await loadStats(env, user.id)
  const contributions: ContributionSummary | null =
    visibility.contributions || privileged
      ? await getContributionSummary(env, user.id)
      : null

  const publicProblems = visibility.problems || privileged
    ? await db.select({
        id: problems.id,
        title: problems.title,
        status: problems.status,
        createdAt: problems.createdAt,
        categoryName: categories.name,
      }).from(problems)
        .leftJoin(categories, eq(categories.id, problems.categoryId))
        .where(and(eq(problems.authorId, user.id), isNull(problems.deletedAt)))
        .orderBy(desc(problems.createdAt))
        .limit(10)
    : []

  const publicSolutions = visibility.solutions || privileged
    ? await db.select({
        id: solutions.id,
        title: solutions.title,
        body: solutions.body,
        status: solutions.status,
        acceptedAt: solutions.acceptedAt,
        createdAt: solutions.createdAt,
        problemId: solutions.problemId,
        problemTitle: problems.title,
      }).from(solutions)
        .innerJoin(problems, eq(problems.id, solutions.problemId))
        .where(and(
          eq(solutions.authorId, user.id),
          isNull(solutions.deletedAt),
          isNull(problems.deletedAt),
        ))
        .orderBy(desc(solutions.createdAt))
        .limit(10)
    : []

  return {
    profile: {
      ...toProfileUser(user, viewer),
      // 贡献统计属于贡献可见性范围：隐藏贡献时不得通过其他字段间接暴露。
      stats: visibility.contributions || privileged ? stats : null,
      level: contributions?.level ?? null,
      levelIndex: contributions?.levelIndex ?? null,
      badges: contributions?.badges ?? [],
      contributions,
      trend: contributions ? await getContributionTrend(env, user.id, 30) : [],
      problems: publicProblems,
      solutions: publicSolutions.map((item) => ({
        ...item,
        body: item.body.slice(0, 200),
      })),
    },
    isSelf: self,
  }
}

async function assertUsernameAvailable(env: Env, username: string, currentId: string) {
  const db = createDb(env)
  const existing = await db.select({ id: users.id }).from(users)
    .where(eq(users.username, username)).get()
  if (existing && existing.id !== currentId) {
    throw new ProfileServiceError(409, 'USERNAME_TAKEN', 'Username is already in use')
  }
}

export async function updateProfile(env: Env, actor: User, input: ProfileUpdateInput) {
  const db = createDb(env)
  const values: Partial<typeof users.$inferInsert> = {
    updatedAt: new Date().toISOString(),
  }
  if (input.username !== undefined && input.username !== actor.username) {
    await assertUsernameAvailable(env, input.username, actor.id)
    values.username = input.username
  }
  if (input.display_name !== undefined) values.displayName = input.display_name
  if (input.bio !== undefined) values.bio = input.bio || null
  if (input.location !== undefined) values.location = input.location || null
  if (input.locale !== undefined) values.locale = input.locale
  if (input.avatar_url !== undefined) values.avatarUrl = input.avatar_url || null
  if (input.visibility !== undefined) {
    values.profileVisibility = JSON.stringify({
      ...parseVisibility(actor.profileVisibility),
      ...input.visibility,
    })
  }

  const updated = await db.update(users).set(values).where(and(
    eq(users.id, actor.id), isNull(users.deletedAt),
  )).returning()
  const user = updated[0]
  if (!user) throw new ProfileServiceError(404, 'USER_NOT_FOUND', 'User not found')

  await audit(db, actor.id, 'user.profile_updated', 'user', actor.id, {
    fields: Object.keys(values).filter((key) => key !== 'updatedAt'),
    usernameChanged: Boolean(values.username),
  })
  return { user: toProfileUser(user, user) }
}

export async function changePassword(
  env: Env,
  actor: User,
  input: { current_password: string; new_password: string },
  currentSessionId: string,
) {
  const valid = await verifyPassword(input.current_password, actor.passwordHash, passwordPepper(env))
  if (!valid) {
    throw new ProfileServiceError(403, 'INVALID_PASSWORD', 'Current password is incorrect')
  }
  const db = createDb(env)
  const passwordHash = await hashPassword(input.new_password, passwordPepper(env))
  await db.update(users).set({
    passwordHash,
    updatedAt: new Date().toISOString(),
  }).where(eq(users.id, actor.id))
  // 修改密码后撤销其他设备会话，保留当前会话。
  const active = await db.select({ id: sessionsTable.id }).from(sessionsTable)
    .where(and(eq(sessionsTable.userId, actor.id), isNull(sessionsTable.revokedAt)))
  for (const session of active) {
    if (session.id !== currentSessionId) {
      await db.update(sessionsTable).set({ revokedAt: new Date().toISOString() })
        .where(eq(sessionsTable.id, session.id))
    }
  }
  await audit(db, actor.id, 'user.password_changed', 'user', actor.id, {})
  return { ok: true }
}

export async function requestAccountDeletion(
  env: Env,
  actor: User,
  input: AccountDeletionInput,
) {
  const valid = await verifyPassword(input.password, actor.passwordHash, passwordPepper(env))
  if (!valid) {
    throw new ProfileServiceError(403, 'INVALID_PASSWORD', 'Password is incorrect')
  }
  const db = createDb(env)
  const existing = await db.select({ id: accountDeletionRequests.id })
    .from(accountDeletionRequests)
    .where(and(
      eq(accountDeletionRequests.userId, actor.id),
      eq(accountDeletionRequests.status, 'pending'),
    )).get()
  if (existing) {
    throw new ProfileServiceError(409, 'DELETION_ALREADY_REQUESTED', 'A deletion request is already pending')
  }
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db.insert(accountDeletionRequests).values({
    id,
    userId: actor.id,
    reason: input.reason ?? null,
    status: 'pending',
    createdAt: now,
  })
  await audit(db, actor.id, 'user.deletion_requested', 'user', actor.id, { requestId: id })
  return { request: { id, status: 'pending' as const, createdAt: now } }
}

export async function cancelAccountDeletion(env: Env, actor: User) {
  const db = createDb(env)
  const updated = await db.update(accountDeletionRequests).set({
    status: 'cancelled',
    processedAt: new Date().toISOString(),
  }).where(and(
    eq(accountDeletionRequests.userId, actor.id),
    eq(accountDeletionRequests.status, 'pending'),
  )).returning({ id: accountDeletionRequests.id })
  if (!updated.length) {
    throw new ProfileServiceError(404, 'NO_PENDING_DELETION', 'No pending deletion request')
  }
  await audit(db, actor.id, 'user.deletion_cancelled', 'user', actor.id, {
    requestId: updated[0].id,
  })
  return { ok: true }
}

export async function getAccountSecurity(env: Env, actor: User) {
  const db = createDb(env)
  const pending = await db.select({
    id: accountDeletionRequests.id,
    reason: accountDeletionRequests.reason,
    createdAt: accountDeletionRequests.createdAt,
  }).from(accountDeletionRequests).where(and(
    eq(accountDeletionRequests.userId, actor.id),
    eq(accountDeletionRequests.status, 'pending'),
  )).get()
  return {
    email: actor.email,
    emailVerifiedAt: actor.emailVerifiedAt,
    username: actor.username,
    deletionRequest: pending ?? null,
  }
}

export async function completeAccountDeletion(
  env: Env,
  admin: User,
  requestId: string,
  note?: string,
) {
  const db = createDb(env)
  const request = await db.select().from(accountDeletionRequests)
    .where(eq(accountDeletionRequests.id, requestId)).get()
  if (!request) throw new ProfileServiceError(404, 'REQUEST_NOT_FOUND', 'Deletion request not found')
  if (request.status !== 'pending') {
    throw new ProfileServiceError(409, 'REQUEST_ALREADY_PROCESSED', 'Deletion request already processed')
  }
  if (request.userId === admin.id) {
    throw new ProfileServiceError(400, 'SELF_DELETION_DENIED', 'Administrators cannot process their own deletion')
  }
  const now = new Date().toISOString()
  await db.update(accountDeletionRequests).set({
    status: 'completed',
    processedBy: admin.id,
    processedAt: now,
    note: note ?? null,
  }).where(eq(accountDeletionRequests.id, requestId))
  // 软删除账号：保留审计与内容关联，撤销全部会话。
  await db.update(users).set({ deletedAt: now, status: 'suspended', updatedAt: now })
    .where(eq(users.id, request.userId))
  await revokeAllUserSessions(env, request.userId)
  await audit(db, admin.id, 'admin.account_deleted', 'user', request.userId, {
    requestId, note: note ?? null,
  })
  await notify(db, {
    userId: request.userId,
    actorId: admin.id,
    type: 'content.moderated',
    targetType: 'user',
    targetId: request.userId,
    data: { action: 'account_deleted' },
  })
  return { ok: true }
}
