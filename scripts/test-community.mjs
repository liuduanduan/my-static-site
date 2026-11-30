/**
 * SOLVE ONE — 阶段六/七：用户中心、贡献、通知、举报、收藏集成测试
 * 真实访问 Vite + Workers + 本地 D1，不使用 mock。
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
    console.log(`  ❌ ${name}${detail ? `\n     ${typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 500)}` : ''}`)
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

  cookie(name) { return this.cookies.get(name) }

  authBody(extra = {}) { return { turnstileToken: TURNSTILE, ...extra } }

  async request(pathname, { method = 'GET', body, csrf = false, headers = {}, raw = false } = {}) {
    const requestHeaders = {
      'CF-Connecting-IP': this.ip,
      ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
      ...(this.cookies.size ? { Cookie: [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; ') } : {}),
      ...headers,
    }
    if (csrf) requestHeaders['X-CSRF-Token'] = this.cookie('solve_one_csrf') ?? ''
    const response = await fetch(`${BASE}${pathname}`, {
      method,
      headers: requestHeaders,
      body: body === undefined ? undefined : (raw ? body : JSON.stringify(body)),
    })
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
      password: 'Community-Password-123',
      displayName: `${prefix} Tester`,
    }),
  })
  if (response.status !== 201) throw new Error(`registration failed for ${prefix}: ${JSON.stringify(response.data)}`)
  return response.data.user
}

async function login(client, identifier) {
  return client.request('/api/auth/login', {
    method: 'POST',
    body: client.authBody({ identifier, password: 'Community-Password-123' }),
  })
}

async function main() {
  await waitForServer()

  const author = new Client()
  const solver = new Client()
  const other = new Client()
  const admin = new Client()
  const guest = new Client()

  const authorUser = await register(author, 'ca')
  const solverUser = await register(solver, 'cb')
  const otherUser = await register(other, 'cc')
  const adminUser = await register(admin, 'cd')
  sql(`UPDATE users SET role='admin' WHERE id='${adminUser.id}'`)

  console.log(`\n[0] 准备数据（run=${run}）`)
  const problemResponse = await author.request('/api/problems', {
    method: 'POST', csrf: true,
    body: {
      title: `[${run}] Community flows for user center`,
      content: 'This problem exists to exercise comments, notifications, reports and bookmarks.',
      category_id: 'cat-technology',
      tags: ['tag-cloudflare'],
      language: 'en',
    },
  })
  check('创建问题成功', problemResponse.status === 201, problemResponse.data)
  const problemId = problemResponse.data.problem.id

  const solutionResponse = await solver.request(`/api/problems/${problemId}/solutions`, {
    method: 'POST', csrf: true,
    body: {
      title: `[${run}] Community solution`,
      content: 'Apply the documented steps and verify the observed result before reporting back.',
      steps: ['Prepare', 'Apply', 'Verify'],
      language: 'en',
    },
  })
  check('创建方案成功', solutionResponse.status === 201, solutionResponse.data)
  const solutionId = solutionResponse.data.solution.id

  console.log('\n[1] 用户公开主页与隐私')
  let response = await guest.request(`/api/users/${authorUser.username}`)
  check('公开主页可访问', response.status === 200, response.data)
  check('主页返回贡献统计', response.data.profile?.stats?.problems >= 1, response.data.profile?.stats)
  check('主页不泄露邮箱', !('email' in response.data.profile), response.data.profile)
  check('主页不泄露密码哈希', !('passwordHash' in response.data.profile), response.data.profile)
  check('主页列出公开问题', response.data.profile.problems.some((item) => item.id === problemId), response.data.profile.problems)

  response = await guest.request('/api/users/nonexistentuserxyz')
  check('不存在用户返回 404', response.status === 404, response.data)

  response = await guest.request('/api/does-not-exist')
  check('未知 API 返回统一错误结构', response.status === 404 && response.data?.error?.code === 'NOT_FOUND', response.data)
  response = await guest.request('/api/home')
  check('首页聚合接口返回真实计数', response.status === 200
    && Number(response.data.stats?.totalProblems) >= 1
    && Array.isArray(response.data.trending)
    && Array.isArray(response.data.latestSolutions), response.data?.stats)

  console.log('\n[2] 个人资料编辑与可见性')
  response = await author.request('/api/me/profile', {
    method: 'PATCH', csrf: true,
    body: { display_name: 'Updated Author', bio: 'I care about reproducible problems.', location: 'Shanghai' },
  })
  check('编辑个人资料成功', response.status === 200 && response.data.user.displayName === 'Updated Author', response.data)

  response = await author.request('/api/me/profile', {
    method: 'PATCH', csrf: true,
    body: { username: solverUser.username },
  })
  check('重复用户名被拒绝（409）', response.status === 409 && response.data?.error?.code === 'USERNAME_TAKEN', response.data)

  response = await author.request('/api/me/profile', {
    method: 'PATCH', csrf: true,
    body: { visibility: { problems: false, contributions: true } },
  })
  check('更新资料可见性成功', response.status === 200, response.data)
  response = await guest.request(`/api/users/${authorUser.username}`)
  check('隐藏问题后主页不展示问题', response.data.profile?.problems?.length === 0, response.data.profile?.problems)
  check('贡献统计仍按设置展示', response.data.profile?.contributions !== null, response.data.profile?.contributions)

  response = await author.request('/api/me/profile', { method: 'PATCH', csrf: true, body: { visibility: { problems: true } } })
  check('恢复问题可见性', response.status === 200, response.data)

  response = await author.request('/api/me/profile', { method: 'PATCH', csrf: true, body: { visibility: { contributions: false } } })
  check('关闭贡献可见性成功', response.status === 200, response.data)
  response = await guest.request(`/api/users/${authorUser.username}`)
  check('隐藏贡献后统计不返回', response.data.profile?.stats === null, response.data.profile?.stats)
  check('隐藏贡献后声望不返回', response.data.profile?.reputation === null, response.data.profile?.reputation)
  response = await guest.request('/api/contributions/leaderboard?period=all')
  check('隐藏贡献者不出现在排行榜', !response.data.items.some((item) => item.user.username === authorUser.username), response.data.items)
  response = await author.request('/api/me/profile', { method: 'PATCH', csrf: true, body: { visibility: { contributions: true } } })
  check('恢复贡献可见性', response.status === 200, response.data)

  console.log('\n[3] 贡献体系基于真实事件')
  response = await author.request('/api/me/contributions')
  check('作者贡献含发布问题事件', response.data.summary?.counts?.['problem.created'] >= 1, response.data)
  response = await solver.request('/api/me/contributions')
  check('方案作者贡献含提交方案事件', response.data.summary?.counts?.['solution.created'] >= 1, response.data)
  check('未启用积分策略时积分为 0', response.data.summary?.reputation === 0, response.data.summary)
  response = await solver.request('/api/me/contributions/events')
  check('贡献事件分页返回', response.status === 200 && Array.isArray(response.data.items), response.data)
  check('默认未启用积分发放', response.data.pointsEnabled === false, response.data.pointsEnabled)

  response = await guest.request('/api/contributions/leaderboard?period=30d&limit=50')
  check('贡献排行榜公开可访问', response.status === 200 && response.data.items.length >= 2, response.data)
  check('排行榜条目均来自真实贡献事件', response.data.items.length >= 1
    && response.data.items.every((item) => item.total >= 1 && Boolean(item.user?.username)), response.data.items)

  const reputation = sql(`SELECT reputation FROM users WHERE id IN ('${authorUser.id}','${solverUser.id}')`)
  check('未启用时数据库声望不变', reputation.every((row) => Number(row.reputation) === 0), reputation)
  const eventRows = sql(`SELECT event_type FROM contribution_events WHERE user_id='${authorUser.id}'`)
  check('贡献事件真实落库且唯一', eventRows.filter((row) => row.event_type === 'problem.created').length === 1, eventRows)

  console.log('\n[4] 通知系统')
  response = await author.request('/api/notifications/count')
  check('作者收到方案提交通知', response.data.unread >= 1, response.data)
  response = await author.request('/api/notifications')
  const solutionNotice = response.data.items.find((item) => item.type === 'problem.solution_created')
  check('通知包含方案提交类型', Boolean(solutionNotice), response.data.items)
  check('通知可跳转到方案', solutionNotice?.targetType === 'solution' && solutionNotice?.targetId === solutionId, solutionNotice)
  response = await author.request(`/api/notifications/${solutionNotice.id}/read`, { method: 'POST', csrf: true })
  check('单条标记已读成功', response.status === 200, response.data)
  response = await solver.request('/api/notifications/read-all', { method: 'POST', csrf: true })
  check('全部标记已读成功', response.status === 200, response.data)
  response = await solver.request('/api/notifications/count')
  check('已读后未读数为 0', response.data.unread === 0, response.data)

  console.log('\n[5] 问题与方案评论、回复、软删除与通知')
  response = await solver.request(`/api/problems/${problemId}/comments`, {
    method: 'POST', csrf: true, body: { content: 'This is a useful problem statement.', language: 'en' },
  })
  check('登录用户可评论问题', response.status === 201, response.data)
  const problemCommentId = response.data.comment?.id
  check('评论返回作者公开信息', response.data.comment?.author?.username === solverUser.username, response.data.comment)

  response = await author.request('/api/notifications')
  check('问题作者收到评论通知', response.data.items.some((item) => item.type === 'problem.comment_created'), response.data.items)

  response = await author.request(`/api/problems/${problemId}/comments`, {
    method: 'POST', csrf: true,
    body: { content: 'Thanks, I added more context.', language: 'en', parent_id: problemCommentId },
  })
  check('回复评论成功', response.status === 201 && response.data.comment?.parentId === problemCommentId, response.data)
  response = await solver.request('/api/notifications')
  check('被回复者收到回复通知', response.data.items.some((item) => item.type === 'comment.reply'), response.data.items)

  response = await guest.request(`/api/problems/${problemId}/comments`)
  check('问题评论公开可读', response.status === 200 && response.data.items.length >= 2, response.data)
  response = await other.request(`/api/comments/${problemCommentId}`, { method: 'DELETE', csrf: true })
  check('非作者不能删除评论（403）', response.status === 403, response.data)
  response = await solver.request(`/api/comments/${problemCommentId}`, { method: 'DELETE', csrf: true })
  check('评论作者可软删除评论', response.status === 200, response.data)
  response = await guest.request(`/api/problems/${problemId}/comments`)
  check('软删除评论不出现在列表', !response.data.items.some((item) => item.id === problemCommentId), response.data.items)

  response = await other.request(`/api/solutions/${solutionId}/comments`, {
    method: 'POST', csrf: true, body: { content: 'The steps worked on my machine.', language: 'en' },
  })
  check('登录用户可评论方案', response.status === 201, response.data)
  response = await solver.request('/api/notifications')
  check('方案作者收到评论通知', response.data.items.some((item) => item.type === 'solution.comment_created'), response.data.items)

  console.log('\n[6] 举报系统')
  response = await other.request('/api/reports', {
    method: 'POST', csrf: true,
    body: { target_type: 'problem', target_id: problemId, reason: 'spam', details: 'Duplicate content test.' },
  })
  check('举报问题成功', response.status === 201, response.data)
  const reportId = response.data.report?.id
  response = await other.request('/api/reports', {
    method: 'POST', csrf: true,
    body: { target_type: 'problem', target_id: problemId, reason: 'spam' },
  })
  check('重复待处理举报被拒绝（409）', response.status === 409 && response.data?.error?.code === 'REPORT_EXISTS', response.data)

  response = await other.request('/api/reports', {
    method: 'POST', csrf: true,
    body: { target_type: 'user', target_id: otherUser.id, reason: 'other' },
  })
  check('禁止举报自己（400）', response.status === 400, response.data)

  response = await other.request('/api/admin/reports')
  check('普通用户不能访问举报管理（403）', response.status === 403, response.data)
  response = await admin.request('/api/admin/reports?status=pending')
  check('管理员可查看待处理举报', response.status === 200 && response.data.items.some((item) => item.id === reportId), response.data)
  response = await admin.request(`/api/admin/reports/${reportId}`, {
    method: 'PATCH', csrf: true, body: { action: 'resolve', note: 'Reviewed and handled.' },
  })
  check('管理员处理举报成功', response.status === 200 && response.data.report?.status === 'resolved', response.data)
  response = await other.request('/api/notifications')
  check('举报人收到处理通知', response.data.items.some((item) => item.type === 'report.resolved'), response.data.items)
  response = await other.request('/api/reports/mine')
  check('我的举报列表包含处理结果', response.data.items.some((item) => item.id === reportId && item.status === 'resolved'), response.data.items)

  console.log('\n[7] 收藏')
  response = await other.request(`/api/bookmarks/problems/${problemId}`, { method: 'POST', csrf: true })
  check('收藏问题成功', response.status === 200 && response.data.bookmarked === true, response.data)
  response = await other.request('/api/bookmarks/problems')
  check('收藏列表包含问题', response.data.items.some((item) => item.id === problemId), response.data.items)
  response = await other.request(`/api/bookmarks/problems/${problemId}`, { method: 'POST', csrf: true })
  check('再次点击取消收藏', response.status === 200 && response.data.bookmarked === false, response.data)
  response = await other.request(`/api/bookmarks/solutions/${solutionId}`, { method: 'POST', csrf: true })
  check('收藏方案成功', response.status === 200 && response.data.bookmarked === true, response.data)
  response = await other.request('/api/bookmarks/solutions')
  check('方案收藏列表包含方案', response.data.items.some((item) => item.id === solutionId), response.data.items)

  console.log('\n[8] 账户安全：密码、会话、注销申请与暂停')
  const secondSession = new Client()
  response = await login(secondSession, solverUser.username)
  check('第二设备登录成功', response.status === 200, response.data)
  response = await solver.request('/api/me/password', {
    method: 'POST', csrf: true, body: { current_password: 'wrong-password', new_password: 'New-Community-Password-456' },
  })
  check('错误当前密码被拒绝（403）', response.status === 403, response.data)
  response = await solver.request('/api/me/password', {
    method: 'POST', csrf: true, body: { current_password: 'Community-Password-123', new_password: 'New-Community-Password-456' },
  })
  check('修改密码成功', response.status === 200, response.data)
  response = await secondSession.request('/api/auth/me')
  check('修改密码后其他设备会话失效', response.status === 401, response.data)
  response = await login(secondSession, solverUser.username)
  check('旧密码不能登录', response.status === 401, response.data)

  const freshClient = new Client()
  response = await freshClient.request('/api/auth/login', {
    method: 'POST',
    body: { turnstileToken: TURNSTILE, identifier: solverUser.username, password: 'New-Community-Password-456' },
  })
  check('新密码可以登录', response.status === 200, response.data)

  response = await solver.request('/api/me/deletion-request', {
    method: 'POST', csrf: true,
    body: { password: 'wrong', reason: 'test', turnstileToken: TURNSTILE },
  })
  check('注销申请需正确密码（403）', response.status === 403, response.data)
  response = await solver.request('/api/me/deletion-request', {
    method: 'POST', csrf: true,
    body: { password: 'New-Community-Password-456', reason: 'Integration test', turnstileToken: TURNSTILE },
  })
  check('注销申请创建成功', response.status === 201, response.data)
  response = await solver.request('/api/me/deletion-request', {
    method: 'POST', csrf: true,
    body: { password: 'New-Community-Password-456', turnstileToken: TURNSTILE },
  })
  check('重复注销申请被拒绝（409）', response.status === 409, response.data)
  response = await solver.request('/api/me/deletion-request', { method: 'DELETE', csrf: true })
  check('取消注销申请成功', response.status === 200, response.data)

  response = await admin.request(`/api/admin/users/${solverUser.id}/status`, {
    method: 'PATCH', csrf: true, body: { status: 'suspended', reason: 'Policy violation' },
  })
  check('管理员暂停用户成功', response.status === 200, response.data)
  response = await new Client().request('/api/auth/login', {
    method: 'POST',
    body: { turnstileToken: TURNSTILE, identifier: solverUser.username, password: 'New-Community-Password-456' },
  })
  check('暂停用户不能登录（403）', response.status === 403 && response.data?.error?.code === 'ACCOUNT_SUSPENDED', response.data)
  response = await solver.request('/api/auth/me')
  check('暂停用户现有会话立即失效', response.status === 401, response.data)
  response = await guest.request(`/api/users/${solverUser.username}`)
  check('暂停用户公开主页不可见', response.status === 404, response.data)

  response = await admin.request(`/api/admin/users/${solverUser.id}/status`, {
    method: 'PATCH', csrf: true, body: { status: 'active' },
  })
  check('管理员恢复用户成功', response.status === 200, response.data)
  response = await login(new Client(), solverUser.username)
  check('恢复后旧密码已不可用', response.status === 401, response.data)
  response = await new Client().request('/api/auth/login', {
    method: 'POST',
    body: { turnstileToken: TURNSTILE, identifier: solverUser.username, password: 'New-Community-Password-456' },
  })
  check('恢复后可以重新登录', response.status === 200, response.data)

  console.log('\n[9] 审计与数据库约束')
  const audits = sql(`SELECT action FROM audit_logs WHERE actor_id='${authorUser.id}' OR actor_id='${solverUser.id}'`)
  const actions = new Set(audits.map((row) => row.action))
  check('资料修改写入审计', actions.has('user.profile_updated'), [...actions])
  check('密码修改写入审计', actions.has('user.password_changed'), [...actions])
  check('注销申请写入审计', actions.has('user.deletion_requested'), [...actions])
  check('通知未读索引可查询', sql(`SELECT COUNT(*) AS n FROM notifications WHERE user_id='${authorUser.id}' AND read_at IS NULL`).length === 1)
}

try {
  await main()
} catch (error) {
  failed++
  console.error(`\n❌ 测试执行中断：${error?.stack ?? error}`)
}
console.log('\n========================================')
console.log(`社区与用户中心集成测试结果：${passed} 通过，${failed} 失败`)
console.log('========================================')
process.exit(failed ? 1 : 0)
