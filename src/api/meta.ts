import { request } from './client'

export interface RuntimeConfig {
  appName: string
  environment: 'development' | 'production'
  origin: string
  features: {
    email: boolean
    turnstile: boolean
    turnstileTestMode: boolean
    ai: boolean
    uploads: boolean
    contributionPoints: boolean
  }
  turnstileSiteKey: string | null
  /** 仅本地测试模式返回；生产环境不会出现该字段。 */
  turnstileTestToken?: string | null
}

let cached: Promise<RuntimeConfig> | null = null

export function fetchRuntimeConfig(): Promise<RuntimeConfig> {
  if (!cached) {
    cached = request<RuntimeConfig>('/api/config').catch((error) => {
      cached = null
      throw error
    })
  }
  return cached
}
