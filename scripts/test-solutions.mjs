/**
 * SOLVE ONE — 解决方案系统本地集成测试
 *
 * 真实访问 Vite + Cloudflare Workers + 本地 D1，不使用 mock。
 * 运行前：npm run db:migrate:local && npm run dev -- --host 127.0.0.1 --port 5173
 * 执行：node scripts/test-solutions.mjs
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
const token = `ss${run}`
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
    const setCookies = response.headers.getSetCookie()
    for (const item of setCookies) {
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
      password: 'Solution-Password-123',
      displayName: `${prefix} Tester`,
    }),
  })
  check(`${prefix} 注册成功`, response.status === 201, response.data)
  if (response.status !== 201) throw new Error(`registration failed for ${prefix}`)
  return response.data.user
}

function errorCode(response) {
  return response.data?.error?.code
}

function problemBody(overrides = {}) {
  return {
    title: `[${token}] How to validate a solution system safely?`,
    content: 'I need a reproducible workflow with independent verification before marking things solved.',
    category_id: 'cat-technology',
    tags: ['tag-cloudflare'],
    language: 'en',
    ...overrides,
  }
}

function solutionBody(overrides = {}) {
  return {
    title: `[${token}] Portable verification workflow`,
    content: 'Run the documented steps in a clean environment and record the observed output for review.',
    steps: ['Open the dashboard', 'Apply the configuration', 'Re-run the reproduction'],
    language: 'en',
    ...overrides,
  }
}

async function createProblem(client, overrides = {}) {
  const response = await client.request('/api/problems', {
    method: 'POST', csrf: true, body: problemBody(overrides),
  })
  check(`创建问题（${overrides.title ?? '默认'}）`, response.status === 201, response.data)
  return response.data.problem
}

async function createSolution(client, problemId, overrides = {}) {
  const response = await client.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody(overrides),
  })
  check(`提交方案（${overrides.title ?? '默认'}）`, response.status === 201, response.data)
  return response.data.solution
}

async function main() {
  await waitForServer()

  const author = new Client()
  const solverA = new Client()
  const solverB = new Client()
  const verifier = new Client()
  const admin = new Client()
  const guest = new Client()

  const authorUser = await register(author, 'sa')
  const solverAUser = await register(solverA, 'sb')
  const solverBUser = await register(solverB, 'sc')
  const verifierUser = await register(verifier, 'sd')
  const adminUser = await register(admin, 'se')
  sql(`UPDATE users SET role='admin' WHERE id='${adminUser.id}'`)

  console.log(`\n[0] 准备（run=${run}）`)
  const problem = await createProblem(author)
  const problemId = problem.id
  check('新问题默认状态 open', problem.status === 'open', problem.status)

  console.log('\n[1] 提交方案：认证、CSRF 与字段校验')
  let response = await guest.request(`/api/problems/${problemId}/solutions`, { method: 'POST', body: solutionBody() })
  check('未登录提交方案被拒绝（401）', response.status === 401, response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, { method: 'POST', body: solutionBody() })
  check('缺少 CSRF 的提交被拒绝（403）', response.status === 403 && errorCode(response) === 'CSRF_INVALID', response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ author_id: solverBUser.id }),
  })
  check('伪造作者字段被严格校验拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ role: 'admin', reputation: 9999 }),
  })
  check('注入角色与积分被拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ title: 'bad' }),
  })
  check('过短标题被拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ content: 'short' }),
  })
  check('过短正文被拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ title: 'bad\u0007title' }),
  })
  check('控制字符标题被拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ steps: Array.from({ length: 21 }, (_, index) => `step ${index}`) }),
  })
  check('超过 20 个步骤被拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ title: 'a'.repeat(201) }),
  })
  check('超长标题被拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/problems/${randomUUID()}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody(),
  })
  check('向不存在的问题提交方案返回 404', response.status === 404, response.data)

  const solutionA = await createSolution(solverA, problemId, {
    title: `[${token}] 使用临时环境复现问题`,
    content: '在干净的工作目录中重新安装依赖，并按记录中的步骤复现，输出与预期一致，因此该方案可以解决问题。',
    steps: ['准备干净环境', '安装依赖', '执行复现步骤', '记录输出'],
    language: 'zh-CN',
  })
  check('服务端生成 UUID 方案 ID', /^[0-9a-f-]{36}$/.test(solutionA?.id ?? ''), solutionA?.id)
  check('方案作者来自 Session', solutionA?.author?.id === solverAUser.id, solutionA?.author)
  check('方案默认状态 proposed', solutionA?.status === 'proposed', solutionA?.status)
  check('保留中文原文与步骤', solutionA?.body.includes('干净的工作目录') && solutionA?.steps?.length === 4, solutionA)
  check('保留原始语言', solutionA?.originalLanguage === 'zh-CN', solutionA?.originalLanguage)
  check('响应不含敏感字段', !JSON.stringify(solutionA).match(/passwordHash|tokenHash|csrfToken/i))

  const afterFirstSolution = (await guest.request(`/api/problems/${problemId}`)).data.problem
  check('首个方案提交后问题进入 in_progress', afterFirstSolution?.status === 'in_progress', afterFirstSolution?.status)

  const solutionB = await createSolution(solverB, problemId, {
    title: `[${token}] Alternative fix with cache reset`,
    content: 'Reset the cache and re-run the workflow; the stale record disappears and the reproduction passes.',
  })

  console.log('\n[2] 列表与详情')
  response = await guest.request(`/api/problems/${problemId}/solutions`)
  check('公开方案列表返回 200', response.status === 200, response.data)
  check('列表包含两条方案', response.data.pagination?.total === 2 && response.data.items?.length === 2, response.data.pagination)
  check('列表返回作者公开资料', Boolean(response.data.items?.[0]?.author?.username))
  check('列表返回投票、评论与验证统计', typeof response.data.items?.[0]?.stats?.votes === 'number' &&
    typeof response.data.items?.[0]?.stats?.comments === 'number' &&
    typeof response.data.items?.[0]?.stats?.verifications?.total === 'number', response.data.items?.[0]?.stats)

  response = await guest.request(`/api/problems/${problemId}/solutions?sort=votes`)
  check('按投票排序可用', response.status === 200 && response.data.items?.length === 2, response.data)
  response = await guest.request(`/api/problems/${problemId}/solutions?limit=51`)
  check('每页超过 50 条被拒绝', response.status === 400, response.data)
  response = await guest.request(`/api/problems/${problemId}/solutions?sort=random`)
  check('非法排序被拒绝', response.status === 400, response.data)
  response = await guest.request(`/api/problems/${problemId}/solutions?limit=1&page=2`)
  check('服务端分页返回正确页码', response.status === 200 && response.data.pagination?.totalPages === 2 &&
    response.data.items?.length === 1, response.data.pagination)

  response = await guest.request(`/api/solutions/${solutionA.id}`)
  check('方案详情公开可读', response.status === 200 && response.data.solution?.id === solutionA.id, response.data)
  check('方案详情包含问题摘要', response.data.problem?.id === problemId && response.data.problem?.author?.id === authorUser.id, response.data.problem)
  check('方案详情不含敏感字段', !JSON.stringify(response.data).match(/passwordHash|tokenHash|csrfToken/i))

  response = await guest.request(`/api/solutions/${randomUUID()}`)
  check('不存在的方案返回 404', response.status === 404 && errorCode(response) === 'SOLUTION_NOT_FOUND', response.data)
  response = await guest.request('/api/solutions/not-a-uuid')
  check('非法方案 ID 返回 400', response.status === 400, response.data)

  console.log('\n[3] 编辑与软删除权限')
  let current = (await guest.request(`/api/solutions/${solutionA.id}`)).data.solution
  response = await guest.request(`/api/solutions/${solutionA.id}`, {
    method: 'PATCH', csrf: true, body: { title: `[${token}] Guest edit`, expected_updated_at: current.updatedAt },
  })
  check('未登录编辑方案被拒绝（401）', response.status === 401, response.data)

  response = await solverB.request(`/api/solutions/${solutionA.id}`, {
    method: 'PATCH', csrf: true, body: { title: `[${token}] Other user edit`, expected_updated_at: current.updatedAt },
  })
  check('不能编辑他人的方案（403）', response.status === 403 && errorCode(response) === 'FORBIDDEN', response.data)

  response = await solverA.request(`/api/solutions/${solutionA.id}`, {
    method: 'PATCH', csrf: true,
    body: { title: `[${token}] 更新后的方案标题`, steps: ['准备', '复现'], expected_updated_at: current.updatedAt },
  })
  check('作者可以编辑自己的方案', response.status === 200, response.data)
  const edited = response.data.solution
  check('编辑推进 updated_at', edited?.updatedAt !== current.updatedAt, { before: current.updatedAt, after: edited?.updatedAt })
  check('编辑更新标题与步骤', edited?.title === `[${token}] 更新后的方案标题` && edited?.steps?.length === 2, edited)

  response = await solverA.request(`/api/solutions/${solutionA.id}`, {
    method: 'PATCH', csrf: true, body: { title: 'stale', expected_updated_at: current.updatedAt },
  })
  check('过期版本号编辑返回 409', response.status === 409 && errorCode(response) === 'VERSION_CONFLICT', response.data)

  response = await solverA.request(`/api/solutions/${solutionA.id}`, {
    method: 'PATCH', csrf: true, body: { author_id: solverBUser.id, expected_updated_at: edited.updatedAt },
  })
  check('编辑时伪造作者被拒绝', response.status === 400, response.data)

  response = await solverB.request(`/api/solutions/${solutionA.id}`, { method: 'DELETE', csrf: true })
  check('不能删除他人的方案（403）', response.status === 403, response.data)

  const commentBeforeDelete = randomUUID()
  sql(`INSERT INTO comments (id, problem_id, solution_id, author_id, body) VALUES ('${commentBeforeDelete}','${problemId}','${solutionA.id}','${solverBUser.id}','Comment kept after soft deletion.')`)
  response = await solverA.request(`/api/solutions/${solutionA.id}`, { method: 'DELETE', csrf: true })
  check('作者软删除自己的方案', response.status === 200 && response.data.ok === true, response.data)

  response = await guest.request(`/api/solutions/${solutionA.id}`)
  check('软删除方案对访客返回 404', response.status === 404, response.data)
  response = await solverA.request(`/api/solutions/${solutionA.id}`)
  check('作者仍可查看已删除方案', response.status === 200 && Boolean(response.data.solution?.deletedAt), response.data)
  response = await guest.request(`/api/problems/${problemId}/solutions`)
  check('软删除方案不出现在公开列表', !(response.data.items ?? []).some((item) => item.id === solutionA.id), response.data.items)
  const keptComment = sql(`SELECT COUNT(*) AS n FROM comments WHERE id='${commentBeforeDelete}'`)
  check('软删除保留评论关联数据', Number(keptComment[0]?.n) === 1, keptComment)

  console.log('\n[4] 评论')
  response = await guest.request(`/api/solutions/${solutionB.id}/comments`)
  check('公开读取评论返回空列表', response.status === 200 && (response.data.items ?? []).length === 0, response.data)

  response = await guest.request(`/api/solutions/${solutionB.id}/comments`, {
    method: 'POST', body: { content: 'guest comment', language: 'en' },
  })
  check('未登录评论被拒绝（401）', response.status === 401, response.data)

  response = await solverA.request(`/api/solutions/${solutionB.id}/comments`, {
    method: 'POST', body: { content: 'missing csrf', language: 'en' },
  })
  check('缺少 CSRF 的评论被拒绝（403）', response.status === 403, response.data)

  response = await solverA.request(`/api/solutions/${solutionB.id}/comments`, {
    method: 'POST', csrf: true, body: { content: '   ', language: 'en' },
  })
  check('空评论被拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/solutions/${solutionB.id}/comments`, {
    method: 'POST', csrf: true, body: { content: '这个方案在干净环境中可以复现，感谢分享。', language: 'zh-CN' },
  })
  check('登录用户可以评论', response.status === 201 && response.data.comment?.author?.id === solverAUser.id, response.data)
  const commentId = response.data.comment?.id

  response = await solverB.request(`/api/comments/${commentId}`, {
    method: 'PATCH', csrf: true, body: { content: 'hijack' },
  })
  check('不能编辑他人的评论（403）', response.status === 403, response.data)

  response = await solverA.request(`/api/comments/${commentId}`, {
    method: 'PATCH', csrf: true, body: { content: '已补充：该步骤在离线环境下同样有效。' },
  })
  check('作者可以编辑自己的评论', response.status === 200 && response.data.comment?.body.includes('离线环境'), response.data)

  response = await admin.request(`/api/comments/${commentId}`, { method: 'DELETE', csrf: true })
  check('管理员可以删除违规评论', response.status === 200 && response.data.ok === true, response.data)
  response = await guest.request(`/api/solutions/${solutionB.id}/comments`)
  check('软删除评论不出现在列表', !(response.data.items ?? []).some((item) => item.id === commentId), response.data)
  response = await solverA.request(`/api/comments/${commentId}`, {
    method: 'PATCH', csrf: true, body: { content: 'edit deleted' },
  })
  check('已删除评论不可编辑（410）', response.status === 410 && errorCode(response) === 'COMMENT_DELETED', response.data)

  console.log('\n[5] 投票')
  response = await solverB.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', csrf: true, body: { value: 1 },
  })
  check('不能给自己的方案投票（403）', response.status === 403 && errorCode(response) === 'SELF_VOTE_DENIED', response.data)

  response = await guest.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', csrf: true, body: { value: 1 },
  })
  check('未登录投票被拒绝（401）', response.status === 401, response.data)

  response = await solverA.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', body: { value: 1 },
  })
  check('缺少 CSRF 的投票被拒绝（403）', response.status === 403, response.data)

  response = await solverA.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', csrf: true, body: { value: 5 },
  })
  check('非法投票值被拒绝', response.status === 400, response.data)

  response = await solverA.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', csrf: true, body: { value: 1 },
  })
  check('支持方案成功', response.status === 200 && response.data.score === 1 && response.data.myVote === 1, response.data)

  response = await solverA.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', csrf: true, body: { value: 1 },
  })
  const voteRows = sql(`SELECT COUNT(*) AS n FROM votes WHERE target_type='solution' AND target_id='${solutionB.id}' AND user_id='${solverAUser.id}'`)
  check('重复支持不产生重复记录', response.status === 200 && Number(voteRows[0]?.n) === 1, { response: response.data, rows: voteRows })

  response = await solverA.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', csrf: true, body: { value: -1 },
  })
  check('可以修改投票方向', response.status === 200 && response.data.score === -1 && response.data.myVote === -1, response.data)

  response = await author.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', csrf: true, body: { value: 1 },
  })
  check('问题作者可以支持方案', response.status === 200 && response.data.score === 0, response.data)

  response = await author.request(`/api/solutions/${solutionB.id}/vote`, {
    method: 'POST', csrf: true, body: { value: 0 },
  })
  check('取消投票后计数归零', response.status === 200 && response.data.myVote === null, response.data)

  const tally = sql(`SELECT sum(value) AS score FROM votes WHERE target_type='solution' AND target_id='${solutionB.id}'`)
  check('统计结果以数据库记录为准', Number(tally[0]?.score ?? 0) === -1, tally)

  console.log('\n[6] 采纳')
  response = await solverA.request(`/api/solutions/${solutionB.id}/accept`, { method: 'POST', csrf: true })
  check('非问题作者不能采纳（403）', response.status === 403 && errorCode(response) === 'FORBIDDEN', response.data)

  response = await solverA.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ title: `[${token}] Third proposal`, content: 'A third proposal that must not replace the accepted solution in this test.' }),
  })
  check('创建第三条方案用于并发采纳测试', response.status === 201, response.data)
  const solutionC = response.data.solution

  response = await author.request(`/api/solutions/${solutionB.id}/accept`, { method: 'POST', csrf: true })
  check('问题作者可以采纳方案', response.status === 200 && response.data.solution?.accepted === true, response.data)
  const acceptedProblem = (await guest.request(`/api/problems/${problemId}`)).data.problem
  check('采纳不自动等于 solved', acceptedProblem?.status === 'in_progress' && acceptedProblem?.acceptedSolutionId === solutionB.id, acceptedProblem)

  response = await author.request(`/api/solutions/${solutionB.id}/accept`, { method: 'POST', csrf: true })
  check('重复采纳同一方案幂等', response.status === 200 && response.data.solution?.id === solutionB.id, response.data)

  response = await author.request(`/api/solutions/${solutionC.id}/accept`, { method: 'POST', csrf: true })
  check('已有采纳方案时不能采纳其他方案（409）', response.status === 409 && errorCode(response) === 'SOLUTION_ALREADY_ACCEPTED', response.data)

  response = await author.request(`/api/solutions/${solutionA.id}/accept`, { method: 'POST', csrf: true })
  check('已删除方案不能采纳', response.status === 409 && errorCode(response) === 'SOLUTION_DELETED', response.data)

  const otherProblem = await createProblem(solverA, { title: `[${token}] Second problem for cross checks` })
  const foreignSolution = await createSolution(solverB, otherProblem.id, {
    title: `[${token}] Solution of another problem`,
    content: 'This solution belongs to a different problem and must not be accepted elsewhere.',
  })
  response = await author.request(`/api/solutions/${foreignSolution.id}/accept`, { method: 'POST', csrf: true })
  check('不能采纳其他问题下的方案', response.status === 403 && errorCode(response) === 'FORBIDDEN', response.data)

  console.log('\n[7] 独立验证')
  response = await guest.request(`/api/solutions/${solutionB.id}/verifications`, {
    method: 'POST', body: { result: 'passed', notes: 'guest verification attempt' },
  })
  check('未登录不能提交验证（401）', response.status === 401, response.data)

  response = await solverB.request(`/api/solutions/${solutionB.id}/verifications`, {
    method: 'POST', csrf: true, body: { result: 'passed', notes: 'Verifying my own solution should fail.' },
  })
  check('方案作者不能验证自己的方案（403）', response.status === 403 && errorCode(response) === 'VERIFICATION_SELF', response.data)

  response = await author.request(`/api/solutions/${solutionB.id}/verifications`, {
    method: 'POST', csrf: true, body: { result: 'passed', notes: 'Problem author verification should fail.' },
  })
  check('问题作者不能验证自己问题下的方案（403）', response.status === 403 && errorCode(response) === 'VERIFICATION_PROBLEM_AUTHOR', response.data)

  response = await verifier.request(`/api/solutions/${solutionB.id}/verifications`, {
    method: 'POST', csrf: true, body: { result: 'maybe', notes: 'Invalid result value for validation.' },
  })
  check('非法验证结果被拒绝', response.status === 400, response.data)

  response = await verifier.request(`/api/solutions/${solutionB.id}/verifications`, {
    method: 'POST', csrf: true, body: { result: 'passed', notes: 'short' },
  })
  check('过短验证说明被拒绝', response.status === 400, response.data)

  response = await verifier.request(`/api/solutions/${solutionB.id}/verifications`, {
    method: 'POST', csrf: true,
    body: { result: 'passed', notes: 'Reproduced in a clean container with the documented steps.', evidence_url: 'javascript:alert(1)' },
  })
  check('非法证据链接被拒绝', response.status === 400, response.data)

  const verificationResponse = await verifier.request(`/api/solutions/${solutionB.id}/verifications`, {
    method: 'POST', csrf: true,
    body: {
      result: 'passed',
      notes: 'Reproduced in a clean container with the documented steps; output matched the expected result.',
      process: 'Fresh container, installed dependencies, replayed the steps twice.',
      environment: 'Ubuntu 24.04, Node 20, no cache',
      evidence_url: 'https://example.com/evidence/solution-check',
    },
  })
  check('独立用户提交验证成功', verificationResponse.status === 201, verificationResponse.data)
  const verificationId = verificationResponse.data.verification?.id
  check('用户提交的验证默认待平台确认', verificationResponse.data.verification?.platformStatus === 'submitted', verificationResponse.data.verification)
  check('验证记录保存过程与环境', verificationResponse.data.verification?.process?.includes('container') &&
    verificationResponse.data.verification?.environment?.includes('Ubuntu'), verificationResponse.data.verification)

  response = await verifier.request(`/api/solutions/${solutionB.id}/verifications`, {
    method: 'POST', csrf: true, body: { result: 'passed', notes: 'A second record for the same solution must be blocked.' },
  })
  check('同一用户不能重复验证同一方案（409）', response.status === 409 && errorCode(response) === 'VERIFICATION_EXISTS', response.data)

  response = await guest.request(`/api/solutions/${solutionB.id}/verifications`)
  check('验证记录公开可读', response.status === 200 && response.data.items?.length === 1, response.data)
  check('验证记录包含验证者公开身份', response.data.items?.[0]?.verifier?.id === verifierUser.id, response.data.items)

  sqlFails('数据库禁止修改验证内容',
    `UPDATE verification_records SET result='failed' WHERE id='${verificationId}'`, 'immutable')
  response = await guest.request(`/api/verifications/${verificationId}`, { method: 'DELETE', csrf: true })
  check('应用层没有删除验证记录的接口（404）', response.status === 404, response.data)
  sqlFails('未经平台确认的方案不能标记 verified',
    `UPDATE solutions SET status='verified' WHERE id='${solutionC.id}'`, 'confirmed passed verification')

  let latest = (await guest.request(`/api/problems/${problemId}`)).data.problem
  response = await author.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'solved', expected_updated_at: latest.updatedAt },
  })
  check('仅提交验证但未获平台确认时不能 solved',
    response.status === 409 && errorCode(response) === 'VERIFICATION_REQUIRED', response.data)

  response = await author.request(`/api/verifications/${verificationId}/review`, {
    method: 'POST', csrf: true, body: { action: 'confirm' },
  })
  check('非管理员不能审核验证（403）', response.status === 403, response.data)

  response = await admin.request(`/api/verifications/${verificationId}/review`, {
    method: 'POST', body: { action: 'confirm' },
  })
  check('管理员审核缺少 CSRF 被拒绝（403）', response.status === 403, response.data)

  response = await admin.request(`/api/verifications/${verificationId}/review`, {
    method: 'POST', csrf: true, body: { action: 'confirm' },
  })
  check('管理员确认验证有效', response.status === 200 && response.data.verification?.platformStatus === 'confirmed', response.data)

  const verifiedSolution = (await guest.request(`/api/solutions/${solutionB.id}`)).data.solution
  check('平台确认通过后方案变为 verified', verifiedSolution?.status === 'verified', verifiedSolution?.status)

  response = await admin.request(`/api/verifications/${verificationId}/review`, {
    method: 'POST', csrf: true, body: { action: 'reject' },
  })
  check('已审核的验证不能再次审核（409）', response.status === 409 && errorCode(response) === 'VERIFICATION_ALREADY_REVIEWED', response.data)

  sqlFails('已审核验证的审核字段不可二次修改',
    `UPDATE verification_records SET platform_status='rejected' WHERE id='${verificationId}'`, 'already been reviewed')

  latest = (await guest.request(`/api/problems/${problemId}`)).data.problem
  response = await author.request(`/api/problems/${problemId}`, {
    method: 'PATCH', csrf: true, body: { status: 'solved', expected_updated_at: latest.updatedAt },
  })
  check('被采纳方案获得平台确认通过后可以 solved',
    response.status === 200 && response.data.problem?.status === 'solved', response.data)

  console.log('\n[8] 验证失败与部分成功不会被视为成功')
  const failProblem = await createProblem(author, { title: `[${token}] Failure path problem` })
  const failSolution = await createSolution(solverA, failProblem.id, {
    title: `[${token}] Unreliable fix`,
    content: 'This fix is expected to fail verification and must never be treated as solved.',
  })
  response = await verifier.request(`/api/solutions/${failSolution.id}/verifications`, {
    method: 'POST', csrf: true,
    body: { result: 'failed', notes: 'Replayed the steps and the original error still reproduces.' },
  })
  check('提交失败验证成功', response.status === 201, response.data)
  const failVerificationId = response.data.verification?.id

  response = await admin.request(`/api/verifications/${failVerificationId}/review`, {
    method: 'POST', csrf: true, body: { action: 'confirm' },
  })
  check('平台确认失败验证', response.status === 200 && response.data.verification?.platformStatus === 'confirmed', response.data)
  const failedSolution = (await guest.request(`/api/solutions/${failSolution.id}`)).data.solution
  check('确认失败验证后方案为 failed', failedSolution?.status === 'failed', failedSolution?.status)

  response = await author.request(`/api/solutions/${failSolution.id}/accept`, { method: 'POST', csrf: true })
  check('失败方案仍可被采纳但不会自动解决', response.status === 200, response.data)
  latest = (await guest.request(`/api/problems/${failProblem.id}`)).data.problem
  response = await author.request(`/api/problems/${failProblem.id}`, {
    method: 'PATCH', csrf: true, body: { status: 'solved', expected_updated_at: latest.updatedAt },
  })
  check('失败验证不能作为 solved 依据',
    response.status === 409 && errorCode(response) === 'VERIFICATION_REQUIRED', response.data)

  const partialProblem = await createProblem(author, { title: `[${token}] Partial verification problem` })
  const partialSolution = await createSolution(solverA, partialProblem.id, {
    title: `[${token}] Partial fix`,
    content: 'This fix only works under some conditions and should be recorded as partial success.',
  })
  response = await verifier.request(`/api/solutions/${partialSolution.id}/verifications`, {
    method: 'POST', csrf: true,
    body: { result: 'partial', notes: 'Works on Linux but the same steps fail on the documented Windows path.' },
  })
  check('提交部分成功验证', response.status === 201 && response.data.verification?.result === 'partial', response.data)
  const partialVerificationId = response.data.verification?.id
  response = await admin.request(`/api/verifications/${partialVerificationId}/review`, {
    method: 'POST', csrf: true, body: { action: 'confirm' },
  })
  check('平台确认部分成功', response.status === 200, response.data)
  const partialSolutionState = (await guest.request(`/api/solutions/${partialSolution.id}`)).data.solution
  check('部分成功不会让方案变为 verified', partialSolutionState?.status === 'testing', partialSolutionState?.status)

  console.log('\n[9] 数据库约束与审计')
  sqlFails('方案正文长度受数据库 CHECK 约束',
    `INSERT INTO solutions (id, problem_id, author_id, body) VALUES ('${randomUUID()}','${otherProblem.id}','${solverAUser.id}','short')`, 'CHECK')
  sqlFails('重复投票被 UNIQUE 约束拒绝',
    `INSERT INTO votes (id, user_id, target_type, target_id, value) VALUES ('${randomUUID()}','${solverAUser.id}','solution','${solutionB.id}',1)`, 'UNIQUE')
  sqlFails('重复验证被 UNIQUE 约束拒绝',
    `INSERT INTO verification_records (id, solution_id, verifier_id, result, notes) VALUES ('${randomUUID()}','${solutionB.id}','${verifierUser.id}','passed','duplicate')`, 'UNIQUE')
  sqlFails('数据库禁止方案作者自验',
    `INSERT INTO verification_records (id, solution_id, verifier_id, result, notes) VALUES ('${randomUUID()}','${solutionC.id}','${solverAUser.id}','passed','self')`, 'cannot verify their own solution')
  sqlFails('审计日志不可修改',
    `UPDATE audit_logs SET action='tampered' WHERE target_id='${solutionB.id}'`, 'immutable')

  const auditRows = sql(`SELECT action, COUNT(*) AS n FROM audit_logs WHERE target_id IN ('${solutionB.id}','${verificationId}') GROUP BY action`)
  const actions = Object.fromEntries(auditRows.map((row) => [row.action, Number(row.n)]))
  check('提交方案写入审计事件', Number(actions['solution.created'] ?? 0) >= 1, actions)
  check('采纳方案写入审计事件', Number(actions['solution.accepted'] ?? 0) >= 1, actions)
  check('提交验证写入审计事件', Number(actions['solution.verification_submitted'] ?? 0) >= 1, actions)
  check('平台审核写入审计事件', Number(actions['solution.verification_reviewed'] ?? 0) >= 1, actions)

  const reputationRows = sql(`SELECT reputation FROM users WHERE id IN ('${solverAUser.id}','${solverBUser.id}','${verifierUser.id}')`)
  check('本阶段未写入积分变更（规则待产品确认）',
    reputationRows.every((row) => Number(row.reputation) === 0), reputationRows)
  const reputationLogs = sql(`SELECT COUNT(*) AS n FROM reputation_logs WHERE target_id IN ('${solutionB.id}','${verificationId}')`)
  check('未产生积分日志记录', Number(reputationLogs[0]?.n) === 0, reputationLogs)

  console.log('\n[10] XSS、软删除与深层链接')
  const xssTitle = `<script>alert('${run}')</script> solution`
  const xssBody = `<img src=x onerror="alert(1)"> raw body ${token} with enough length.`
  response = await solverB.request(`/api/problems/${otherProblem.id}/solutions`, {
    method: 'POST', csrf: true, body: solutionBody({ title: xssTitle, content: xssBody, steps: [] }),
  })
  check('含 HTML 标签的方案可以提交', response.status === 201, response.data)
  const xssSolutionId = response.data.solution?.id
  response = await guest.request(`/api/solutions/${xssSolutionId}`)
  check('方案标题原样返回，不做 HTML 解释', response.data.solution?.title === xssTitle, response.data.solution?.title)
  check('方案正文原样返回，不做 HTML 解释', response.data.solution?.body === xssBody, response.data.solution?.body)

  const deletedProblem = await createProblem(author, { title: `[${token}] Problem to delete with solutions` })
  const deletedProblemSolution = await createSolution(solverB, deletedProblem.id, {
    title: `[${token}] Solution under a deleted problem`,
    content: 'This solution must become inaccessible when its problem is soft deleted.',
  })
  response = await author.request(`/api/problems/${deletedProblem.id}`, { method: 'DELETE', csrf: true })
  check('问题作者软删除问题', response.status === 200, response.data)
  response = await guest.request(`/api/problems/${deletedProblem.id}/solutions`)
  check('已删除问题的方案列表返回 404', response.status === 404, response.data)
  response = await guest.request(`/api/solutions/${deletedProblemSolution.id}`)
  check('已删除问题下的方案详情返回 404', response.status === 404, response.data)

  for (const deepLink of ['/solutions/' + solutionB.id, '/problems/' + problemId]) {
    const page = await fetch(`${BASE}${deepLink}`, { headers: { Accept: 'text/html' } })
    check(`SPA 深层链接可直接访问：${deepLink}`, page.status === 200, page.status)
    await page.body?.cancel()
  }
}

try {
  await main()
} catch (error) {
  failed++
  console.error(`\n❌ 测试执行中断：${error?.stack ?? error}`)
}
console.log('\n========================================')
console.log(`解决方案系统集成测试结果：${passed} 通过，${failed} 失败`)
console.log('========================================')
process.exit(failed ? 1 : 0)
