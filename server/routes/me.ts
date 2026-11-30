import { Hono } from 'hono'
import { csrfProtect, requireAuth } from '../middleware/auth'
import {
  cancelAccountDeletion, changePassword, getAccountSecurity, getPublicProfile,
  ProfileServiceError, requestAccountDeletion, updateProfile,
} from '../services/profiles'
import {
  getContributionSummary, getContributionTrend, listContributionEvents,
} from '../services/contributions'
import type { ContextVariables, Env } from '../types/env'
import { body, errorResponse, validateJson } from '../utils/http'
import {
  accountDeletionSchema, passwordChangeSchema, profileListQuerySchema, profileUpdateSchema,
  type AccountDeletionInput, type PasswordChangeInput, type ProfileUpdateInput,
} from '../validators/profile'
import { checkTurnstile } from '../services/security'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

route.use('*', requireAuth)

route.get('/profile', async (c) => {
  const user = c.get('user')!
  return c.json(await getPublicProfile(c.env, user.username, user))
})

route.patch('/profile', csrfProtect, validateJson(profileUpdateSchema), async (c) => {
  return c.json(await updateProfile(c.env, c.get('user')!, body<ProfileUpdateInput>(c)))
})

route.post('/password', csrfProtect, validateJson(passwordChangeSchema), async (c) => {
  const session = c.get('session')!
  return c.json(await changePassword(
    c.env, c.get('user')!, body<PasswordChangeInput>(c), session.id,
  ))
})

route.get('/security', async (c) => {
  return c.json(await getAccountSecurity(c.env, c.get('user')!))
})

route.post('/deletion-request', csrfProtect, validateJson(accountDeletionSchema), async (c) => {
  const input = body<AccountDeletionInput>(c)
  const botError = await checkTurnstile(c, input.turnstileToken)
  if (botError) return botError
  return c.json(await requestAccountDeletion(c.env, c.get('user')!, input), 201)
})

route.delete('/deletion-request', csrfProtect, async (c) => {
  return c.json(await cancelAccountDeletion(c.env, c.get('user')!))
})

route.get('/contributions', async (c) => {
  const user = c.get('user')!
  const [summary, trend] = await Promise.all([
    getContributionSummary(c.env, user.id),
    getContributionTrend(c.env, user.id, 30),
  ])
  return c.json({ summary, trend })
})

route.get('/contributions/events', async (c) => {
  const parsed = profileListQuerySchema.safeParse(c.req.query())
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid query')
  return c.json(await listContributionEvents(c.env, c.get('user')!.id, parsed.data))
})

route.onError((error, c) => {
  if (error instanceof ProfileServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[me] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
