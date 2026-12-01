/**
 * SOLVE ONE — 认证 API 本地集成测试
 * 真实访问 Vite + Cloudflare Workers + 本地 D1，不使用 mock。
 * 运行前：npm run db:migrate:local && npm run dev -- --host 127.0.0.1 --port 5173
 * 执行：node scripts/test-auth.mjs
 */
import { createHash, randomUUID } from 'node:crypto'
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
    console.log(`  ❌ ${name}${detail ? `\n     ${typeof detail === 'string' ? detail : JSON.stringify(detail)}` : ''}`)
  }
}

function sql(query) {
  const output = execFileSync(process.execPath, [
    WRANGLER, 'd1', 'execute', 'solve-one-db', '--local', '--json', '--command', query,
  ], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  const parsed = JSON.parse(output)
  return (Array.isArray(parsed) ? parsed[0] : parsed)?.results ?? []
}

class Client {
  constructor(_ip) {
    // 每个测试客户端使用独立来源键，避免多次测试共享 15 分钟限流窗口。
    this.ip = `10.${Math.floor(Math.random() * 200) + 1}.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`
    this.cookies = new Map()
    this.lastSetCookies = []
  }

  cookie(name) { return this.cookies.get(name) }

  async request(pathname, options = {}) {
    let lastError
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.requestOnce(pathname, options)
      } catch (error) {
        lastError = error
        await new Promise((resolve) => setTimeout(resolve, 400))
      }
    }
    throw lastError
  }

  async requestOnce(pathname, { method = 'GET', body, csrf = false, headers = {} } = {}) {
    const requestHeaders = {
      'CF-Connecting-IP': this.ip,
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(this.cookies.size ? { Cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
      ...headers,
    }
    if (csrf) requestHeaders['X-CSRF-Token'] = this.cookie('solve_one_csrf') ?? ''
    const response = await fetch(`${BASE}${pathname}`, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    this.lastSetCookies = response.headers.getSetCookie()
    for (const item of this.lastSetCookies) {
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
    return { status: response.status, data, headers: response.headers, setCookies: this.lastSetCookies }
  }

  authBody(extra = {}) { return { turnstileToken: TURNSTILE, ...extra } }
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const response = await fetch(`${BASE}/api/health`)
      if (response.ok) return
    } catch { /* startup */ }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`Server did not become ready at ${BASE}`)
}

async function main() {
  await waitForServer()
  console.log(`\n[1] 注册、输入校验与 Cookie（run=${run}）`)
  const a = new Client('10.42.0.1')
  let response = await a.request('/api/auth/me')
  check('guest 访问 /me 返回 401', response.status === 401, response.data)

  response = await a.request('/api/auth/register', {
    method: 'POST', body: { username: `u${run}`, email: `u${run}@example.com`, password: 'Short1', turnstileToken: TURNSTILE },
  })
  check('短密码注册返回 400', response.status === 400, response.data)

  response = await a.request('/api/auth/register', {
    method: 'POST', body: { username: `u${run}`, email: `u${run}@example.com`, password: 'Initial-Password-123', role: 'admin', reputation: 999, turnstileToken: TURNSTILE },
  })
  check('客户端注入 role/reputation 被严格校验拒绝', response.status === 400, response.data)

  response = await a.request('/api/auth/register', {
    method: 'POST', body: { username: `u${run}`, email: `u${run}@example.com`, password: 'Initial-Password-123', turnstileToken: 'bad-token' },
  })
  check('错误 Turnstile 测试令牌被拒绝', response.status === 403, response.data)

  response = await a.request('/api/auth/register', {
    method: 'POST',
    body: a.authBody({ username: `u${run}`, email: ` U${run}@Example.COM `, password: 'Initial-Password-123', displayName: 'Integration User' }),
  })
  check('有效注册返回 201', response.status === 201, response.data)
  if (response.status !== 201) throw new Error('Cannot continue without registered user')
  const user = response.data.user
  const verificationToken = response.data.devTokens?.emailVerification
  check('服务端生成 UUID 用户 ID', /^[0-9a-f-]{36}$/.test(user.id))
  check('注册默认普通用户且积分为 0', user.role === 'user' && user.reputation === 0, user)
  check('注册邮箱已规范化', user.email === `u${run}@example.com`, user.email)
  check('注册响应不泄露密码哈希或 Session 数据', !JSON.stringify(response.data).match(/passwordHash|tokenHash|csrfToken/))
  check('本地测试模式提供邮箱验证令牌', /^[a-f0-9]{64}$/.test(verificationToken ?? ''))
  const sessionSet = response.setCookies.find((v) => v.startsWith('solve_one_session='))
  const csrfSet = response.setCookies.find((v) => v.startsWith('solve_one_csrf='))
  check('Session Cookie 为 HttpOnly + SameSite=Lax', /HttpOnly/i.test(sessionSet) && /SameSite=Lax/i.test(sessionSet), sessionSet)
  check('本地非生产 Cookie 不带 Secure', !/;\s*Secure/i.test(sessionSet), sessionSet)
  check('CSRF Cookie 可被前端读取且不含 HttpOnly', csrfSet && !/HttpOnly/i.test(csrfSet), csrfSet)
  const firstSessionToken = a.cookie('solve_one_session')
  check('原始 Session Token 为 256 位随机值', /^[a-f0-9]{64}$/.test(firstSessionToken ?? ''))

  response = await a.request('/api/auth/me')
  check('Session Cookie 可读取当前用户', response.status === 200 && response.data.user.id === user.id, response.data)

  const duplicate = new Client('10.42.0.2')
  response = await duplicate.request('/api/auth/register', {
    method: 'POST', body: duplicate.authBody({ username: `other${run}`, email: `u${run}@example.com`, password: 'Another-Password-123' }),
  })
  check('重复邮箱注册返回 409', response.status === 409, response.data)

  const duplicateName = new Client('10.42.0.4')
  response = await duplicateName.request('/api/auth/register', {
    method: 'POST', body: duplicateName.authBody({ username: `u${run}`, email: `name${run}@example.com`, password: 'Another-Password-123' }),
  })
  check('重复用户名注册返回 409', response.status === 409, response.data)

  console.log('\n[2] 登录防枚举与 Session 轮换')
  const b = new Client('10.42.0.3')
  response = await b.request('/api/auth/login', {
    method: 'POST', body: b.authBody({ identifier: `u${run}@example.com`, password: 'Wrong-Password-123' }),
  })
  const wrongExisting = response.data
  check('错误密码返回统一 401', response.status === 401 && wrongExisting.error.code === 'INVALID_CREDENTIALS', response.data)
  response = await b.request('/api/auth/login', {
    method: 'POST', body: b.authBody({ identifier: `missing${run}@example.com`, password: 'Wrong-Password-123' }),
  })
  check('不存在账号返回相同错误结构', response.status === 401 && JSON.stringify(response.data) === JSON.stringify(wrongExisting), response.data)

  response = await b.request('/api/auth/login', {
    method: 'POST', body: b.authBody({ identifier: `u${run}`, password: 'Initial-Password-123' }),
  })
  check('用户名登录成功', response.status === 200, response.data)
  check('每次登录生成新的 Session Token', b.cookie('solve_one_session') !== firstSessionToken)
  response = await b.request('/api/auth/login', {
    method: 'POST', body: b.authBody({ identifier: `u${run}@example.com`, password: 'Initial-Password-123' }),
  })
  check('邮箱登录成功', response.status === 200, response.data)

  console.log('\n[3] 邮箱验证与令牌一次性')
  response = await a.request('/api/auth/verify-email', { method: 'POST', body: { token: verificationToken } })
  check('有效邮箱验证令牌成功', response.status === 200, response.data)
  response = await a.request('/api/auth/verify-email', { method: 'POST', body: { token: verificationToken } })
  check('邮箱验证令牌不可重放', response.status === 400, response.data)
  response = await a.request('/api/auth/me')
  check('邮箱验证状态写入用户', Boolean(response.data.user?.emailVerifiedAt), response.data)
  response = await a.request('/api/auth/resend-verification', {
    method: 'POST', body: a.authBody({ email: `u${run}@example.com` }),
  })
  check('已验证账号重发仍返回通用响应', response.status === 200 && !response.data.devTokens, response.data)

  console.log('\n[4] 密码重置、令牌哈希和会话撤销')
  response = await a.request('/api/auth/forgot-password', {
    method: 'POST', body: a.authBody({ email: `u${run}@example.com` }),
  })
  const resetToken = response.data.devTokens?.passwordReset
  check('忘记密码返回本地测试重置令牌', response.status === 200 && /^[a-f0-9]{64}$/.test(resetToken ?? ''), response.data)
  const forgotExistingMessage = response.data.message
  response = await a.request('/api/auth/forgot-password', {
    method: 'POST', body: a.authBody({ email: `nobody${run}@example.com` }),
  })
  check('不存在账号的忘记密码响应不泄露账号状态', response.status === 200 && response.data.message === forgotExistingMessage && !response.data.devTokens, response.data)
  response = await a.request('/api/auth/reset-password', {
    method: 'POST', body: { token: 'a'.repeat(64), password: 'New-Password-456' },
  })
  check('无效重置令牌被拒绝', response.status === 400, response.data)
  response = await a.request('/api/auth/reset-password', {
    method: 'POST', body: { token: resetToken, password: 'New-Password-456' },
  })
  check('有效重置令牌修改密码', response.status === 200, response.data)
  response = await a.request('/api/auth/me')
  check('密码重置撤销该用户全部已有 Session', response.status === 401, response.data)
  response = await a.request('/api/auth/reset-password', {
    method: 'POST', body: { token: resetToken, password: 'New-Password-456' },
  })
  check('密码重置令牌不可重放', response.status === 400, response.data)
  response = await b.request('/api/auth/login', {
    method: 'POST', body: b.authBody({ identifier: `u${run}`, password: 'Initial-Password-123' }),
  })
  check('旧密码无法登录', response.status === 401, response.data)
  response = await a.request('/api/auth/login', {
    method: 'POST', body: a.authBody({ identifier: `u${run}`, password: 'New-Password-456' }),
  })
  check('新密码登录成功', response.status === 200, response.data)
  response = await b.request('/api/auth/login', {
    method: 'POST', body: b.authBody({ identifier: `u${run}`, password: 'New-Password-456' }),
  })
  check('第二个客户端建立独立 Session', response.status === 200 && b.cookie('solve_one_session') !== a.cookie('solve_one_session'), response.data)

  const storedUser = sql(`SELECT password_hash FROM users WHERE id='${user.id}'`)[0]
  check('数据库密码为 PBKDF2-SHA256 哈希', storedUser?.password_hash?.startsWith('$pbkdf2-sha256-v2$'), storedUser)
  check('数据库密码哈希不含明文', !storedUser.password_hash.includes('New-Password-456'))
  const storedSessions = sql(`SELECT token_hash FROM sessions WHERE user_id='${user.id}' AND revoked_at IS NULL`)
  const rawATokenHash = createHash('sha256').update(a.cookie('solve_one_session')).digest('hex')
  check('数据库只保存 Session Token 的 SHA-256 哈希', storedSessions.some((s) => s.token_hash === rawATokenHash) && !storedSessions.some((s) => s.token_hash === a.cookie('solve_one_session')), storedSessions)

  console.log('\n[5] 活跃会话、所有权与 CSRF')
  response = await a.request('/api/auth/sessions')
  const aSessions = response.data.sessions ?? []
  const aCurrent = aSessions.find((s) => s.current)
  check('可查看当前账号活跃 Session', response.status === 200 && aSessions.length === 2, response.data)
  check('Session 列表不泄露 tokenHash/csrfToken', !JSON.stringify(response.data).match(/tokenHash|csrfToken/))
  response = await b.request('/api/auth/sessions')
  const bCurrent = response.data.sessions?.find((s) => s.current)
  const outsider = new Client('10.42.0.8')
  response = await outsider.request('/api/auth/register', {
    method: 'POST', body: outsider.authBody({ username: `out${run}`, email: `out${run}@example.com`, password: 'Outsider-Password-123' }),
  })
  check('独立攻击者账号注册成功', response.status === 201, response.data)
  response = await outsider.request(`/api/auth/sessions/${aCurrent.id}`, { method: 'DELETE', csrf: true })
  check('普通用户不能撤销其他账号的 Session（404）', response.status === 404, response.data)
  response = await a.request('/api/auth/me')
  check('跨账号越权撤销失败后原 Session 仍有效', response.status === 200)
  response = await a.request(`/api/auth/sessions/${bCurrent.id}`, { method: 'DELETE', csrf: true })
  check('本人可撤销同一账号的另一 Session', response.status === 200, response.data)
  response = await b.request('/api/auth/me')
  check('被撤销 Session 立即失效', response.status === 401)
  response = await a.request('/api/auth/logout', { method: 'POST' })
  check('缺少 CSRF Header 的退出被拒绝', response.status === 403 && response.data.error.code === 'CSRF_INVALID', response.data)
  response = await a.request('/api/auth/logout', { method: 'POST', headers: { 'X-CSRF-Token': 'wrong' } })
  check('错误 CSRF Token 被拒绝', response.status === 403, response.data)
  response = await a.request('/api/auth/logout', { method: 'POST', csrf: true })
  check('正确 CSRF Token 可退出', response.status === 200, response.data)
  response = await a.request('/api/auth/me')
  check('退出后 Session Cookie 已失效', response.status === 401)

  console.log('\n[6] RBAC 与管理员角色审计')
  const adminClient = new Client('10.42.0.4')
  response = await adminClient.request('/api/auth/register', {
    method: 'POST', body: adminClient.authBody({ username: `adm${run}`, email: `adm${run}@example.com`, password: 'Admin-Password-123' }),
  })
  const adminUser = response.data.user
  sql(`UPDATE users SET role='admin' WHERE id='${adminUser.id}'`)
  response = await adminClient.request('/api/auth/login', {
    method: 'POST', body: adminClient.authBody({ identifier: `adm${run}`, password: 'Admin-Password-123' }),
  })
  check('服务端数据库角色在登录后生效', response.status === 200 && response.data.user.role === 'admin', response.data)

  const targetClient = new Client('10.42.0.5')
  response = await targetClient.request('/api/auth/register', {
    method: 'POST', body: targetClient.authBody({ username: `tgt${run}`, email: `tgt${run}@example.com`, password: 'Target-Password-123' }),
  })
  const target = response.data.user
  response = await targetClient.request(`/api/admin/users/${adminUser.id}/role`, {
    method: 'PATCH', csrf: true, body: { role: 'user' },
  })
  check('普通用户调用角色管理接口返回 403', response.status === 403, response.data)
  response = await adminClient.request(`/api/admin/users/${target.id}/role`, {
    method: 'PATCH', csrf: true, body: { role: 'moderator' },
  })
  check('管理员可修改其他用户角色', response.status === 200 && response.data.user.role === 'moderator', response.data)
  response = await adminClient.request(`/api/admin/users/${adminUser.id}/role`, {
    method: 'PATCH', csrf: true, body: { role: 'user' },
  })
  check('管理员不能通过该接口修改自己的角色', response.status === 400, response.data)
  const audits = sql(`SELECT actor_id, action FROM audit_logs WHERE target_id='${target.id}' AND action='admin.user_role_changed'`)
  check('管理员角色变更写入带操作者的审计日志', audits.length === 1 && audits[0].actor_id === adminUser.id, audits)

  console.log('\n[7] 登录固定窗口限流')
  const limitedClient = new Client('10.42.9.9')
  // 固定窗口限流按 15 分钟边界重置；避免测试恰好跨边界导致计数被清零。
  const windowSeconds = 900
  const secondsToBoundary = windowSeconds - (Math.floor(Date.now() / 1000) % windowSeconds)
  if (secondsToBoundary < 60) {
    console.log(`  等待 ${secondsToBoundary + 2}s 以避开限流窗口边界…`)
    await new Promise((resolve) => setTimeout(resolve, (secondsToBoundary + 2) * 1000))
  }
  let lastStatus = 0
  for (let i = 0; i < 10; i++) {
    const attempt = await limitedClient.request('/api/auth/login', {
      method: 'POST', body: limitedClient.authBody({ identifier: `rate${run}@example.com`, password: 'Wrong-Password-123' }),
    })
    lastStatus = attempt.status
  }
  check('限流阈值内请求返回认证错误', lastStatus === 401, lastStatus)
  response = await limitedClient.request('/api/auth/login', {
    method: 'POST', body: limitedClient.authBody({ identifier: `rate${run}@example.com`, password: 'Wrong-Password-123' }),
  })
  check('第 11 次登录触发 429 限流', response.status === 429 && response.data.error.code === 'RATE_LIMITED', response.data)
  check('限流响应包含 Retry-After', Boolean(response.headers.get('retry-after')))
}

try {
  await main()
} catch (error) {
  failed++
  console.error(`\n❌ 测试执行中断：${error?.stack ?? error}`)
}
console.log('\n========================================')
console.log(`认证集成测试结果：${passed} 通过，${failed} 失败`)
console.log('========================================')
process.exit(failed ? 1 : 0)
