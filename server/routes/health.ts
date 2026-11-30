/**
 * 健康检查 + 系统信息 API
 * 阶段 1 验证 Workers 能跑通；后续阶段在此扩展。
 */

import { Hono } from 'hono'
import type { Env, ContextVariables } from '../types/env'

const health = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

health.get('/', async (c) => {
  const start = Date.now()
  return c.json({
    status: 'ok',
    service: 'solve-one-api',
    version: '0.1.0',
    stage: 10,
    timestamp: new Date().toISOString(),
    tookMs: Date.now() - start,
    env: c.env.APP_ENV ?? 'unknown',
    locale: c.get('detectedLocale'),
    country: c.get('country') ?? null,
  })
})

export default health
