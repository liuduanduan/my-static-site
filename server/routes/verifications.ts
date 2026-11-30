import { Hono } from 'hono'
import { z } from 'zod'
import { csrfProtect, requireRole } from '../middleware/auth'
import { reviewVerification, SolutionServiceError } from '../services/solutions'
import type { ContextVariables, Env } from '../types/env'
import { body, errorResponse, validateJson } from '../utils/http'
import { verificationReviewSchema, type VerificationReviewInput } from '../validators/solutions'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

route.post('/:id/review', requireRole('admin'), csrfProtect, validateJson(verificationReviewSchema), async (c) => {
  const parsed = z.string().uuid().safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid verification id')
  return c.json(await reviewVerification(
    c.env, parsed.data, body<VerificationReviewInput>(c), c.get('user')!,
  ))
})

route.onError((error, c) => {
  if (error instanceof SolutionServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[verifications] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
