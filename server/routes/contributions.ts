import { Hono } from 'hono'
import { contributionLeaderboard } from '../services/contributions'
import type { ContextVariables, Env } from '../types/env'
import { errorResponse } from '../utils/http'
import { leaderboardQuerySchema } from '../validators/community'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

route.get('/leaderboard', async (c) => {
  const parsed = leaderboardQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await contributionLeaderboard(c.env, parsed.data))
})

export default route
