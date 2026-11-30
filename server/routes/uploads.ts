import { Hono } from 'hono'
import { z } from 'zod'
import { csrfProtect, requireAuth } from '../middleware/auth'
import {
  deleteUpload, getUploadObject, uploadImage, uploadKinds,
  UploadServiceError, type UploadKind,
} from '../services/uploads'
import type { ContextVariables, Env } from '../types/env'
import { errorResponse } from '../utils/http'
import { enforceRateLimit } from '../services/security'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

route.post('/', requireAuth, csrfProtect, async (c) => {
  if (!c.env.STORAGE) {
    return errorResponse(c, 503, 'UPLOADS_DISABLED', 'File uploads are disabled on this deployment')
  }
  const limited = await enforceRateLimit(c, {
    action: 'upload',
    identifier: c.get('user')!.id,
    limit: 20,
    windowSeconds: 3600,
  })
  if (limited) return limited
  let form: FormData
  try {
    form = await c.req.formData()
  } catch {
    return errorResponse(c, 400, 'INVALID_FORM', 'Request must be multipart/form-data')
  }
  const kind = String(form.get('kind') ?? '')
  if (!uploadKinds.includes(kind as UploadKind)) {
    return errorResponse(c, 400, 'INVALID_KIND', 'Unsupported upload kind')
  }
  const file = form.get('file')
  if (!file || typeof file === 'string') {
    return errorResponse(c, 400, 'FILE_REQUIRED', 'An image file is required')
  }
  return c.json(await uploadImage(c.env, c.get('user')!, {
    kind: kind as UploadKind,
    file: {
      type: file.type,
      size: file.size,
      name: file.name,
      arrayBuffer: () => file.arrayBuffer(),
    },
  }), 201)
})

route.get('/:id/file', async (c) => {
  if (!c.env.STORAGE) {
    return errorResponse(c, 503, 'UPLOADS_DISABLED', 'File uploads are disabled on this deployment')
  }
  const parsed = z.string().uuid().safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid upload id')
  const file = await getUploadObject(c.env, parsed.data)
  return new Response(file.body, { headers: file.headers })
})

route.delete('/:id', requireAuth, csrfProtect, async (c) => {
  if (!c.env.STORAGE) {
    return errorResponse(c, 503, 'UPLOADS_DISABLED', 'File uploads are disabled on this deployment')
  }
  const parsed = z.string().uuid().safeParse(c.req.param('id'))
  if (!parsed.success) return errorResponse(c, 400, 'VALIDATION_ERROR', 'Invalid upload id')
  return c.json(await deleteUpload(c.env, c.get('user')!, parsed.data))
})

route.onError((error, c) => {
  if (error instanceof UploadServiceError) {
    return errorResponse(c, error.status, error.code, error.message)
  }
  console.error('[uploads] Unhandled error:', error)
  return errorResponse(c, 500, 'INTERNAL_ERROR', 'Internal Server Error')
})

export default route
