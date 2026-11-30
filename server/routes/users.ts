import { Hono } from 'hono'
import { z } from 'zod'
import { getPublicProfile, ProfileServiceError } from '../services/profiles'
import type { ContextVariables, Env } from '../types/env'
import { errorResponse } from '../utils/http'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

route.get('/:username', async (c) => {
  const username = c.req.param('username')
  const parsed = z.string().regex(/^[A-Za-z0-9_]{3,32}$/).safeParse(username)
  if (!parsed.success) {
    return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid username')
  }
  return c.json(await getPublicProfile(c.env, parsed.data, c.get('user')))
})

route.onError((error, c) => {
  if (error instanceof ProfileServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[users] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
