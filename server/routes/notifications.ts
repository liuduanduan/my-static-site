import { Hono } from 'hono'
import { z } from 'zod'
import { csrfProtect, requireAuth } from '../middleware/auth'
import {
  listNotifications, markAllNotificationsRead, markNotificationRead, unreadCount,
} from '../services/notifications'
import type { ContextVariables, Env } from '../types/env'
import { errorResponse } from '../utils/http'
import { notificationListQuerySchema } from '../validators/community'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()
route.use('*', requireAuth)

route.get('/', async (c) => {
  const parsed = notificationListQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await listNotifications(c.env, c.get('user')!.id, {
    page: parsed.data.page,
    limit: parsed.data.limit,
    unreadOnly: parsed.data.unread === 'true',
  }))
})

route.get('/count', async (c) => {
  return c.json({ unread: await unreadCount(c.env, c.get('user')!.id) })
})

route.post('/read-all', csrfProtect, async (c) => {
  return c.json({ updated: await markAllNotificationsRead(c.env, c.get('user')!.id) })
})

route.post('/:id/read', csrfProtect, async (c) => {
  const parsed = z.string().uuid().safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid notification id')
  const ok = await markNotificationRead(c.env, c.get('user')!.id, parsed.data)
  if (!ok) return errorResponse(c, 404, 'NOTIFICATION_NOT_FOUND', 'Notification not found')
  return c.json({ ok: true })
})

export default route
