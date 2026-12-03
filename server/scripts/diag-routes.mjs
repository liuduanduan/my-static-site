/**
 * 本地路由注册诊断脚本
 * 直接 import server/index.ts 的 app，用 app.request() 测试路由注册
 * 区分：路由不存在 404 vs 方法错误 405 vs 业务错误
 */
import 'dotenv/config'
import fs from 'node:fs'
import path from 'node:path'

// 先看 app 的路由注册表（Hono 4.x 有 app.routes 吗？试一下）
// 直接用 Hono 的内部 _router 拿注册信息
import { app } from '../index.js'

function makeEnv() {
  return {
    DB: {
      prepare: () => ({
        all: async () => ({ results: [] }),
        run: async () => ({}),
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
    APP_ENV: 'local-test',
    APP_ORIGIN: 'https://no996noicu.com',
    CRON_SECRET: 'test-secret',
    SECRET_KEY: 'test-secret-key-for-unit-testing-not-for-production',
    TURNSTILE_SITE_KEY: 'test',
    TURNSTILE_SECRET_KEY: 'test',
    AUTH_TEST_MODE: '1',
  }
}

function makeCtx() {
  return {
    waitUntil: () => {},
    passThroughOnException: () => {},
    addEventListener: () => {},
    plan: undefined,
    scheduledTime: undefined,
    noRetry: () => {},
  }
}

async function test(method, path, body) {
  const url = `https://test.invalid${path}`
  const init = {
    method,
    headers: {
      'host': 'test.invalid',
      'content-type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  }
  try {
    const res = await app.fetch(new Request(url, init), makeEnv(), makeCtx())
    const text = await res.text()
    return { status: res.status, text: text.slice(0, 300) }
  } catch (e) {
    return { status: 0, text: e instanceof Error ? e.message : String(e) }
  }
}

const TESTS = [
  // SEO — 应该 200
  ['GET', '/robots.txt', null, 'SEO'],
  ['GET', '/sitemap.xml', null, 'SEO'],
  
  // 公开 API — 应该 200
  ['GET', '/api', null, 'API Root'],
  ['GET', '/api/health', null, 'Health'],
  ['GET', '/api/insight/home?lang=zh-CN', null, 'Insight Home'],
  ['GET', '/api/insight/articles?limit=5', null, 'Insight Articles'],
  ['GET', '/api/insight/categories', null, 'Insight Categories'],
  ['GET', '/api/insight/sources', null, 'Insight Sources'],
  
  // Cron — 应该 200/401
  ['GET', '/api/cron', null, 'Cron GET (未知)'],
  ['POST', '/api/cron', {}, 'Cron POST (可能 404)'],
  ['GET', '/api/cron/discovery', null, 'Cron Discovery GET (未知)'],
  ['POST', '/api/cron/discovery', {}, 'Cron Discovery POST'],
  ['POST', '/api/cron/discovery/src-nvidia', {}, 'Cron Discovery src-nvidia'],
  
  // Discovery 1.0 — 应该 200
  ['GET', '/api/discovery/problems', null, 'Discovery Problems'],
  ['GET', '/api/discovery/sources', null, 'Discovery Sources'],
  
  // Auth
  ['GET', '/api/auth/me', null, 'Auth Me (应该 401)'],
  
  // 不存在的路径 — 应该 404
  ['GET', '/api/does-not-exist', null, '不存在 → 404'],
]

console.log('\n🔍 本地路由注册诊断\n')
console.log('='.repeat(80))

let pass = 0, fail = 0, unknown = 0

for (const [method, path, body, label] of TESTS) {
  const r = await test(method, path, body)
  const icon = r.status === 0 ? '⚠️' : r.status < 400 ? '✅' : r.status < 500 ? '🟡' : '🔴'
  console.log(`${icon} ${method.padEnd(5)} ${path.padEnd(40)} → HTTP ${r.status}  [${label}]`)
  if (r.status === 0) { console.log(`    ↳ ${r.text}`); unknown++ }
  else if (r.status >= 400) { console.log(`    ↳ ${r.text}`); fail++ }
  else pass++
}

console.log('\n' + '='.repeat(80))
console.log(`📊 诊断汇总: ✅ ${pass} OK  🟡 ${unknown} 异常  🔴 ${fail} 错误`)

// 额外：直接扫描 app 的路由表
console.log('\n📋 app 内部注册路由扫描:')
try {
  // Hono 4.x 内部结构
  const routeMap = app['_router']?.['routes'] || app['router']?.['routes']
  if (routeMap) {
    for (const [method, routes] of Object.entries(routeMap)) {
      console.log(`  ${method}: ${routes.length} routes`)
      for (const r of routes.slice(0, 10)) {
        console.log(`    ${r[0] || r.pathPattern || r.pattern || JSON.stringify(r).slice(0, 80)}`)
      }
      if (routes.length > 10) console.log(`    ... 还有 ${routes.length - 10} 个`)
    }
  } else {
    console.log('  (无法直接扫描内部路由表)')
    // 用 app.routes() 方法（如果存在）
    if (typeof app.routes === 'function') {
      const routes = app.routes()
      console.log(`  app.routes() 返回 ${routes.length} 条:`)
      routes.slice(0, 20).forEach(r => console.log(`    ${r.method} ${r.path}`))
    }
  }
} catch (e) {
  console.log(`  扫描失败: ${e.message}`)
}
