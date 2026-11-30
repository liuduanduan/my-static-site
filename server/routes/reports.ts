import { Hono } from 'hono'
import { csrfProtect, requireAuth } from '../middleware/auth'
import { createReport, listMyReports, ReportServiceError } from '../services/reports'
import type { ContextVariables, Env } from '../types/env'
import { body, errorResponse, validateJson } from '../utils/http'
import { reportCreateSchema, type ReportCreateInput } from '../validators/community'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()
route.use('*', requireAuth)

route.post('/', csrfProtect, validateJson(reportCreateSchema), async (c) => {
  return c.json(await createReport(c.env, body<ReportCreateInput>(c), c.get('user')!), 201)
})

route.get('/mine', async (c) => c.json(await listMyReports(c.env, c.get('user')!.id)))

route.onError((error, c) => {
  if (error instanceof ReportServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[reports] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
