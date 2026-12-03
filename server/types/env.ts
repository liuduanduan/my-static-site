/**
 * Cloudflare Workers 绑定与环境类型
 */

import type { Session, User } from '../db/schema'

export interface Env {
  // D1 数据库
  DB: D1Database

  // R2 对象存储（可选）。当前生产未启用 R2：绑定不存在时上传接口返回 503 UPLOADS_DISABLED。
  STORAGE?: R2Bucket

  // 静态资源绑定（由 @cloudflare/vite-plugin 自动提供）
  ASSETS: Fetcher

  // 环境变量
  APP_NAME: string
  APP_ENV: 'development' | 'production'
  APP_ORIGIN: string

  // 密钥（通过 .dev.vars 或 wrangler secret put 注入，绝不放入代码）
  SESSION_SECRET?: string
  PASSWORD_PEPPER?: string
  TURNSTILE_SECRET_KEY?: string
  TURNSTILE_SITE_KEY?: string
  RESEND_API_KEY?: string
  RESEND_FROM_EMAIL?: string

  // AI Provider（OpenAI 兼容接口）；未配置时相关接口返回 503 AI_NOT_CONFIGURED
  AI_API_KEY?: string
  AI_BASE_URL?: string
  AI_MODEL?: string
  AI_MAX_OUTPUT_TOKENS?: string

  // 贡献积分策略开关；默认关闭，仅在产品规则确认后显式开启
  CONTRIBUTION_POINTS_ENABLED?: string

  // 仅本地显式开启；生产环境即使误开也不会返回测试令牌
  AUTH_TEST_MODE?: string
  TURNSTILE_BYPASS_TOKEN?: string

  // Worker Cron Secret；wrangler secret put CRON_SECRET xxx
  CRON_SECRET?: string
}

/**
 * 请求上下文（Hono c.var）
 */
export interface ContextVariables {
  requestId: string
  detectedLocale: string
  country?: string
  user?: User
  session?: Session
  requestBody?: unknown
}
