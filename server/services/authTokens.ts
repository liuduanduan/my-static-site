import { and, eq, gt, isNull } from 'drizzle-orm'
import { createDb } from '../db'
import { emailVerificationTokens, passwordResetTokens } from '../db/schema'
import type { Env } from '../types/env'
import { randomToken, sha256Hex } from '../auth/tokens'

const nowIso = () => new Date().toISOString()

async function issueToken(
  env: Env,
  userId: string,
  kind: 'email' | 'password',
): Promise<string> {
  const db = createDb(env)
  const table = kind === 'email' ? emailVerificationTokens : passwordResetTokens
  const token = randomToken(32)
  const now = nowIso()
  await db.update(table).set({ usedAt: now })
    .where(and(eq(table.userId, userId), isNull(table.usedAt)))
  await db.insert(table).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash: await sha256Hex(token),
    expiresAt: new Date(Date.now() + (kind === 'email' ? 24 * 60 * 60 : 60 * 60) * 1000).toISOString(),
    createdAt: now,
  })
  return token
}

export function issueEmailVerificationToken(env: Env, userId: string) {
  return issueToken(env, userId, 'email')
}

export function issuePasswordResetToken(env: Env, userId: string) {
  return issueToken(env, userId, 'password')
}

export async function consumeEmailVerificationToken(env: Env, token: string) {
  const db = createDb(env)
  const hash = await sha256Hex(token)
  const rows = await db.update(emailVerificationTokens)
    .set({ usedAt: nowIso() })
    .where(and(
      eq(emailVerificationTokens.tokenHash, hash),
      isNull(emailVerificationTokens.usedAt),
      gt(emailVerificationTokens.expiresAt, nowIso()),
    ))
    .returning({ userId: emailVerificationTokens.userId })
  return rows[0]?.userId ?? null
}

export async function consumePasswordResetToken(env: Env, token: string) {
  const db = createDb(env)
  const hash = await sha256Hex(token)
  const rows = await db.update(passwordResetTokens)
    .set({ usedAt: nowIso() })
    .where(and(
      eq(passwordResetTokens.tokenHash, hash),
      isNull(passwordResetTokens.usedAt),
      gt(passwordResetTokens.expiresAt, nowIso()),
    ))
    .returning({ userId: passwordResetTokens.userId })
  return rows[0]?.userId ?? null
}
