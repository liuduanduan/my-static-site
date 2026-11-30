/**
 * SOLVE ONE — 问题系统本地集成测试
 *
 * 真实访问 Vite + Cloudflare Workers + 本地 D1，不使用 mock。
 * 运行前：npm run db:migrate:local && npm run dev -- --host 127.0.0.1 --port 5173
 * 执行：node scripts/test-problems.mjs
 */
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:5173'
const TURNSTILE = 'local-turnstile-pass'
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WRANGLER = path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
const run = `${Date.now().toString(36)}${Math.floor(Math.random() * 90 + 10)}`
const token = `pp${run}`
let passed = 0
let failed = 0

function check(name, condition, detail = '') {
  if (condition) {
    passed++
    console.log(`  ✅ ${name}`)
  } else {
    failed++
    console.log(`  ❌ ${name}${detail ? `\n     ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 500)}` : ''}`)
  }
}

function rawSql(query) {
  const output = execFileSync(process.execPath, [
    WRANGLER, 'd1', 'execute', 'solve-one-db', '--local', '--json', '--command', query,
  ], { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] })
  const parsed = JSON.parse(output)
  return (Array.isArray(parsed) ? parsed[0] : parsed)?.results ?? []
}

function sql(query) {
  return rawSql(query)
}

function sqlFails(name, query, includes) {
  try {
    rawSql(query)
    check(name, false, '预期被数据库拒绝但执行成功')
  } catch (error) {
    const message = `${error.stdout ?? ''}\n${error.stderr ?? ''}\n${error.message ?? ''}`.toLowerCase()
    check(name, !includes || message.includes(includes.toLowerCase()), message.split('\n').find((line) => line.trim()) ?? '')
  }
}

class Client {
  constructor() {
    this.ip = `10.${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`
    this.cookies = new Map()
    this.lastSetCookies = []
  }

  cookie(name) { return this.cookies.get(name) }

  authBody(extra = {}) { return { turnstileToken: TURNSTILE, ...extra } }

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
      ...(this.cookies.size ? { Cookie: [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; ') } : {}),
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
    return { status: response.status, data, headers: response.headers }
  }
}

async function waitForServer() {
  for (let i = 0; i < 40; i++) {
    try {
      const response = await fetch(`${BASE}/api/health`)
      if (response.ok) return
    } catch { /* starting */ }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`Server did not become ready at ${BASE}`)
}

async function register(client, prefix) {
  const username = `${prefix}${run}`
  const response = await client.request('/api/auth/register', {
    method: 'POST',
    body: client.authBody({
      username,
      email: `${username}@example.com`,
      password: 'Problem-Password-123',
      displayName: `${prefix} Tester`,
    }),
  })
  check(`${prefix} 注册成功`, response.status === 201, response.data)
  if (response.status !== 201) throw new Error(`registration failed for ${prefix}`)
  return response.data.user
}

function baseProblem(overrides = {}) {
  return {
    title: `[${token}] How to debug D1 pagination safely?`,
    content: 'I need a stable server-side paginated query with a deterministic tie-breaker.',
    category_id: 'cat-technology',
    tags: ['tag-cloudflare'],
    language: 'en',
    ...overrides,
  }
}

function errorCode(response) {
  return response.data?.error?.code
}

async function main() {
  await waitForServer()

  const a = new Client()
  const b = new Client()
  const admin = new Client()
  const guest = new Client()
  const userA = await register(a, 'pa')
  const userB = await register(b, 'pb')
  const adminUser = await register(admin, 'pad')
  sql(`UPDATE users SET role='admin' WHERE id='${adminUser.id}'`)

  console.log(`\n[0] 元数据（run=${run}）`)
  let response = await guest.request('/api/problems/meta')
  check('问题元数据公开可读', response.status === 200, response.data)
  check('元数据包含 4 个种子分类', (response.data.categories ?? []).length >= 4)
  check('元数据包含种子标签', (response.data.tags ?? []).length >= 5)

  for (const deepLink of ['/login', '/register', `/problems/${randomUUID()}`]) {
    const page = await fetch(`${BASE}${deepLink}`, { headers: { Accept: 'text/html' } })
    check(`SPA 深层链接可直接访问：${deepLink}`, page.status === 200, page.status)
    await page.body?.cancel()
  }

  console.log('\n[1] 发布问题：认证、CSRF、字段校验')
  response = await guest.request('/api/problems', { method: 'POST', body: baseProblem() })
  check('未登录发布问题被拒绝（401）', response.status === 401, response.data)

  response = await a.request('/api/problems', { method: 'POST', body: baseProblem() })
  check('缺少 CSRF Header 的发布被拒绝（403）', response.status === 403 && errorCode(response) === 'CSRF_INVALID', response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ author_id: userB.id }),
  })
  check('客户端伪造 author_id 被严格校验拒绝', response.status === 400 && errorCode(response) === 'VALIDATION_ERROR', response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ role: 'admin', reputation: 999 }),
  })
  check('客户端注入 role/reputation 被拒绝', response.status === 400, response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ title: 'D1?' }),
  })
  check('过短标题被拒绝', response.status === 400, response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ content: 'short' }),
  })
  check('过短正文被拒绝', response.status === 400, response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ title: 'a'.repeat(301) }),
  })
  check('超长标题被拒绝', response.status === 400, response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ content: 'a'.repeat(20_001) }),
  })
  check('超长正文被拒绝', response.status === 400, response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ title: 'bad\u0007title here' }),
  })
  check('控制字符标题被拒绝', response.status === 400, response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ category_id: 'cat-not-exist' }),
  })
  check('非法分类被拒绝', response.status === 400 && errorCode(response) === 'INVALID_CATEGORY', response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ tags: ['tag-not-exist'] }),
  })
  check('非法标签被拒绝', response.status === 400 && errorCode(response) === 'INVALID_TAGS', response.data)

  response = await a.request('/api/problems', {
    method: 'POST', csrf: true, body: baseProblem({ tags: ['tag-vue', 'tag-vue'] }),
  })
  check('重复标签被拒绝', response.status === 400, response.data)

  response = await a.request('/api/problems', { method: 'POST', csrf: true, body: {} })
  check('空请求体被拒绝', response.status === 400, response.data)

  const chineseContent = '我在 Cloudflare Workers 中使用 Hono + D1，需要按创建时间稳定分页。\n已经尝试过 OFFSET，但仍会出现重复记录。🚀'
  response = await a.request('/api/problems', {
    method: 'POST',
    csrf: true,
    body: baseProblem({
      title: `[${token}] 如何在 D1 中安全分页？`,
      content: chineseContent,
      language: 'zh-CN',
      tags: ['tag-cloudflare', 'tag-vue'],
    }),
  })
  check('登录用户成功发布中文问题（201）', response.status === 201, response.data)
  const problem = response.data.problem
  const problemId = problem?.id
  check('服务端生成 UUID 问题 ID', /^[0-9a-f-]{36}$/.test(problemId ?? ''))
  check('author_id 来自 Session 而非客户端', problem?.author?.id === userA.id, problem?.author)
  check('问题默认状态为 open', problem?.status === 'open', problem?.status)
  check('保留中文原文与换行', problem?.content === chineseContent, problem?.content)
  check('保留原始语言', problem?.originalLanguage === 'zh-CN', problem?.originalLanguage)
  check('创建时间与更新时间为 UTC ISO 文本', problem?.createdAt?.endsWith('Z') && problem?.updatedAt?.endsWith('Z'), problem)
  check('标签关联返回完整标签', (problem?.tags ?? []).length === 2, problem?.tags)
  check('创建响应不含敏感字段', !JSON.stringify(response.data).match(/passwordHash|password_hash|tokenHash|csrfToken/i))

  console.log('\n[2] 问题详情')
  response = await guest.request(`/api/problems/${problemId}`)
  const firstView = response.data.problem
  check('公开访问详情返回 200', response.status === 200, response.data)
  check('详情包含作者公开资料', firstView?.author?.username === userA.username, firstView?.author)
  check('详情不包含邮箱等敏感数据', !JSON.stringify(response.data).includes(userA.email))
  check('详情不包含密码哈希与 Session 字段', !JSON.stringify(response.data).match(/passwordHash|password_hash|tokenHash|csrfToken|revokedAt/i))
  check('详情返回方案与评论统计', firstView?.stats?.solutions === 0 && firstView?.stats?.comments === 0, firstView?.stats)
  response = await guest.request(`/api/problems/${problemId}`)
  check('浏览量按访问递增', response.data.problem?.viewsCount === firstView.viewsCount + 1,
    { before: firstView.viewsCount, after: response.data.problem?.viewsCount })

  response = await guest.request(`/api/problems/${randomUUID()}`)
  check('不存在的问题返回 404', response.status === 404 && errorCode(response) === 'PROBLEM_NOT_FOUND', response.data)
  response = await guest.request('/api/problems/not-a-uuid')
  check('非法问题 ID 返回 400', response.status === 400, response.data)

  console.log('\n[3] 列表、搜索、筛选与分页')
  const createdIds = [problemId]
  for (const suffix of ['Alpha', 'Beta', 'Gamma']) {
    response = await a.request('/api/problems', {
      method: 'POST', csrf: true,
      body: baseProblem({
        title: `[${token}] Pagination ${suffix} problem`,
        content: `Content for ${suffix} used to verify stable pagination and filters.`,
        category_id: 'cat-life',
        tags: ['tag-health'],
      }),
    })
    check(`创建分页测试问题 ${suffix}`, response.status === 201, response.data)
    createdIds.push(response.data.problem?.id)
  }

  response = await guest.request(`/api/problems?q=${encodeURIComponent(token)}`)
  check('关键词搜索命中 4 条本次数据', response.status === 200 && response.data.pagination.total === 4, response.data.pagination)
  check('搜索结果包含全部目标问题', createdIds.every((id) => response.data.items.some((item) => item.id === id)))

  response = await guest.request(`/api/problems?q=${encodeURIComponent(token)}&category_id=cat-life`)
  check('分类筛选生效', response.status === 200 && response.data.pagination.total === 3, response.data.pagination)
  response = await guest.request(`/api/problems?q=${encodeURIComponent(token)}&tag=tag-health`)
  check('标签筛选生效', response.status === 200 && response.data.pagination.total === 3, response.data.pagination)
  response = await guest.request(`/api/problems?q=${encodeURIComponent(token)}&status=open`)
  check('状态筛选生效', response.status === 200 && response.data.pagination.total === 4, response.data.pagination)

  const firstPage = await guest.request(`/api/problems?q=${encodeURIComponent(token)}&limit=2&page=1`)
  const secondPage = await guest.request(`/api/problems?q=${encodeURIComponent(token)}&limit=2&page=2`)
  const ids1 = (firstPage.data.items ?? []).map((item) => item.id)
  const ids2 = (secondPage.data.items ?? []).map((item) => item.id)
  check('服务端分页限制每页数量', ids1.length === 2 && ids2.length === 2, { ids1, ids2 })
  check('分页无重复记录', ids1.every((id) => !ids2.includes(id)), { ids1, ids2 })
  const union = new Set([...ids1, ...ids2])
  check('分页未遗漏记录', union.size === 4, [...union])
  check('分页总数与页码信息正确', firstPage.data.pagination.totalPages === 2 && firstPage.data.pagination.total === 4, firstPage.data.pagination)

  response = await guest.request(`/api/problems?limit=51`)
  check('每页超过 50 条被拒绝', response.status === 400, response.data)
  response = await guest.request('/api/problems?page=0')
  check('非法页码被拒绝', response.status === 400, response.data)
  response = await guest.request('/api/problems?sort=random')
  check('非法排序被拒绝', response.status === 400, response.data)
  response = await guest.request(`/api/problems?q=${encodeURIComponent('%_')}`)
  check('LIKE 通配符按字面处理且不报错', response.status === 200, response.data)
  response = await guest.request(`/api/problems?sort=popular&q=${encodeURIComponent(token)}`)
  check('热门排序返回稳定结果', response.status === 200 && response.data.pagination.total === 4, response.data.pagination)

  console.log('\n[4] 编辑权限、乐观并发与敏感字段')
  const current = (await guest.request(`/api/problems/${problemId}`)).data.problem
  response = await guest.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { title: 'Guest hijack attempt', expected_updated_at: current.updatedAt },
  })
  check('未登录编辑被拒绝（401）', response.status === 401, response.data)

  response = await b.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { title: 'Another user hijack', expected_updated_at: current.updatedAt },
  })
  check('普通用户不能编辑他人的问题（403）', response.status === 403 && errorCode(response) === 'FORBIDDEN', response.data)

  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { title: 'Another user hijack', expected_updated_at: current.updatedAt },
  })
  // 使用作者自己更新以推进版本，稍后复用
  check('作者可以编辑自己的问题', response.status === 200, response.data)
  const afterAuthorEdit = response.data.problem
  check('编辑自动推进 updated_at', afterAuthorEdit?.updatedAt !== current.updatedAt, { before: current.updatedAt, after: afterAuthorEdit?.updatedAt })
  check('标题已更新且原文标题被替换', afterAuthorEdit?.title === 'Another user hijack', afterAuthorEdit?.title)

  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { content: 'stale write should fail', expected_updated_at: current.updatedAt },
  })
  check('使用过期版本号更新返回 409', response.status === 409 && errorCode(response) === 'VERSION_CONFLICT', response.data)

  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { author_id: userB.id, expected_updated_at: afterAuthorEdit.updatedAt },
  })
  check('编辑时伪造 author_id 被拒绝', response.status === 400, response.data)

  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { reputation: 999, role: 'admin', expected_updated_at: afterAuthorEdit.updatedAt },
  })
  check('用户不能修改积分与角色', response.status === 400, response.data)

  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { category_id: 'cat-nope', expected_updated_at: afterAuthorEdit.updatedAt },
  })
  check('编辑使用非法分类被拒绝', response.status === 400 && errorCode(response) === 'INVALID_CATEGORY', response.data)

  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { tags: ['tag-nope'], expected_updated_at: afterAuthorEdit.updatedAt },
  })
  check('编辑使用非法标签被拒绝', response.status === 400 && errorCode(response) === 'INVALID_TAGS', response.data)

  response = await admin.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { title: 'Admin reviewed title' },
  })
  check('管理员缺少 expected_updated_at 会被校验拒绝', response.status === 400, response.data)

  const beforeAdmin = (await guest.request(`/api/problems/${problemId}`)).data.problem
  response = await admin.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true,
    body: { title: `Admin reviewed ${token}`, expected_updated_at: beforeAdmin.updatedAt },
  })
  check('管理员可以管理他人的问题', response.status === 200 && response.data.problem?.title === `Admin reviewed ${token}`, response.data)

  console.log('\n[5] 状态机与采纳约束')
  let latest = (await guest.request(`/api/problems/${problemId}`)).data.problem
  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'solved', expected_updated_at: latest.updatedAt },
  })
  check('无采纳方案时不能标记 solved', response.status === 409 && errorCode(response) === 'ACCEPTED_SOLUTION_REQUIRED', response.data)

  response = await b.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'in_progress', expected_updated_at: latest.updatedAt },
  })
  check('普通用户不能修改他人问题状态', response.status === 403, response.data)

  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'in_progress', expected_updated_at: latest.updatedAt },
  })
  check('作者可将状态改为 in_progress', response.status === 200 && response.data.problem?.status === 'in_progress', response.data)

  latest = response.data.problem
  response = await b.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'open', expected_updated_at: latest.updatedAt },
  })
  check('非作者不能回退状态', response.status === 403, response.data)

  const solutionId = randomUUID()
  sql(`INSERT INTO solutions (id, problem_id, author_id, body) VALUES ('${solutionId}','${problemId}','${userB.id}','Verified solution body for the status constraint test.')`)
  sql(`UPDATE problems SET accepted_solution_id='${solutionId}', status='in_progress' WHERE id='${problemId}'`)
  latest = (await guest.request(`/api/problems/${problemId}`)).data.problem
  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'solved', expected_updated_at: latest.updatedAt },
  })
  check('仅采纳但无平台确认验证时不能标记 solved',
    response.status === 409 && errorCode(response) === 'VERIFICATION_REQUIRED', response.data)

  sqlFails('数据库触发器拒绝无平台确认验证的 solved',
    `UPDATE problems SET status='solved' WHERE id='${problemId}'`, 'verified by the platform')

  const verificationId = randomUUID()
  sql(`INSERT INTO verification_records (id, solution_id, verifier_id, result, notes, platform_status, reviewed_by, reviewed_at) VALUES ('${verificationId}','${solutionId}','${adminUser.id}','passed','Independently reproduced the documented fix.','confirmed','${adminUser.id}',strftime('%Y-%m-%dT%H:%M:%fZ','now'))`)
  sql(`UPDATE solutions SET status='verified' WHERE id='${solutionId}'`)
  latest = (await guest.request(`/api/problems/${problemId}`)).data.problem
  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'solved', expected_updated_at: latest.updatedAt },
  })
  check('存在平台确认的通过验证后可标记 solved', response.status === 200 && response.data.problem?.status === 'solved', response.data)

  latest = response.data.problem
  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'open', expected_updated_at: latest.updatedAt },
  })
  check('solved 不能直接回退为 open', response.status === 409 && errorCode(response) === 'INVALID_STATUS_TRANSITION', response.data)

  const secondProblemId = createdIds[1]
  sqlFails('数据库触发器拒绝绕过采纳方案标记 solved',
    `UPDATE problems SET status='solved' WHERE id='${secondProblemId}'`, 'without an accepted solution')

  const foreignSolutionId = randomUUID()
  sql(`INSERT INTO solutions (id, problem_id, author_id, body) VALUES ('${foreignSolutionId}','${secondProblemId}','${userB.id}','A solution that belongs to the second problem only.')`)
  sql(`UPDATE problems SET accepted_solution_id='${foreignSolutionId}' WHERE id='${secondProblemId}'`)
  sqlFails('数据库拒绝采纳方案缺少验证依据时标记 solved',
    `UPDATE problems SET status='solved' WHERE id='${secondProblemId}'`, 'verified by the platform')
  sqlFails('数据库触发器拒绝采纳其他问题的方案',
    `UPDATE problems SET accepted_solution_id='${foreignSolutionId}' WHERE id='${problemId}'`, 'accepted solution must belong')

  console.log('\n[6] XSS 与恶意输入')
  const xssTitle = `<script>alert('${run}')</script>`
  const xssContent = `<img src=x onerror="alert(1)"> 原文内容 ${token}`
  response = await a.request('/api/problems', {
    method: 'POST', csrf: true,
    body: baseProblem({ title: xssTitle, content: xssContent, tags: [], category_id: 'cat-study', language: 'zh-CN' }),
  })
  check('含 HTML 标签的原文可以发布', response.status === 201, response.data)
  const xssProblemId = response.data.problem?.id
  response = await guest.request(`/api/problems/${xssProblemId}`)
  check('详情原样返回标题，不做 HTML 解释', response.data.problem?.title === xssTitle, response.data.problem?.title)
  check('详情原样返回正文，不做 HTML 解释', response.data.problem?.content === xssContent, response.data.problem?.content)

  console.log('\n[7] 软删除')
  const commentId = randomUUID()
  sql(`INSERT INTO comments (id, problem_id, author_id, body) VALUES ('${commentId}','${problemId}','${userB.id}','Comment that must survive soft deletion.')`)
  response = await b.request(`/api/problems/${problemId}`, { method: 'DELETE', csrf: true })
  check('普通用户不能删除他人的问题（403）', response.status === 403, response.data)

  response = await a.request(`/api/problems/${problemId}`, { method: 'DELETE', csrf: true })
  check('作者软删除自己的问题成功', response.status === 200 && response.data.ok === true, response.data)

  response = await guest.request(`/api/problems/${problemId}`)
  check('软删除问题对普通访客返回 404', response.status === 404, response.data)
  response = await a.request(`/api/problems/${problemId}`)
  check('作者仍可查看已删除问题', response.status === 200 && Boolean(response.data.problem?.deletedAt), response.data)
  response = await admin.request(`/api/problems/${problemId}`)
  check('管理员仍可查看已删除问题', response.status === 200 && Boolean(response.data.problem?.deletedAt), response.data)

  response = await a.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true,
    body: { title: 'edit deleted problem', expected_updated_at: latest.updatedAt },
  })
  check('已删除问题不可编辑（410）', response.status === 410 && errorCode(response) === 'PROBLEM_DELETED', response.data)

  response = await guest.request(`/api/problems?q=${encodeURIComponent(`Admin reviewed ${token}`)}`)
  check('软删除问题不出现在公开列表', response.status === 200 && response.data.pagination.total === 0, response.data.pagination)

  response = await a.request('/api/problems/mine')
  check('软删除问题不出现在我的提问列表', !(response.data.items ?? []).some((item) => item.id === problemId), response.data.pagination)

  const commentRows = sql(`SELECT COUNT(*) AS n FROM comments WHERE problem_id='${problemId}'`)
  check('软删除保留评论关联数据', Number(commentRows[0]?.n) === 1, commentRows)
  const solutionRows = sql(`SELECT COUNT(*) AS n FROM solutions WHERE problem_id='${problemId}'`)
  check('软删除保留方案关联数据', Number(solutionRows[0]?.n) === 1, solutionRows)
  const auditRows = sql(`SELECT COUNT(*) AS n FROM audit_logs WHERE target_id='${problemId}' AND action='problem.deleted'`)
  check('删除操作写入审计日志', Number(auditRows[0]?.n) === 1, auditRows)
  const statusAudit = sql(`SELECT COUNT(*) AS n FROM audit_logs WHERE target_id='${problemId}' AND action='problem.status_changed'`)
  check('状态变更写入审计日志', Number(statusAudit[0]?.n) >= 2, statusAudit)

  console.log('\n[8] 我的提问')
  response = await guest.request('/api/problems/mine')
  check('未登录访问我的提问返回 401', response.status === 401, response.data)
  response = await a.request('/api/problems/mine')
  check('我的提问仅返回本人问题', response.status === 200 && (response.data.items ?? []).every((item) => item.author.id === userA.id), response.data.pagination)
  check('我的提问排除已删除记录', !(response.data.items ?? []).some((item) => item.deletedAt), 'deleted item leaked')
  response = await b.request('/api/problems/mine')
  check('B 的提问不包含 A 的问题', (response.data.items ?? []).every((item) => item.author.id === userB.id), response.data.pagination)
  response = await a.request('/api/problems/mine?status=open')
  check('我的提问支持状态筛选', response.status === 200 && (response.data.items ?? []).every((item) => item.status === 'open'), response.data)

  console.log('\n[9] 数据库约束回归')
  sqlFails('非法问题状态被 CHECK 拒绝',
    `INSERT INTO problems (id, author_id, title, body, status) VALUES ('${randomUUID()}','${userA.id}','invalid status problem','body body body','done')`, 'CHECK')
  sqlFails('无效分类被外键拒绝',
    `INSERT INTO problems (id, author_id, category_id, title, body) VALUES ('${randomUUID()}','${userA.id}','cat-nope','foreign key problem','body body body')`, 'FOREIGN KEY')
  sqlFails('无效标签关联被外键拒绝',
    `INSERT INTO problem_tags (problem_id, tag_id) VALUES ('${createdIds[1]}','tag-nope')`, 'FOREIGN KEY')
  sqlFails('重复标签关联被主键拒绝',
    `INSERT INTO problem_tags (problem_id, tag_id) VALUES ('${createdIds[1]}','tag-health')`, 'UNIQUE')
}

try {
  await main()
} catch (error) {
  failed++
  console.error(`\n❌ 测试执行中断：${error?.stack ?? error}`)
}
console.log('\n========================================')
console.log(`问题系统集成测试结果：${passed} 通过，${failed} 失败`)
console.log('========================================')
process.exit(failed ? 1 : 0)
