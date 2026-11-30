/**
 * SOLVE ONE — 阶段八：AI 未配置降级、限流与审计测试
 * 未配置真实 AI Provider 时，绝不伪造成功结果。
 */
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173'
const TURNSTILE = 'local-turnstile-pass'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WRANGLER = path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
const run = `${Date.now().toString(36)}${Math.floor(Math.random() * 90 + 10)}`
let passed = 0
let failed = 0

function check(name, condition, detail = '') {
  if (condition) {
    passed++
    console.log(`  ✅ ${name}`)
  } else {
    failed++
    console.log(`  ❌ ${name}${detail ? `\n     ${JSON.stringify(detail).slice(0, 500)}` : ''}`)
  }
}

function sql(query) {
  const output = execFileSync(process.execPath, [
    WRANGLER, 'd1', 'execute', 'solve-one-db', '--local', '--json', '--command', query,
  ], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] })
  const parsed = JSON.parse(output)
  return (Array.isArray(parsed) ? parsed[0] : parsed)?.results ?? []
}

class Client {
  constructor() {
    this.ip = `10.${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`
    this.cookies = new Map()
  }

  async request(pathname, { method = 'GET', body, csrf = false } = {}) {
    const headers = {
      'CF-Connecting-IP': this.ip,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(this.cookies.size ? { Cookie: [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; ') } : {}),
    }
    if (csrf) headers['X-CSRF-Token'] = this.cookies.get('solve_one_csrf') ?? ''
    let response
    for (let attempt = 0; ; attempt++) {
      try {
        response = await fetch(`${BASE}${pathname}`, {
          method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        })
        break
      } catch (error) {
        if (attempt >= 4) throw error
        await new Promise((resolve) => setTimeout(resolve, 400))
      }
    }
    for (const item of response.headers.getSetCookie()) {
      const [pair] = item.split(';')
      const index = pair.indexOf('=')
      const name = pair.slice(0, index)
      const value = pair.slice(index + 1)
      if (!value || /Max-Age=0/i.test(item)) this.cookies.delete(name)
      else this.cookies.set(name, value)
    }
    const text = await response.text()
    let data
    try { data = JSON.parse(text) } catch { data = text }
    return { status: response.status, data }
  }
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      if ((await fetch(`${BASE}/api/health`)).ok) return
    } catch { /* starting */ }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error('server not ready')
}

async function main() {
  await waitForServer()
  const client = new Client()
  const guest = new Client()

  const register = await client.request('/api/auth/register', {
    method: 'POST',
    body: {
      username: `ai${run}`,
      email: `ai${run}@example.com`,
      password: 'AI-Password-123',
      displayName: 'AI Tester',
      turnstileToken: TURNSTILE,
    },
  })
  check('准备测试账户', register.status === 201, register.data)

  const problemResponse = await client.request('/api/problems', {
    method: 'POST', csrf: true,
    body: {
      title: `[${run}] Solar panel output drops after cleaning`,
      content: 'After cleaning the solar panels, output dropped by twenty percent. Need a checklist to diagnose wiring, inverter and shading issues.',
      category_id: 'cat-technology',
      tags: ['tag-cloudflare'],
      language: 'en',
    },
  })
  check('准备真实问题', problemResponse.status === 201, problemResponse.data)
  const problemId = problemResponse.data.problem.id

  const solutionResponse = await client.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true,
    body: {
      title: 'Inspect connectors before replacing hardware',
      content: 'Check MC4 connectors, inverter error codes and string voltage before assuming panel failure.',
      steps: ['Check connectors', 'Read inverter codes', 'Measure string voltage'],
      language: 'en',
    },
  })
  check('准备真实方案', solutionResponse.status === 201, solutionResponse.data)
  const solutionId = solutionResponse.data.solution.id

  console.log('\n[1] 未配置 AI 时的诚实降级')
  let response = await guest.request('/api/ai/status')
  check('AI 状态可公开访问', response.status === 200, response.data)
  const configured = response.data.configured
  check('当前环境 AI 未配置（测试前提）', configured === false, response.data)
  check('未配置状态包含说明', typeof response.data.message === 'string' && response.data.message.length > 0, response.data)

  response = await client.request('/api/ai/analyze', {
    method: 'POST', csrf: true,
    body: { title: 'Solar issue', content: 'My solar output dropped after cleaning the panels.', language: 'en', mode: 'improve' },
  })
  check('未配置时分析返回 503', response.status === 503, response.data)
  check('错误码明确为 AI_NOT_CONFIGURED', response.data?.error?.code === 'AI_NOT_CONFIGURED', response.data)

  response = await client.request('/api/ai/summarize-solutions', {
    method: 'POST', csrf: true, body: { problem_id: problemId },
  })
  check('未配置时方案总结返回 503', response.status === 503 && response.data?.error?.code === 'AI_NOT_CONFIGURED', response.data)

  response = await client.request('/api/ai/assist-solution', {
    method: 'POST', csrf: true, body: { solution_id: solutionId, action: 'risks' },
  })
  check('未配置时方案辅助返回 503', response.status === 503, response.data)

  response = await client.request('/api/ai/translate', {
    method: 'POST', csrf: true,
    body: { target_type: 'problem', target_id: problemId, field: 'body', target_locale: 'ja' },
  })
  check('未配置时翻译返回 503', response.status === 503, response.data)

  console.log('\n[2] 未配置 AI 也不影响核心功能与数据库检索')
  response = await guest.request(`/api/problems/${problemId}`)
  check('问题详情仍正常', response.status === 200 && response.data.problem.id === problemId, response.data)
  response = await client.request(`/api/ai/similar?q=${encodeURIComponent('solar output cleaning')}`)
  check('相似问题检索不依赖 AI', response.status === 200 && response.data.source === 'database', response.data)
  check('相似问题返回真实数据库记录', response.data.items.some((item) => item.id === problemId), response.data.items)
  check('相似问题标记为非 AI 生成', response.data.aiGenerated === false, response.data)

  console.log('\n[3] 权限与输入限制')
  response = await guest.request('/api/ai/analyze', {
    method: 'POST', csrf: true,
    body: { content: 'This request has no session and must be rejected.', language: 'en' },
  })
  check('未登录调用 AI 被拒绝（401）', response.status === 401, response.data)

  response = await client.request('/api/ai/analyze', {
    method: 'POST', csrf: true,
    body: { content: 'short', language: 'en', mode: 'improve' },
  })
  check('过短输入被校验拒绝（400）', response.status === 400, response.data)

  response = await client.request('/api/ai/analyze', {
    method: 'POST', csrf: true,
    body: { content: 'A valid enough problem description for validation.', language: 'not-a-locale', mode: 'improve' },
  })
  check('非法语言被校验拒绝（400）', response.status === 400, response.data)

  console.log('\n[4] 频率限制')
  let limited = false
  for (let i = 0; i < 14; i++) {
    response = await client.request('/api/ai/analyze', {
      method: 'POST', csrf: true,
      body: { content: 'Repeated AI requests should hit the per-user rate limit quickly.', language: 'en', mode: 'analyze' },
    })
    if (response.status === 429) {
      limited = true
      check('触发限流返回 429', response.data?.error?.code === 'RATE_LIMITED', response.data)
      break
    }
  }
  check('AI 调用存在每用户频率限制', limited, 'no 429 within 14 attempts')

  console.log('\n[5] 调用审计且不记录用户正文')
  const logs = sql(`SELECT feature, status, error_code FROM ai_usage_logs WHERE user_id='${register.data.user.id}'`)
  check('AI 调用写入审计', logs.length >= 5, logs.length)
  check('未配置调用标记为 blocked', logs.some((row) => row.status === 'blocked' && row.error_code === 'AI_NOT_CONFIGURED'), logs)
  const columns = sql(`PRAGMA table_info(ai_usage_logs)`).map((row) => row.name)
  check('审计表不包含提示词正文列', !columns.some((name) => /prompt|content|message/i.test(name)), columns)

  const config = await guest.request('/api/config')
  check('运行配置声明 AI 未启用', config.data.features.ai === false, config.data.features)
  check('运行配置不包含 AI 密钥字段', !JSON.stringify(config.data).toLowerCase().includes('api_key'), config.data)
}

try {
  await main()
} catch (error) {
  failed++
  console.error(`\n❌ 测试执行中断：${error?.stack ?? error}`)
}
console.log('\n========================================')
console.log(`AI 辅助集成测试结果：${passed} 通过，${failed} 失败`)
console.log('========================================')
process.exit(failed ? 1 : 0)
