import { Hono } from 'hono'
import { z } from 'zod'
import { csrfProtect, requireAuth } from '../middleware/auth'
import { deleteComment, SolutionServiceError, updateComment } from '../services/solutions'
import type { ContextVariables, Env } from '../types/env'
import { body, errorResponse, validateJson } from '../utils/http'
import { commentUpdateSchema, type CommentUpdateInput } from '../validators/solutions'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

function commentId(value: string) {
  const parsed = z.string().uuid().safeParse(value)
  if (!parsed.success) throw new SolutionServiceError(400, 'VALIDATION_ERROR', 'Invalid comment id')
  return parsed.data
}

route.patch('/:id', requireAuth, csrfProtect, validateJson(commentUpdateSchema), async (c) => {
  return c.json(await updateComment(
    c.env, commentId(c.req.param('id')), body<CommentUpdateInput>(c), c.get('user')!,
  ))
})

route.delete('/:id', requireAuth, csrfProtect, async (c) => {
  await deleteComment(c.env, commentId(c.req.param('id')), c.get('user')!)
  return c.json({ ok: true })
})

route.onError((error, c) => {
  if (error instanceof SolutionServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[comments] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
