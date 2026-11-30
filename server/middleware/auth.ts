import type { Context, MiddlewareHandler } from 'hono'
import { getCookie } from 'hono/cookie'
import type { Env, ContextVariables } from '../types/env'
import type { Role } from '../auth/permissions'
import { getAuthByToken } from '../auth/session'
import { CSRF_COOKIE, SESSION_COOKIE } from '../auth/cookies'
import { constantTimeEqual } from '../auth/tokens'
import { errorResponse, type AppContext } from '../utils/http'

type H = MiddlewareHandler<{ Bindings: Env; Variables: ContextVariables }>

export const optionalAuth: H = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) {
    const auth = await getAuthByToken(c.env, token)
    if (auth) {
      c.set('user', auth.user)
      c.set('session', auth.session)
    }
  }
  await next()
}

export const requireAuth: H = async (c, next) => {
  if (!c.get('user') || !c.get('session')) {
    return errorResponse(c as AppContext, 401, 'UNAUTHENTICATED', 'Authentication required')
  }
  await next()
}

export function requireRole(...roles: Exclude<Role, 'guest'>[]): H {
  return async (c, next) => {
    const user = c.get('user')
    if (!user) return errorResponse(c as AppContext, 401, 'UNAUTHENTICATED', 'Authentication required')
    if (!roles.includes(user.role)) {
      return errorResponse(c as AppContext, 403, 'FORBIDDEN', 'Insufficient permissions')
    }
    await next()
  }
}

/** 对登录后的状态变更执行 Session 绑定 + 双重提交 Cookie CSRF 校验。 */
export const csrfProtect: H = async (c, next) => {
  const session = c.get('session')
  if (!session) return errorResponse(c as AppContext, 401, 'UNAUTHENTICATED', 'Authentication required')
  const header = c.req.header('X-CSRF-Token')
  const cookie = getCookie(c as Context, CSRF_COOKIE)
  if (!header || !cookie ||
      !constantTimeEqual(header, cookie) ||
      !constantTimeEqual(header, session.csrfToken)) {
    return errorResponse(c as AppContext, 403, 'CSRF_INVALID', 'Invalid CSRF token')
  }
  await next()
}
