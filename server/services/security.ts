import { sha256Hex } from '../auth/tokens'
import type { AppContext } from '../utils/http'
import { errorResponse } from '../utils/http'

export async function enforceRateLimit(
  c: AppContext,
  options: { action: string; identifier?: string; limit: number; windowSeconds: number },
) {
  const ip = c.req.header('CF-Connecting-IP') ?? 'local'
  const secret = c.env.SESSION_SECRET ?? 'local-development-only'
  const key = `${options.action}:${ip}:${(options.identifier ?? '').toLowerCase()}`
  const keyHash = await sha256Hex(`${secret}:${key}`)
  const nowSeconds = Math.floor(Date.now() / 1000)
  const windowStart = Math.floor(nowSeconds / options.windowSeconds) * options.windowSeconds
  const now = new Date(nowSeconds * 1000).toISOString()

  const row = await c.env.DB.prepare(`
    INSERT INTO auth_rate_limits (key_hash, window_start, count, updated_at)
    VALUES (?, ?, 1, ?)
    ON CONFLICT(key_hash) DO UPDATE SET
      window_start = excluded.window_start,
      count = CASE WHEN auth_rate_limits.window_start = excluded.window_start
                   THEN auth_rate_limits.count + 1 ELSE 1 END,
      updated_at = excluded.updated_at
    RETURNING count
  `).bind(keyHash, windowStart, now).first<{ count: number }>()

  // 低概率清理一天前的过期记录，避免表无限增长；过期记录本身不影响计数。
  if (Math.random() < 0.01) {
    await c.env.DB.prepare('DELETE FROM auth_rate_limits WHERE window_start < ?')
      .bind(nowSeconds - 86_400).run()
  }

  if (!row || row.count > options.limit) {
    // 只告知到当前窗口结束为止的剩余秒数，而不是整个窗口长度。
    const retryAfter = Math.max(1, windowStart + options.windowSeconds - nowSeconds)
    c.header('Retry-After', String(retryAfter))
    return errorResponse(c, 429, 'RATE_LIMITED', 'Too many attempts. Please try again later.')
  }
  return null
}

export async function checkTurnstile(c: AppContext, token?: string) {
  const bypass = c.env.TURNSTILE_BYPASS_TOKEN
  if (c.env.APP_ENV !== 'production' && c.env.AUTH_TEST_MODE === 'true') {
    return token && token === bypass
      ? null
      : errorResponse(c, 403, 'TURNSTILE_FAILED', 'Anti-bot verification failed')
  }
  const secret = c.env.TURNSTILE_SECRET_KEY
  if (!secret) {
    if (c.env.APP_ENV !== 'production') return null
    return errorResponse(c, 503, 'TURNSTILE_NOT_CONFIGURED', 'Anti-bot verification is unavailable')
  }
  if (!token) return errorResponse(c, 400, 'TURNSTILE_REQUIRED', 'Anti-bot verification is required')

  const form = new FormData()
  form.set('secret', secret)
  form.set('response', token)
  const ip = c.req.header('CF-Connecting-IP')
  if (ip) form.set('remoteip', ip)
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: form,
    })
    const result = await response.json<{ success?: boolean }>()
    if (!result.success) {
      return errorResponse(c, 403, 'TURNSTILE_FAILED', 'Anti-bot verification failed')
    }
    return null
  } catch {
    return errorResponse(c, 503, 'TURNSTILE_UNAVAILABLE', 'Anti-bot verification is unavailable')
  }
}
