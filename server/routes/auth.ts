import { Hono } from 'hono'
import { and, eq, isNull, or } from 'drizzle-orm'
import { getCookie } from 'hono/cookie'
import { z } from 'zod'
import { createDb } from '../db'
import { users } from '../db/schema'
import type { Env, ContextVariables } from '../types/env'
import { hashPassword, verifyPassword, passwordPepper, passwordNeedsRehash, DUMMY_PASSWORD_HASH } from '../auth/password'
import {
  createSession, getAuthByToken, listActiveSessions, revokeAllUserSessions,
  revokeOwnedSession, toPublicUser,
} from '../auth/session'
import { clearAuthCookies, setAuthCookies, SESSION_COOKIE } from '../auth/cookies'
import { isTestMode } from '../auth/tokens'
import { csrfProtect, requireAuth } from '../middleware/auth'
import { body, errorResponse, validateJson } from '../utils/http'
import { checkTurnstile, enforceRateLimit } from '../services/security'
import {
  consumeEmailVerificationToken, consumePasswordResetToken,
  issueEmailVerificationToken, issuePasswordResetToken,
} from '../services/authTokens'
import { sendPasswordResetEmail, sendVerificationEmail } from '../services/email'
import {
  loginSchema, emailOnlySchema, registerSchema, resetPasswordSchema, verifyEmailSchema,
  type EmailOnlyInput, type LoginInput, type RegisterInput, type ResetPasswordInput,
  type VerifyEmailInput,
} from '../validators/auth'

const auth = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

function devTokens(env: Env, values: Record<string, string>) {
  return isTestMode(env) ? { devTokens: values } : {}
}

auth.post('/register', validateJson(registerSchema), async (c) => {
  const input = body<RegisterInput>(c)
  const limited = await enforceRateLimit(c, { action: 'register', limit: 5, windowSeconds: 900 })
  if (limited) return limited
  const botError = await checkTurnstile(c, input.turnstileToken)
  if (botError) return botError

  const db = createDb(c.env)
  const existing = await db.select({ id: users.id }).from(users)
    .where(or(eq(users.username, input.username), eq(users.emailNormalized, input.email)))
    .limit(1)
  if (existing.length) {
    return errorResponse(c, 409, 'ACCOUNT_EXISTS', 'Username or email is already in use')
  }

  const passwordHash = await hashPassword(input.password, passwordPepper(c.env))
  const userId = crypto.randomUUID()
  try {
    await db.insert(users).values({
      id: userId,
      username: input.username,
      email: input.email,
      emailNormalized: input.email,
      passwordHash,
      displayName: input.displayName ?? input.username,
      role: 'user',
      reputation: 0,
      locale: c.get('detectedLocale'),
    })
  } catch (error) {
    if (String(error).includes('UNIQUE')) {
      return errorResponse(c, 409, 'ACCOUNT_EXISTS', 'Username or email is already in use')
    }
    throw error
  }

  const verificationToken = await issueEmailVerificationToken(c.env, userId)
  const emailResult = await sendVerificationEmail(c.env, input.email, verificationToken)
  const created = await createSession(c.env, userId, c.req.header('User-Agent'))
  setAuthCookies(c, created.token, created.csrfToken)
  const user = await db.select().from(users).where(eq(users.id, userId)).get()
  if (!user) throw new Error('Registered user could not be loaded')
  return c.json({
    user: toPublicUser(user),
    emailSent: emailResult.sent,
    ...devTokens(c.env, { emailVerification: verificationToken }),
  }, 201)
})

auth.post('/login', validateJson(loginSchema), async (c) => {
  const input = body<LoginInput>(c)
  const limited = await enforceRateLimit(c, {
    action: 'login', identifier: input.identifier, limit: 10, windowSeconds: 900,
  })
  if (limited) return limited
  const botError = await checkTurnstile(c, input.turnstileToken)
  if (botError) return botError

  const db = createDb(c.env)
  const where = input.identifier.includes('@')
    ? eq(users.emailNormalized, input.identifier.toLowerCase())
    : eq(users.username, input.identifier)
  const user = await db.select().from(users).where(and(where, isNull(users.deletedAt))).get()
  // 无论账号是否存在都执行一次等成本密码派生，且对外返回统一错误。
  const pepper = passwordPepper(c.env)
  const valid = await verifyPassword(
    input.password,
    user?.passwordHash ?? DUMMY_PASSWORD_HASH,
    pepper,
  )
  if (!user || !valid) {
    return errorResponse(c, 401, 'INVALID_CREDENTIALS', 'Invalid username/email or password')
  }
  if (user.status !== 'active') {
    return errorResponse(c, 403, 'ACCOUNT_SUSPENDED', 'This account has been suspended')
  }

  // 历史哈希（v1 或旧迭代参数）在登录成功后按当前参数透明升级，不修改密码本身。
  if (passwordNeedsRehash(user.passwordHash)) {
    const upgraded = await hashPassword(input.password, pepper)
    await db.update(users).set({ passwordHash: upgraded }).where(eq(users.id, user.id))
  }

  // 防止 Session 固定：登录成功总创建新 Session，并撤销请求中已有的旧 Session。
  const oldToken = getCookie(c, SESSION_COOKIE)
  if (oldToken) {
    const oldAuth = await getAuthByToken(c.env, oldToken)
    if (oldAuth) await revokeOwnedSession(c.env, oldAuth.user.id, oldAuth.session.id)
  }
  const created = await createSession(c.env, user.id, c.req.header('User-Agent'))
  await db.update(users).set({ lastLoginAt: new Date().toISOString() }).where(eq(users.id, user.id))
  setAuthCookies(c, created.token, created.csrfToken)
  return c.json({ user: toPublicUser(user) })
})

auth.post('/logout', requireAuth, csrfProtect, async (c) => {
  await revokeOwnedSession(c.env, c.get('user')!.id, c.get('session')!.id)
  clearAuthCookies(c)
  return c.json({ ok: true })
})

auth.get('/me', requireAuth, async (c) => c.json({ user: toPublicUser(c.get('user')!) }))

auth.get('/sessions', requireAuth, async (c) => {
  const currentId = c.get('session')!.id
  const items = await listActiveSessions(c.env, c.get('user')!.id)
  return c.json({ sessions: items.map((item) => ({ ...item, current: item.id === currentId })) })
})

auth.delete('/sessions/:id', requireAuth, csrfProtect, async (c) => {
  const parsed = z.string().uuid().safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid session id')
  const revoked = await revokeOwnedSession(c.env, c.get('user')!.id, parsed.data)
  if (!revoked) return errorResponse(c, 404, 'SESSION_NOT_FOUND', 'Session not found')
  if (revoked.id === c.get('session')!.id) clearAuthCookies(c)
  return c.json({ ok: true })
})

auth.post('/verify-email', validateJson(verifyEmailSchema), async (c) => {
  const input = body<VerifyEmailInput>(c)
  const userId = await consumeEmailVerificationToken(c.env, input.token)
  if (!userId) return errorResponse(c, 400, 'TOKEN_INVALID', 'Verification token is invalid or expired')
  await createDb(c.env).update(users)
    .set({ emailVerifiedAt: new Date().toISOString() })
    .where(eq(users.id, userId))
  return c.json({ ok: true })
})

auth.post('/resend-verification', validateJson(emailOnlySchema), async (c) => {
  const input = body<EmailOnlyInput>(c)
  const limited = await enforceRateLimit(c, {
    action: 'resend-verification', identifier: input.email, limit: 5, windowSeconds: 900,
  })
  if (limited) return limited
  const botError = await checkTurnstile(c, input.turnstileToken)
  if (botError) return botError
  const user = await createDb(c.env).select().from(users)
    .where(and(eq(users.emailNormalized, input.email), isNull(users.deletedAt))).get()
  let token: string | undefined
  if (user && !user.emailVerifiedAt) {
    token = await issueEmailVerificationToken(c.env, user.id)
    await sendVerificationEmail(c.env, user.email, token)
  }
  return c.json({
    ok: true,
    message: 'If the account exists and is unverified, a verification email has been requested.',
    ...(token ? devTokens(c.env, { emailVerification: token }) : {}),
  })
})

auth.post('/forgot-password', validateJson(emailOnlySchema), async (c) => {
  const input = body<EmailOnlyInput>(c)
  const limited = await enforceRateLimit(c, {
    action: 'forgot-password', identifier: input.email, limit: 5, windowSeconds: 900,
  })
  if (limited) return limited
  const botError = await checkTurnstile(c, input.turnstileToken)
  if (botError) return botError
  const user = await createDb(c.env).select().from(users)
    .where(and(eq(users.emailNormalized, input.email), isNull(users.deletedAt))).get()
  let token: string | undefined
  if (user) {
    token = await issuePasswordResetToken(c.env, user.id)
    await sendPasswordResetEmail(c.env, user.email, token)
  }
  return c.json({
    ok: true,
    message: 'If the account exists, a password reset email has been requested.',
    ...(token ? devTokens(c.env, { passwordReset: token }) : {}),
  })
})

auth.post('/reset-password', validateJson(resetPasswordSchema), async (c) => {
  const limited = await enforceRateLimit(c, { action: 'reset-password', limit: 10, windowSeconds: 900 })
  if (limited) return limited
  const input = body<ResetPasswordInput>(c)
  // 先消费令牌再计算密码哈希，避免无效令牌触发昂贵的 KDF 计算。
  const userId = await consumePasswordResetToken(c.env, input.token)
  if (!userId) return errorResponse(c, 400, 'TOKEN_INVALID', 'Reset token is invalid or expired')
  const passwordHash = await hashPassword(input.password, passwordPepper(c.env))
  await createDb(c.env).update(users).set({ passwordHash }).where(eq(users.id, userId))
  await revokeAllUserSessions(c.env, userId)
  clearAuthCookies(c)
  return c.json({ ok: true })
})

export default auth
