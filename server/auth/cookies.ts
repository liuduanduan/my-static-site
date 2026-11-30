import { setCookie, deleteCookie } from 'hono/cookie'
import type { Env } from '../types/env'
import type { AppContext } from '../utils/http'

export const SESSION_COOKIE = 'solve_one_session'
export const CSRF_COOKIE = 'solve_one_csrf'
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30

function cookieOptions(env: Env, maxAge: number) {
  return {
    path: '/',
    httpOnly: true,
    secure: env.APP_ENV === 'production',
    sameSite: 'Lax' as const,
    maxAge,
  }
}

export function setAuthCookies(
  c: AppContext,
  sessionToken: string,
  csrfToken: string,
) {
  setCookie(c, SESSION_COOKIE, sessionToken, cookieOptions(c.env, SESSION_TTL_SECONDS))
  // CSRF 双重提交 Cookie 必须可被前端读取，但不能读取 Session Cookie。
  setCookie(c, CSRF_COOKIE, csrfToken, {
    ...cookieOptions(c.env, SESSION_TTL_SECONDS),
    httpOnly: false,
  })
}

export function clearAuthCookies(c: AppContext) {
  const options = { path: '/', secure: c.env.APP_ENV === 'production', sameSite: 'Lax' as const }
  deleteCookie(c, SESSION_COOKIE, options)
  deleteCookie(c, CSRF_COOKIE, options)
}
