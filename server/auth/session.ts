import { and, desc, eq, gt, isNull } from 'drizzle-orm'
import { createDb } from '../db'
import { sessions, users, type Session, type User } from '../db/schema'
import type { Env } from '../types/env'
import { SESSION_TTL_SECONDS } from './cookies'
import { randomToken, sha256Hex } from './tokens'

export interface AuthContext {
  session: Session
  user: User
}

export async function createSession(
  env: Env,
  userId: string,
  userAgent?: string,
): Promise<{ session: Session; token: string; csrfToken: string }> {
  const db = createDb(env)
  const token = randomToken(32)
  const csrfToken = randomToken(32)
  const now = new Date()
  const value = {
    id: crypto.randomUUID(),
    userId,
    tokenHash: await sha256Hex(token),
    csrfToken,
    userAgent: userAgent?.slice(0, 512) ?? null,
    expiresAt: new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString(),
    createdAt: now.toISOString(),
  }
  const [session] = await db.insert(sessions).values(value).returning()
  if (!session) throw new Error('Failed to create session')
  return { session, token, csrfToken }
}

export async function getAuthByToken(env: Env, token: string): Promise<AuthContext | null> {
  if (!/^[a-f0-9]{64}$/.test(token)) return null
  const db = createDb(env)
  const tokenHash = await sha256Hex(token)
  const rows = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1)
  const auth = rows[0]
  if (!auth) return null
  const now = new Date().toISOString()
  if (
    auth.session.revokedAt ||
    auth.session.expiresAt <= now ||
    auth.user.deletedAt ||
    auth.user.status !== 'active'
  ) return null
  return auth
}

export async function revokeSessionByToken(env: Env, token: string): Promise<void> {
  const tokenHash = await sha256Hex(token)
  await createDb(env)
    .update(sessions)
    .set({ revokedAt: new Date().toISOString() })
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)))
}

export async function revokeAllUserSessions(env: Env, userId: string): Promise<void> {
  await createDb(env)
    .update(sessions)
    .set({ revokedAt: new Date().toISOString() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
}

export async function listActiveSessions(env: Env, userId: string) {
  return createDb(env)
    .select({
      id: sessions.id,
      userAgent: sessions.userAgent,
      createdAt: sessions.createdAt,
      expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .where(and(
      eq(sessions.userId, userId),
      isNull(sessions.revokedAt),
      gt(sessions.expiresAt, new Date().toISOString()),
    ))
    .orderBy(desc(sessions.createdAt))
}

export async function revokeOwnedSession(env: Env, userId: string, sessionId: string) {
  const result = await createDb(env)
    .update(sessions)
    .set({ revokedAt: new Date().toISOString() })
    .where(and(
      eq(sessions.id, sessionId),
      eq(sessions.userId, userId),
      isNull(sessions.revokedAt),
    ))
    .returning({ id: sessions.id })
  return result[0] ?? null
}

export function toPublicUser(user: User) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    displayName: user.displayName,
    avatarUrl: user.avatarUrl,
    bio: user.bio,
    location: user.location,
    role: user.role,
    status: user.status,
    reputation: user.reputation,
    locale: user.locale,
    emailVerifiedAt: user.emailVerifiedAt,
    createdAt: user.createdAt,
  }
}
