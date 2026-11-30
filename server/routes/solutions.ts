import { Hono } from 'hono'
import { z } from 'zod'
import { csrfProtect, requireAuth } from '../middleware/auth'
import {
  acceptSolution, createSolution, createSolutionComment, createVerification,
  deleteSolution, getSolution, listSolutionComments, listSolutions,
  listVerifications, SolutionServiceError, updateSolution, voteSolution,
} from '../services/solutions'
import type { ContextVariables, Env } from '../types/env'
import { body, errorResponse, validateJson, type AppContext } from '../utils/http'
import {
  commentCreateSchema, createSolutionSchema, solutionListQuerySchema,
  updateSolutionSchema, voteSchema, verificationCreateSchema,
  type CommentCreateInput, type CreateSolutionInput, type SolutionListQuery,
  type UpdateSolutionInput, type VerificationCreateInput, type VoteInput,
} from '../validators/solutions'

const idSchema = z.string().uuid()

function solutionId(value: string) {
  const parsed = idSchema.safeParse(value)
  if (!parsed.success) throw new SolutionServiceError(400, 'VALIDATION_ERROR', 'Invalid solution id')
  return parsed.data
}

function listQuery(value: Record<string, string>): SolutionListQuery {
  const parsed = solutionListQuerySchema.safeParse(value)
  if (!parsed.success) {
    throw new SolutionServiceError(400, 'VALIDATION_ERROR', 'Invalid solution list query')
  }
  return parsed.data
}

function handleError(error: Error, c: AppContext) {
  if (error instanceof SolutionServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[solutions] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
}

// ============ /api/solutions ============
const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

route.get('/:id', async (c) => {
  return c.json(await getSolution(c.env, solutionId(c.req.param('id')), c.get('user')))
})

route.patch('/:id', requireAuth, csrfProtect, validateJson(updateSolutionSchema), async (c) => {
  return c.json(await updateSolution(
    c.env, solutionId(c.req.param('id')), body<UpdateSolutionInput>(c), c.get('user')!,
  ))
})

route.delete('/:id', requireAuth, csrfProtect, async (c) => {
  await deleteSolution(c.env, solutionId(c.req.param('id')), c.get('user')!)
  return c.json({ ok: true })
})

route.post('/:id/accept', requireAuth, csrfProtect, async (c) => {
  return c.json(await acceptSolution(c.env, solutionId(c.req.param('id')), c.get('user')!))
})

route.post('/:id/vote', requireAuth, csrfProtect, validateJson(voteSchema), async (c) => {
  const input = body<VoteInput>(c)
  return c.json(await voteSolution(c.env, solutionId(c.req.param('id')), input.value, c.get('user')!))
})

route.get('/:id/comments', async (c) => {
  return c.json(await listSolutionComments(c.env, solutionId(c.req.param('id')), c.get('user')))
})

route.post('/:id/comments', requireAuth, csrfProtect, validateJson(commentCreateSchema), async (c) => {
  return c.json(await createSolutionComment(
    c.env, solutionId(c.req.param('id')), body<CommentCreateInput>(c), c.get('user')!,
  ), 201)
})

route.get('/:id/verifications', async (c) => {
  return c.json(await listVerifications(c.env, solutionId(c.req.param('id')), c.get('user')))
})

route.post('/:id/verifications', requireAuth, csrfProtect, validateJson(verificationCreateSchema), async (c) => {
  return c.json(await createVerification(
    c.env, solutionId(c.req.param('id')), body<VerificationCreateInput>(c), c.get('user')!,
  ), 201)
})

route.onError(handleError)

// ============ /api/problems/:id/solutions ============
export const problemSolutionsRoute = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

problemSolutionsRoute.get('/:id/solutions', async (c) => {
  return c.json(await listSolutions(
    c.env, solutionId(c.req.param('id')), listQuery(c.req.query()), c.get('user'),
  ))
})

problemSolutionsRoute.post(
  '/:id/solutions',
  requireAuth,
  csrfProtect,
  validateJson(createSolutionSchema),
  async (c) => {
    return c.json(await createSolution(
      c.env, solutionId(c.req.param('id')), body<CreateSolutionInput>(c), c.get('user')!,
    ), 201)
  },
)

problemSolutionsRoute.onError(handleError)

export default route
