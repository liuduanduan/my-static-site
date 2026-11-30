import { ApiError } from '@/api/client'

/** 把服务端错误码映射为 i18n key，避免在组件中散落硬编码文案。 */
export function problemErrorKey(code: string): string {
  switch (code) {
    case 'ACCEPTED_SOLUTION_REQUIRED':
    case 'ACCEPTED_SOLUTION_INVALID':
      return 'problems.errors.solvedRequiresAccepted'
    case 'INVALID_STATUS_TRANSITION':
      return 'problems.errors.invalidTransition'
    case 'VERSION_CONFLICT':
      return 'problems.errors.conflict'
    case 'FORBIDDEN':
      return 'problems.errors.forbidden'
    case 'INVALID_CATEGORY':
      return 'problems.errors.invalidCategory'
    case 'INVALID_TAGS':
      return 'problems.errors.invalidTags'
    case 'PROBLEM_NOT_FOUND':
    case 'PROBLEM_DELETED':
      return 'problems.errors.notFound'
    default:
      return 'problems.errors.generic'
  }
}

export function errorKeyFor(error: unknown): string {
  return error instanceof ApiError ? problemErrorKey(error.code) : 'problems.errors.generic'
}
