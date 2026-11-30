import { Hono } from 'hono'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { createDb } from '../db'
import { auditLogs, users } from '../db/schema'
import type { Env, ContextVariables } from '../types/env'
import { csrfProtect, requireRole } from '../middleware/auth'
import { body, errorResponse, validateJson, type AppContext } from '../utils/http'
import { changeRoleSchema, type ChangeRoleInput } from '../validators/auth'
import { toPublicUser } from '../auth/session'
import {
  createCategory, createTag, getDashboard, listCategories, listContent,
  listDeletionRequests, listTags, listUsers, mergeTags, moderateContent,
  setUserStatus, updateCategory, AdminServiceError,
} from '../services/admin'
import { completeAccountDeletion, ProfileServiceError } from '../services/profiles'
import { listReports, resolveReport, ReportServiceError } from '../services/reports'
import {
  adminContentQuerySchema, adminDeletionQuerySchema, adminModerationSchema,
  adminUserQuerySchema, adminUserStatusSchema, categoryCreateSchema, categoryUpdateSchema,
  deletionProcessSchema, tagCreateSchema, tagMergeSchema,
  type AdminContentQuery, type AdminModerationInput, type AdminUserQuery,
  type AdminUserStatusInput, type CategoryCreateInput, type CategoryUpdateInput,
  type DeletionProcessInput, type TagCreateInput, type TagMergeInput,
} from '../validators/admin'
import {
  reportListQuerySchema, reportResolveSchema,
  type ReportListQuery, type ReportResolveInput,
} from '../validators/community'

const admin = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

const uuid = z.string().uuid()

function id(value: string, label = 'id') {
  const parsed = uuid.safeParse(value)
  if (!parsed.success) throw new AdminServiceError(400, 'VALIDATION_ERROR', `Invalid ${label}`)
  return parsed.data
}

function handleError(error: Error, c: AppContext) {
  if (error instanceof AdminServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  if (error instanceof ReportServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  if (error instanceof ProfileServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[admin] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
}

admin.onError(handleError)

// ============ Dashboard ============
admin.get('/dashboard', requireRole('admin', 'moderator'), async (c) => {
  return c.json(await getDashboard(c.env))
})

// ============ Users ============
admin.get('/users', requireRole('admin', 'moderator'), async (c) => {
  const parsed = adminUserQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await listUsers(c.env, parsed.data as AdminUserQuery, c.get('user')!.role))
})

admin.patch('/users/:id/status', requireRole('admin'), csrfProtect,
  validateJson(adminUserStatusSchema), async (c) => {
    return c.json(await setUserStatus(
      c.env, id(c.req.param('id'), 'user id'), body<AdminUserStatusInput>(c), c.get('user')!,
    ))
  })

admin.patch(
  '/users/:id/role',
  requireRole('admin'),
  csrfProtect,
  validateJson(changeRoleSchema),
  async (c) => {
    const targetId = id(c.req.param('id'), 'user id')
    const actor = c.get('user')!
    if (actor.id === targetId) {
      return errorResponse(c, 400, 'SELF_ROLE_CHANGE_DENIED', 'Administrators cannot change their own role')
    }
    const input = body<ChangeRoleInput>(c)
    const db = createDb(c.env)
    const updated = await db.update(users).set({ role: input.role })
      .where(eq(users.id, targetId)).returning()
    const target = updated[0]
    if (!target) return errorResponse(c, 404, 'USER_NOT_FOUND', 'User not found')
    await db.insert(auditLogs).values({
      id: crypto.randomUUID(),
      actorId: actor.id,
      action: 'admin.user_role_changed',
      targetType: 'user',
      targetId,
      detail: JSON.stringify({ to: input.role }),
      createdAt: new Date().toISOString(),
    })
    return c.json({ user: toPublicUser(target) })
  },
)

// ============ Content moderation ============
admin.get('/content', requireRole('admin', 'moderator'), async (c) => {
  const parsed = adminContentQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await listContent(c.env, parsed.data as AdminContentQuery))
})

admin.post('/content/:type/:id/moderate', requireRole('admin', 'moderator'), csrfProtect,
  validateJson(adminModerationSchema), async (c) => {
    const type = c.req.param('type')
    if (type !== 'problem' && type !== 'solution' && type !== 'comment') {
      return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid content type')
    }
    return c.json(await moderateContent(
      c.env, type, id(c.req.param('id'), 'content id'), body<AdminModerationInput>(c), c.get('user')!,
    ))
  })

// ============ Reports ============
admin.get('/reports', requireRole('admin', 'moderator'), async (c) => {
  const parsed = reportListQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await listReports(c.env, parsed.data as ReportListQuery))
})

admin.patch('/reports/:id', requireRole('admin', 'moderator'), csrfProtect,
  validateJson(reportResolveSchema), async (c) => {
    return c.json(await resolveReport(
      c.env, id(c.req.param('id'), 'report id'), body<ReportResolveInput>(c), c.get('user')!,
    ))
  })

// ============ Categories / tags ============
admin.get('/categories', requireRole('admin', 'moderator'), async (c) => {
  return c.json(await listCategories(c.env))
})

admin.post('/categories', requireRole('admin'), csrfProtect, validateJson(categoryCreateSchema),
  async (c) => {
    return c.json(await createCategory(c.env, body<CategoryCreateInput>(c), c.get('user')!), 201)
  })

admin.patch('/categories/:id', requireRole('admin'), csrfProtect, validateJson(categoryUpdateSchema),
  async (c) => {
    return c.json(await updateCategory(
      c.env, id(c.req.param('id'), 'category id'), body<CategoryUpdateInput>(c), c.get('user')!,
    ))
  })

admin.get('/tags', requireRole('admin', 'moderator'), async (c) => {
  return c.json(await listTags(c.env))
})

admin.post('/tags', requireRole('admin'), csrfProtect, validateJson(tagCreateSchema), async (c) => {
  return c.json(await createTag(c.env, body<TagCreateInput>(c), c.get('user')!), 201)
})

admin.post('/tags/merge', requireRole('admin'), csrfProtect, validateJson(tagMergeSchema), async (c) => {
  return c.json(await mergeTags(c.env, body<TagMergeInput>(c), c.get('user')!))
})

// ============ Account deletion requests ============
admin.get('/deletion-requests', requireRole('admin'), async (c) => {
  const parsed = adminDeletionQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await listDeletionRequests(c.env, parsed.data.status))
})

admin.post('/deletion-requests/:id/complete', requireRole('admin'), csrfProtect,
  validateJson(deletionProcessSchema), async (c) => {
    return c.json(await completeAccountDeletion(
      c.env, c.get('user')!, id(c.req.param('id'), 'request id'),
      body<DeletionProcessInput>(c).note,
    ))
  })

export default admin
