import { Hono } from 'hono'
import { csrfProtect, requireAuth } from '../middleware/auth'
import {
  aiStatus, analyzeProblem, assistSolution, findSimilarProblems,
  summarizeProblemSolutions, translateContent, AiServiceError,
} from '../services/ai'
import { enforceRateLimit } from '../services/security'
import type { ContextVariables, Env } from '../types/env'
import { body, errorResponse, validateJson, type AppContext } from '../utils/http'
import {
  aiAnalyzeSchema, aiProblemSchema, aiSimilarQuerySchema, aiSolutionAssistSchema,
  aiTranslateSchema, type AiAnalyzeInput, type AiSolutionAssistInput, type AiTranslateInput,
} from '../validators/ai'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

route.get('/status', async (c) => c.json(aiStatus(c.env)))

async function limit(c: AppContext, action: string, max = 10) {
  return enforceRateLimit(c, {
    action: `ai:${action}`,
    identifier: c.get('user')?.id,
    limit: max,
    windowSeconds: 60,
  })
}

route.post('/analyze', requireAuth, csrfProtect, validateJson(aiAnalyzeSchema), async (c) => {
  const limited = await limit(c, 'analyze')
  if (limited) return limited
  return c.json(await analyzeProblem(c.env, body<AiAnalyzeInput>(c), c.get('user')!))
})

route.get('/similar', requireAuth, async (c) => {
  const limited = await limit(c, 'similar', 30)
  if (limited) return limited
  const parsed = aiSimilarQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await findSimilarProblems(c.env, parsed.data.q, parsed.data.limit))
})

route.post('/summarize-solutions', requireAuth, csrfProtect, validateJson(aiProblemSchema),
  async (c) => {
    const limited = await limit(c, 'summarize', 5)
    if (limited) return limited
    return c.json(await summarizeProblemSolutions(
      c.env, body<{ problem_id: string }>(c).problem_id, c.get('user')!,
    ))
  })

route.post('/assist-solution', requireAuth, csrfProtect, validateJson(aiSolutionAssistSchema),
  async (c) => {
    const limited = await limit(c, 'assist', 8)
    if (limited) return limited
    return c.json(await assistSolution(c.env, body<AiSolutionAssistInput>(c), c.get('user')!))
  })

route.post('/translate', requireAuth, csrfProtect, validateJson(aiTranslateSchema), async (c) => {
  const limited = await limit(c, 'translate', 15)
  if (limited) return limited
  return c.json(await translateContent(c.env, body<AiTranslateInput>(c), c.get('user')!))
})

route.onError((error, c) => {
  if (error instanceof AiServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[ai] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
