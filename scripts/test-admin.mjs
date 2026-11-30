/**
 * SOLVE ONE — 阶段九/十：管理后台、内容治理、分类标签、上传、SEO 集成测试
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

  cookie(name) { return this.cookies.get(name) }

  async request(pathname, { method = 'GET', body, csrf = false, raw = false } = {}) {
    const headers = {
      'CF-Connecting-IP': this.ip,
      ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
      ...(this.cookies.size ? { Cookie: [...this.cookies].map(([key, value]) => `${key}=${value}`).join('; ') } : {}),
    }
    if (csrf) headers['X-CSRF-Token'] = this.cookie('solve_one_csrf') ?? ''
    let response
    for (let attempt = 0; ; attempt++) {
      try {
        response = await fetch(`${BASE}${pathname}`, {
          method,
          headers,
          body: body === undefined ? undefined : (raw ? body : JSON.stringify(body)),
        })
        break
      } catch (error) {
        // 本地 D1 文件写入可能触发开发服务器短暂重启，网络级失败时重试。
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
    body: {
      username,
      email: `${username}@example.com`,
      password: 'Admin-Password-123',
      displayName: `${prefix} Admin Tester`,
      turnstileToken: TURNSTILE,
    },
  })
  if (response.status !== 201) throw new Error(`registration failed for ${prefix}: ${JSON.stringify(response.data)}`)
  return response.data.user
}

async function main() {
  await waitForServer()

  const admin = new Client()
  const moderator = new Client()
  const author = new Client()
  const reporter = new Client()
  const guest = new Client()

  const adminUser = await register(admin, 'aa')
  const moderatorUser = await register(moderator, 'ab')
  const authorUser = await register(author, 'ac')
  const reporterUser = await register(reporter, 'ad')
  sql(`UPDATE users SET role='admin' WHERE id='${adminUser.id}'`)
  sql(`UPDATE users SET role='moderator' WHERE id='${moderatorUser.id}'`)

  const problemResponse = await author.request('/api/problems', {
    method: 'POST', csrf: true,
    body: {
      title: `[${run}] Admin moderation target`,
      content: 'This problem is used to test moderation, reports, tags and sitemap generation.',
      category_id: 'cat-technology',
      tags: ['tag-cloudflare'],
      language: 'en',
    },
  })
  check('准备问题成功', problemResponse.status === 201, problemResponse.data)
  const problemId = problemResponse.data.problem.id

  console.log('\n[1] 管理后台权限与统计')
  let response = await admin.request('/api/admin/dashboard')
  check('管理员可访问仪表盘', response.status === 200, response.data)
  check('统计数据使用真实数据库', response.data.users.total >= 4 && response.data.problems.total >= 1, response.data.users)
  check('仪表盘包含趋势与验证统计', Array.isArray(response.data.trend) && response.data.verifications.total >= 0, response.data.trend)
  response = await moderator.request('/api/admin/dashboard')
  check('版主可访问仪表盘', response.status === 200, response.data)
  response = await author.request('/api/admin/dashboard')
  check('普通用户访问仪表盘被拒绝（403）', response.status === 403, response.data)
  response = await guest.request('/api/admin/dashboard')
  check('未登录访问仪表盘被拒绝（401）', response.status === 401, response.data)

  console.log('\n[2] 用户管理')
  response = await admin.request(`/api/admin/users?q=${encodeURIComponent('ac' + run)}`)
  check('用户搜索返回真实用户', response.status === 200 && response.data.items.some((item) => item.id === authorUser.id), response.data)
  response = await admin.request(`/api/admin/users/${authorUser.id}/role`, {
    method: 'PATCH', csrf: true, body: { role: 'moderator' },
  })
  check('管理员分配角色成功', response.status === 200, response.data)
  response = await admin.request(`/api/admin/users/${authorUser.id}/role`, {
    method: 'PATCH', csrf: true, body: { role: 'user' },
  })
  check('管理员收回角色成功', response.status === 200, response.data)
  response = await admin.request(`/api/admin/users/${adminUser.id}/role`, {
    method: 'PATCH', csrf: true, body: { role: 'user' },
  })
  check('管理员不能修改自己的角色', response.status === 400, response.data)
  response = await admin.request(`/api/admin/users/${adminUser.id}/status`, {
    method: 'PATCH', csrf: true, body: { status: 'suspended' },
  })
  check('管理员不能暂停自己', response.status === 400, response.data)
  response = await admin.request(`/api/admin/users/${moderatorUser.id}/status`, {
    method: 'PATCH', csrf: true, body: { status: 'suspended', reason: 'Test suspension' },
  })
  check('管理员可暂停版主（非 admin）', response.status === 200, response.data)
  response = await admin.request(`/api/admin/users/${moderatorUser.id}/status`, {
    method: 'PATCH', csrf: true, body: { status: 'active' },
  })
  check('恢复版主账号成功', response.status === 200, response.data)
  response = await moderator.request('/api/auth/login', {
    method: 'POST',
    body: { turnstileToken: TURNSTILE, identifier: moderatorUser.username, password: 'Admin-Password-123' },
  })
  check('恢复后版主重新登录成功', response.status === 200, response.data)
  response = await author.request(`/api/admin/users/${reporterUser.id}/status`, {
    method: 'PATCH', csrf: true, body: { status: 'suspended' },
  })
  check('普通用户不能暂停他人（403）', response.status === 403, response.data)

  console.log('\n[3] 内容审核与通知')
  response = await moderator.request(`/api/admin/content?type=problem&q=${encodeURIComponent(run)}`)
  check('版主可查看内容列表', response.status === 200 && response.data.items.some((item) => item.id === problemId), response.data)
  response = await moderator.request(`/api/admin/content/problem/${problemId}/moderate`, {
    method: 'POST', csrf: true, body: { action: 'hide', reason: 'Contains test-only moderation content' },
  })
  check('隐藏问题成功', response.status === 200 && response.data.changed === true, response.data)
  response = await guest.request(`/api/problems/${problemId}`)
  check('隐藏后详情对公开用户不可见', response.status === 404, response.data)
  response = await author.request('/api/notifications')
  check('内容被处理作者收到通知', response.data.items.some((item) => item.type === 'content.moderated'), response.data.items)
  response = await moderator.request(`/api/admin/content?type=problem&state=hidden&q=${encodeURIComponent(run)}`)
  check('隐藏内容出现在 hidden 列表', response.data.items.some((item) => item.id === problemId), response.data.items)
  response = await moderator.request(`/api/admin/content/problem/${problemId}/moderate`, {
    method: 'POST', csrf: true, body: { action: 'restore', reason: 'Restore after review' },
  })
  check('恢复问题成功', response.status === 200 && response.data.changed === true, response.data)
  response = await guest.request(`/api/problems/${problemId}`)
  check('恢复后公开可见', response.status === 200, response.data)
  const moderationAudit = sql(`SELECT action FROM audit_logs WHERE target_id='${problemId}' AND action LIKE 'admin.content_%'`)
  check('审核操作写入审计日志', moderationAudit.length >= 2, moderationAudit)

  console.log('\n[4] 分类与标签管理')
  response = await admin.request('/api/admin/categories', {
    method: 'POST', csrf: true,
    body: { slug: `demo-${run}`, name: 'Demo Category', name_translations: { en: 'Demo', 'zh-CN': '示例' }, sort_order: 99 },
  })
  check('新增分类成功', response.status === 201, response.data)
  const categoryId = response.data.category.id
  response = await admin.request('/api/admin/categories', {
    method: 'POST', csrf: true, body: { slug: `demo-${run}`, name: 'Duplicate' },
  })
  check('重复分类 slug 被拒绝（409）', response.status === 409, response.data)
  response = await moderator.request('/api/admin/categories', {
    method: 'POST', csrf: true, body: { slug: `denied-${run}`, name: 'Denied' },
  })
  check('版主不能新增分类（403）', response.status === 403, response.data)
  response = await admin.request(`/api/admin/categories/${categoryId}`, {
    method: 'PATCH', csrf: true, body: { is_active: false },
  })
  check('停用分类成功', response.status === 200, response.data)
  response = await admin.request('/api/admin/categories')
  const demoCategory = response.data.items.find((item) => item.id === categoryId)
  check('分类列表反映启停状态', demoCategory?.isActive === false, demoCategory)

  response = await admin.request('/api/admin/tags', {
    method: 'POST', csrf: true, body: { slug: `merge-src-${run}`, name: 'Merge Source' },
  })
  const sourceTagId = response.data.tag.id
  response = await admin.request('/api/admin/tags', {
    method: 'POST', csrf: true, body: { slug: `merge-dst-${run}`, name: 'Merge Target' },
  })
  const targetTagId = response.data.tag.id
  sql(`INSERT OR IGNORE INTO problem_tags (problem_id, tag_id, created_at) VALUES ('${problemId}', '${sourceTagId}', '${new Date().toISOString()}')`)
  response = await admin.request('/api/admin/tags/merge', {
    method: 'POST', csrf: true, body: { source_id: sourceTagId, target_id: sourceTagId },
  })
  check('拒绝把标签合并到自身（400）', response.status === 400
    && ['SAME_TAG', 'VALIDATION_ERROR'].includes(response.data?.error?.code), response.data)
  const stillAttached = sql(`SELECT COUNT(*) AS n FROM problem_tags WHERE problem_id='${problemId}' AND tag_id='${sourceTagId}'`)
  check('自身合并被拒绝后关联未被删除', Number(stillAttached[0]?.n) === 1, stillAttached)
  response = await admin.request('/api/admin/tags/merge', {
    method: 'POST', csrf: true, body: { source_id: sourceTagId, target_id: targetTagId },
  })
  check('合并标签成功', response.status === 200, response.data)
  const moved = sql(`SELECT COUNT(*) AS n FROM problem_tags WHERE problem_id='${problemId}' AND tag_id='${targetTagId}'`)
  const leftover = sql(`SELECT COUNT(*) AS n FROM tags WHERE id='${sourceTagId}'`)
  check('合并后关联迁移到目标标签', Number(moved[0]?.n) === 1, moved)
  check('源标签已删除', Number(leftover[0]?.n) === 0, leftover)
  response = await admin.request('/api/admin/tags')
  const mergedTag = response.data.items.find((item) => item.id === targetTagId)
  check('标签使用数量真实统计', mergedTag?.usageCount >= 1, mergedTag)

  // 清理本测试创建的分类与标签，避免污染其他回归用例。
  sql(`DELETE FROM categories WHERE id='${categoryId}'`)
  sql(`DELETE FROM problem_tags WHERE tag_id IN ('${sourceTagId}','${targetTagId}')`)
  sql(`DELETE FROM tags WHERE id IN ('${sourceTagId}','${targetTagId}')`)

  console.log('\n[5] 举报处理与注销申请')
  response = await reporter.request('/api/reports', {
    method: 'POST', csrf: true,
    body: { target_type: 'problem', target_id: problemId, reason: 'off_topic', details: 'Admin flow test.' },
  })
  check('准备举报成功', response.status === 201, response.data)
  const reportId = response.data.report.id
  response = await moderator.request(`/api/admin/reports/${reportId}`, {
    method: 'PATCH', csrf: true, body: { action: 'dismiss', note: 'No violation found.' },
  })
  check('版主驳回举报成功', response.status === 200 && response.data.report.status === 'dismissed', response.data)
  const reportAudit = sql(`SELECT action FROM audit_logs WHERE target_id='${problemId}' AND action='report.dismissed'`)
  check('举报处理写入审计', reportAudit.length >= 1, reportAudit)

  response = await reporter.request('/api/me/deletion-request', {
    method: 'POST', csrf: true, body: { password: 'Admin-Password-123', reason: 'Test deletion', turnstileToken: TURNSTILE },
  })
  check('准备注销申请成功', response.status === 201, response.data)
  response = await admin.request('/api/admin/deletion-requests?status=pending')
  const requestRow = response.data.items.find((item) => item.userId === reporterUser.id)
  check('管理员可查看注销申请', Boolean(requestRow), response.data.items)
  response = await admin.request(`/api/admin/deletion-requests/${requestRow.id}/complete`, {
    method: 'POST', csrf: true, body: { note: 'Processed in integration test' },
  })
  check('管理员完成注销申请', response.status === 200, response.data)
  response = await guest.request(`/api/users/${reporterUser.username}`)
  check('注销后公开主页不可见', response.status === 404, response.data)
  response = await new Client().request('/api/auth/login', {
    method: 'POST',
    body: { turnstileToken: TURNSTILE, identifier: reporterUser.username, password: 'Admin-Password-123' },
  })
  check('注销后不能登录', response.status === 401, response.data)

  console.log('\n[6] 未启用 R2 时的上传降级')
  const form = new FormData()
  form.set('kind', 'avatar')
  form.set('file', new Blob(['fake-image-bytes'], { type: 'image/png' }), 'avatar.png')
  response = await author.request('/api/uploads', { method: 'POST', csrf: true, body: form, raw: true })
  check('未配置 STORAGE 时上传返回 503', response.status === 503
    && response.data?.error?.code === 'UPLOADS_DISABLED', response.data)
  response = await author.request('/api/uploads/00000000-0000-4000-8000-000000000000', {
    method: 'DELETE', csrf: true,
  })
  check('未配置 STORAGE 时删除返回 503', response.status === 503
    && response.data?.error?.code === 'UPLOADS_DISABLED', response.data)
  response = await guest.request('/api/uploads/00000000-0000-4000-8000-000000000000/file')
  check('未配置 STORAGE 时文件读取返回 503', response.status === 503
    && response.data?.error?.code === 'UPLOADS_DISABLED', response.data)
  response = await author.request('/api/me/profile')
  check('未启用上传时用户头像为空', response.data.profile.avatarUrl === null, response.data.profile.avatarUrl)
  const uploadRows = sql(`SELECT COUNT(*) AS n FROM uploads WHERE owner_id='${authorUser.id}'`)
  check('未启用上传时不写入新的上传记录', Number(uploadRows[0]?.n) === 0, uploadRows)

  console.log('\n[7] 运行配置与 SEO')
  response = await guest.request('/api/config')
  check('公开配置可访问', response.status === 200, response.data)
  check('配置包含功能开关', typeof response.data.features?.ai === 'boolean' && typeof response.data.features?.email === 'boolean', response.data.features)
  check('未配置 R2 时公开配置关闭 uploads', response.data.features?.uploads === false, response.data.features)
  check('配置不泄露任何密钥', !JSON.stringify(response.data).includes('SESSION_SECRET') && !JSON.stringify(response.data).includes('AI_API_KEY'), response.data)
  response = await guest.request('/robots.txt')
  check('robots.txt 禁止管理页面索引', response.status === 200 && String(response.data).includes('Disallow: /admin'), response.data)
  response = await guest.request('/sitemap.xml')
  check('sitemap.xml 返回问题链接', response.status === 200 && String(response.data).includes(`/problems/${problemId}`), String(response.data).slice(0, 200))
  response = await guest.request('/api/unknown-endpoint')
  check('未知 API 返回 404', response.status === 404, response.data)
  response = await guest.request('/api')
  check('API 索引声明阶段 10', response.status === 200 && response.data.stage === 10, response.data)
}

try {
  await main()
} catch (error) {
  failed++
  console.error(`\n❌ 测试执行中断：${error?.stack ?? error}`)
}
console.log('\n========================================')
console.log(`管理后台与运营集成测试结果：${passed} 通过，${failed} 失败`)
console.log('========================================')
process.exit(failed ? 1 : 0)
