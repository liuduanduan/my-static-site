import { ApiError } from '@/api/client'

/** 服务端错误码 → i18n key。 */
export function authErrorKey(error: unknown): string {
  if (!(error instanceof ApiError)) return 'auth.errors.network'
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return 'auth.errors.invalidCredentials'
    case 'ACCOUNT_EXISTS':
      return 'auth.errors.accountExists'
    case 'RATE_LIMITED':
      return 'auth.errors.rateLimited'
    case 'TURNSTILE_FAILED':
    case 'TURNSTILE_REQUIRED':
    case 'TURNSTILE_NOT_CONFIGURED':
    case 'TURNSTILE_UNAVAILABLE':
      return 'auth.errors.antiBot'
    case 'VALIDATION_ERROR':
      return 'auth.errors.validation'
    default:
      return 'auth.errors.generic'
  }
}

const serverFieldKeys: Record<string, string> = {
  username: 'auth.validation.usernameInvalid',
  email: 'auth.validation.emailInvalid',
  password: 'auth.validation.passwordWeak',
}

/** 将后端 VALIDATION_ERROR 的字段错误映射到表单字段。 */
export function serverFieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_ERROR' || !error.details) return {}
  const result: Record<string, string> = {}
  for (const detail of error.details) {
    const field = typeof detail.path[0] === 'string' ? detail.path[0] : ''
    const key = serverFieldKeys[field]
    if (key) result[field] = key
  }
  return result
}

/** 只接受站内绝对路径，防止开放重定向。 */
export function safeRedirect(value: unknown): string | null {
  if (typeof value !== 'string') return null
  if (!value.startsWith('/') || value.startsWith('//')) return null
  return value
}
