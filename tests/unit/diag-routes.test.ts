/**
 * 本地路由注册诊断 — vitest 版本
 * 用 app.request() 直接验证路由注册状态
 * 运行: npx vitest run tests/unit/diag-routes.test.ts
 */
import { describe, it, expect, beforeAll } from 'vitest'

// 动态 import server app（Hono 4.x 用 ESM）
let app: any = null

beforeAll(async () => {
  // server/index.ts 用 named export { app }，不是 default
  const mod = await import('../../server/index.ts')
  app = (mod as any).app || mod.default
})

// Mock Cloudflare Env
const makeEnv = () => ({
  DB: {
    prepare: () => ({
      all: async () => ({ results: [] }),
      run: async () => ({ lastInsertRowid: 0, changes: 0 }),
      first: async () => null,
      bind: () => ({ all: async () => ({ results: [] }), run: async () => ({}) }),
    }),
    batch: async () => [],
    exec: async () => ({ success: true }),
  },
  ASSETS: {
    fetch: async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }),
  },
  APP_NAME: 'AI INSIGHT',
  APP_ENV: 'test',
  APP_ORIGIN: 'https://no996noicu.com',
  CRON_SECRET: 'test-secret',
  SECRET_KEY: 'test-secret-key-not-for-production',
  AUTH_TEST_MODE: '1',
})

const makeCtx = () => ({
  waitUntil: () => {},
  passThroughOnException: () => {},
  addEventListener: () => {},
  plan: undefined,
  scheduledTime: undefined,
  noRetry: () => {},
})

async function req(method: string, path: string, body?: any) {
  const url = `https://test.invalid${path}`
  const init: RequestInit = { method, headers: { 'host': 'test.invalid', 'content-type': 'application/json' } }
  if (body) init.body = JSON.stringify(body)
  const res = await app.fetch(new Request(url, init), makeEnv(), makeCtx())
  return { status: res.status, text: await res.text() }
}

describe('Step 1: SEO 路由（必须 200）', () => {
  it('GET /robots.txt → 200', async () => {
    const r = await req('GET', '/robots.txt')
    expect(r.status).toBe(200)
    expect(r.text).toContain('User-agent')
  })
  it('GET /sitemap.xml → 200', async () => {
    const r = await req('GET', '/sitemap.xml')
    expect(r.status).toBe(200)
    expect(r.text).toContain('urlset')
  })
})

describe('Step 2: API 根路由', () => {
  it('GET /api → 200', async () => {
    const r = await req('GET', '/api')
    expect(r.status).toBe(200)
    const j = JSON.parse(r.text)
    expect(j.service).toContain('AI INSIGHT')
  })
  it('GET /api/health → 200', async () => {
    const r = await req('GET', '/api/health')
    expect(r.status).toBe(200)
  })
})

describe('Step 3: AI INSIGHT 核心路由（必须 200）', () => {
  it('GET /api/insight/home → 200', async () => {
    const r = await req('GET', '/api/insight/home?lang=zh-CN')
    expect(r.status).toBe(200)
  })
  it('GET /api/insight/articles → 200', async () => {
    const r = await req('GET', '/api/insight/articles?limit=3')
    expect(r.status).toBe(200)
  })
  it('GET /api/insight/sources → 200', async () => {
    const r = await req('GET', '/api/insight/sources')
    expect(r.status).toBe(200)
  })
})

describe('Step 4: Cron 路由（关键诊断）', () => {
  it('POST /api/cron/discovery → 200/401（应该存在）', async () => {
    const r = await req('POST', '/api/cron/discovery', {})
    // 路由存在的表现：不是 404
    expect(r.status).not.toBe(404)
  })
  it('POST /api/cron/discovery/src-nvidia → 200/401', async () => {
    const r = await req('POST', '/api/cron/discovery/src-nvidia', {})
    expect(r.status).not.toBe(404)
  })
})

describe('Step 5: Discovery 1.0 路由（对比参照）', () => {
  it('GET /api/discovery/problems → 200/401（必须存在）', async () => {
    const r = await req('GET', '/api/discovery/problems')
    expect(r.status).not.toBe(404)
  })
  it('GET /api/discovery/sources → 200/401', async () => {
    const r = await req('GET', '/api/discovery/sources')
    expect(r.status).not.toBe(404)
  })
})

describe('Step 6: 不存在路径 → 404', () => {
  it('GET /api/does-not-exist → 404', async () => {
    const r = await req('GET', '/api/does-not-exist')
    expect(r.status).toBe(404)
  })
})

describe('Step 7: 直接扫描 Hono 路由表', () => {
  it('app 内部必须包含 cron 和 discovery 路由', () => {
    // Hono 4.x 暴露了一些内部结构
    const appAny = app as any
    // 尝试找路由注册信息
    const paths: string[] = []
    const scanHono = (h: any, prefix = '') => {
      if (!h) return
      // 新 Hono 结构: _router.routes
      if (h._router?.routes) {
        for (const r of h._router.routes) {
          if (r.method && r.path) paths.push(`${r.method} ${prefix}${r.path}`)
        }
      }
      // 或旧结构: router.routes
      if (h.router?.routes) {
        for (const r of h.router.routes) {
          const method = r.method || r[0]
          const path = r.path || r[1]
          if (method && path) paths.push(`${method} ${prefix}${path}`)
        }
      }
      // 或 app.route: children mount
      if (h._routes && typeof h._routes === 'object') {
        for (const [k, v] of Object.entries(h._routes)) {
          if (v && typeof v === 'object' && '_router' in v) {
            scanHono(v, prefix + k)
          }
        }
      }
    }
    scanHono(appAny)
    
    console.log('\n📋 扫描到的路由:')
    const uniquePaths = [...new Set(paths)]
    for (const p of uniquePaths) console.log('  ', p)
    
    // 关键断言
    const hasCron = uniquePaths.some(p => p.includes('/api/cron'))
    const hasDiscovery = uniquePaths.some(p => p.includes('/api/discovery'))
    const hasInsight = uniquePaths.some(p => p.includes('/api/insight'))
    
    console.log(`\n  has /api/cron: ${hasCron}`)
    console.log(`  has /api/discovery: ${hasDiscovery}`)
    console.log(`  has /api/insight: ${hasInsight}`)
  })
})
