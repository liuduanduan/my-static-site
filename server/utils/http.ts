import type { Context, MiddlewareHandler } from 'hono'
import type { ZodType } from 'zod'
import type { Env, ContextVariables } from '../types/env'

export type AppContext = Context<{ Bindings: Env; Variables: ContextVariables }>
export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 429 | 500 | 502 | 503

export function errorResponse(
  c: AppContext,
  status: ErrorStatus,
  code: string,
  message: string,
  details?: unknown,
) {
  return c.json({ error: { code, message, ...(details === undefined ? {} : { details }) } }, status)
}

export function validateJson<T>(schema: ZodType<T>): MiddlewareHandler<{
  Bindings: Env
  Variables: ContextVariables
}> {
  return async (c, next) => {
    let input: unknown
    try {
      input = await c.req.json()
    } catch {
      return errorResponse(c, 400, 'INVALID_JSON', 'Request body must be valid JSON')
    }
    const result = schema.safeParse(input)
    if (!result.success) {
      return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid request parameters',
        result.error.issues.map((issue) => ({ path: issue.path, message: issue.message })))
    }
    c.set('requestBody', result.data)
    await next()
  }
}

export function body<T>(c: AppContext): T {
  return c.get('requestBody') as T
}
