import { Hono } from 'hono'
import { z } from 'zod'
import { csrfProtect, requireAuth } from '../middleware/auth'
import {
  createProblem, deleteProblem, getProblem, getProblemMetadata,
  listProblems, ProblemServiceError, updateProblem,
} from '../services/problems'
import { createProblemComment, listProblemComments } from '../services/solutions'
import type { ContextVariables, Env } from '../types/env'
import { body, errorResponse, validateJson } from '../utils/http'
import {
  createProblemSchema, problemListQuerySchema, updateProblemSchema,
  type CreateProblemInput, type ProblemListQuery, type UpdateProblemInput,
} from '../validators/problems'
import { commentCreateSchema, type CommentCreateInput } from '../validators/solutions'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()
const idSchema = z.string().uuid()

function problemId(value: string) {
  const parsed = idSchema.safeParse(value)
  if (!parsed.success) throw new ProblemServiceError(400, 'VALIDATION_ERROR', 'Invalid problem id')
  return parsed.data
}

function listQuery(value: Record<string, string>) {
  const parsed = problemListQuerySchema.safeParse(value)
  if (!parsed.success) {
    throw new ProblemServiceError(400, 'VALIDATION_ERROR', 'Invalid problem list query')
  }
  return parsed.data
}

route.get('/meta', async (c) => c.json(await getProblemMetadata(c.env)))

route.get('/mine', requireAuth, async (c) => {
  const query: ProblemListQuery = listQuery(c.req.query())
  return c.json(await listProblems(c.env, query, c.get('user')!, true))
})

route.get('/', async (c) => {
  return c.json(await listProblems(c.env, listQuery(c.req.query()), c.get('user')))
})

route.post('/', requireAuth, csrfProtect, validateJson(createProblemSchema), async (c) => {
  const problem = await createProblem(c.env, body<CreateProblemInput>(c), c.get('user')!)
  return c.json({ problem }, 201)
})

route.get('/:id', async (c) => {
  const problem = await getProblem(c.env, problemId(c.req.param('id')), c.get('user'))
  return c.json({ problem })
})

route.patch('/:id', requireAuth, csrfProtect, validateJson(updateProblemSchema), async (c) => {
  const problem = await updateProblem(
    c.env, problemId(c.req.param('id')), body<UpdateProblemInput>(c), c.get('user')!,
  )
  return c.json({ problem })
})

route.get('/:id/comments', async (c) => {
  return c.json(await listProblemComments(c.env, problemId(c.req.param('id')), c.get('user')))
})

route.post('/:id/comments', requireAuth, csrfProtect, validateJson(commentCreateSchema), async (c) => {
  return c.json(await createProblemComment(
    c.env, problemId(c.req.param('id')), body<CommentCreateInput>(c), c.get('user')!,
  ), 201)
})

route.delete('/:id', requireAuth, csrfProtect, async (c) => {
  await deleteProblem(c.env, problemId(c.req.param('id')), c.get('user')!)
  return c.json({ ok: true })
})

route.onError((error, c) => {
  if (error instanceof ProblemServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[problems] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
