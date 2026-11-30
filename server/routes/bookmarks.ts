import { Hono } from 'hono'
import { z } from 'zod'
import { csrfProtect, requireAuth } from '../middleware/auth'
import {
  BookmarkServiceError, listProblemBookmarks, listSolutionBookmarks,
  toggleProblemBookmark, toggleSolutionBookmark,
} from '../services/bookmarks'
import type { ContextVariables, Env } from '../types/env'
import { errorResponse } from '../utils/http'
import { bookmarkListQuerySchema } from '../validators/community'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()
route.use('*', requireAuth)

function idParam(value: string): string | null {
  const parsed = z.string().uuid().safeParse(value)
  return parsed.success ? parsed.data : null
}

function query(value: Record<string, string>) {
  const parsed = bookmarkListQuerySchema.safeParse(value)
  return parsed.success ? parsed.data : { page: 1, limit: 20 }
}

route.get('/problems', async (c) => {
  return c.json(await listProblemBookmarks(c.env, c.get('user')!, query(c.req.query())))
})

route.post('/problems/:id', csrfProtect, async (c) => {
  const id = idParam(c.req.param('id'))
  if (!id) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid problem id')
  return c.json(await toggleProblemBookmark(c.env, id, c.get('user')!))
})

route.get('/solutions', async (c) => {
  return c.json(await listSolutionBookmarks(c.env, c.get('user')!, query(c.req.query())))
})

route.post('/solutions/:id', csrfProtect, async (c) => {
  const id = idParam(c.req.param('id'))
  if (!id) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid solution id')
  return c.json(await toggleSolutionBookmark(c.env, id, c.get('user')!))
})

route.onError((error, c) => {
  if (error instanceof BookmarkServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[bookmarks] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
