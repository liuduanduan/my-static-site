import { Hono } from 'hono'
import { aiConfigured } from '../services/ai'
import type { ContextVariables, Env } from '../types/env'

const route = new Hono<{ Bindings: Env; Variables: ContextVariables }>()

/** 公开运行配置：只暴露安全可公开的能力开关，绝不返回任何密钥。 */
route.get('/', (c) => {
  const turnstileTestMode = c.env.APP_ENV !== 'production' && c.env.AUTH_TEST_MODE === 'true'
  return c.json({
    appName: c.env.APP_NAME,
    environment: c.env.APP_ENV,
    origin: c.env.APP_ORIGIN,
    features: {
      email: Boolean(c.env.RESEND_API_KEY && c.env.RESEND_FROM_EMAIL),
      turnstile: Boolean(c.env.TURNSTILE_SECRET_KEY),
      turnstileTestMode,
      ai: aiConfigured(c.env),
      uploads: Boolean(c.env.STORAGE),
      contributionPoints: c.env.CONTRIBUTION_POINTS_ENABLED === 'true',
    },
    turnstileSiteKey: c.env.TURNSTILE_SITE_KEY ?? null,
    // 仅本地测试模式返回，用于让浏览器端测试组件自动通过服务端测试校验。
    ...(turnstileTestMode ? { turnstileTestToken: c.env.TURNSTILE_BYPASS_TOKEN ?? null } : {}),
  })
})

export default route
