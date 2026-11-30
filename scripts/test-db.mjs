/**
 * SOLVE ONE — 本地 D1 数据库约束集成测试
 *
 * 真实执行：通过 wrangler d1 execute --local 对本地 SQLite 逐条执行 SQL，
 * 断言成功/失败与查询结果。任何一步不符即进程退出码 1。
 *
 * 运行：node scripts/test-db.mjs
 * 前提：npx wrangler d1 migrations apply solve-one-db --local 已执行
 */

import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

// 直接以 node 执行 wrangler 的 JS 入口，避免 Windows 上 spawn *.cmd 的 EINVAL 限制
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const WRANGLER = path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
const DB = 'solve-one-db'
const runId = randomUUID()
const userOneId = `test-u1-${runId}`
const userTwoId = `test-u2-${runId}`
const usernameOne = `tester1_${runId.replaceAll('-', '')}`
const emailOne = `tester1-${runId}@test.dev`
const reputationLogOneId = randomUUID()
const reputationLogTwoId = randomUUID()

let passed = 0
let failed = 0
const failures = []

function rawExecute(sql) {
  return execFileSync(
    process.execPath,
    [WRANGLER, 'd1', 'execute', DB, '--local', '--json', '--command', sql],
    { encoding: 'utf8', cwd: ROOT, maxBuffer: 16 * 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] },
  )
}

/** 执行 SQL，返回 { ok, results, error } */
function execute(sql) {
  try {
    const out = rawExecute(sql)
    const parsed = JSON.parse(out)
    const first = Array.isArray(parsed) ? parsed[0] : parsed
    return { ok: true, results: first?.results ?? [], error: null }
  } catch (e) {
    const msg = `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message ?? ''}`
    return { ok: false, results: [], error: msg }
  }
}

function expectOk(name, sql) {
  const r = execute(sql)
  if (r.ok) {
    passed++
    console.log(`  ✅ ${name}`)
    return r.results
  }
  failed++
  failures.push({ name, expected: 'success', error: r.error })
  console.log(`  ❌ ${name}\n     预期成功但失败: ${firstLine(r.error)}`)
  return []
}

function expectFail(name, sql, messageIncludes) {
  const r = execute(sql)
  if (r.ok) {
    failed++
    failures.push({ name, expected: 'failure', error: 'statement unexpectedly succeeded' })
    console.log(`  ❌ ${name}\n     预期被拒绝但执行成功`)
    return
  }
  if (messageIncludes && !r.error.toLowerCase().includes(messageIncludes.toLowerCase())) {
    failed++
    failures.push({ name, expected: `error containing "${messageIncludes}"`, error: r.error })
    console.log(`  ❌ ${name}\n     被拒绝但错误信息不含 "${messageIncludes}"\n     实际: ${firstLine(r.error)}`)
    return
  }
  passed++
  console.log(`  ✅ ${name}`)
}

function expectValue(name, sql, predicate, describe) {
  const r = execute(sql)
  if (!r.ok) {
    failed++
    failures.push({ name, expected: describe, error: r.error })
    console.log(`  ❌ ${name}\n     查询失败: ${firstLine(r.error)}`)
    return
  }
  if (predicate(r.results)) {
    passed++
    console.log(`  ✅ ${name}`)
  } else {
    failed++
    failures.push({ name, expected: describe, error: JSON.stringify(r.results).slice(0, 400) })
    console.log(`  ❌ ${name}\n     期望 ${describe}\n     实际 ${JSON.stringify(r.results).slice(0, 300)}`)
  }
}

function firstLine(s) {
  return String(s).split('\n').find((l) => l.trim()) ?? ''
}

// ============================================================
console.log('\n[0] 清理历史测试数据（幂等）')
// ============================================================
const cleanupTables = [
  `DELETE FROM verification_records WHERE id LIKE 'test-%'`,
  `DELETE FROM comments WHERE id LIKE 'test-%'`,
  `DELETE FROM votes WHERE id LIKE 'test-%'`,
  `DELETE FROM bookmarks WHERE id LIKE 'test-%'`,
  `DELETE FROM notifications WHERE id LIKE 'test-%'`,
  `DELETE FROM translations WHERE id LIKE 'test-%'`,
  `DELETE FROM problem_tags WHERE problem_id LIKE 'test-%'`,
  `UPDATE problems SET accepted_solution_id = NULL WHERE id LIKE 'test-%'`,
  `DELETE FROM solutions WHERE id LIKE 'test-%'`,
  `DELETE FROM problems WHERE id LIKE 'test-%'`,
  `DELETE FROM sessions WHERE id LIKE 'test-%'`,
]
for (const sql of cleanupTables) execute(sql)
console.log('  done')

// ============================================================
console.log('\n[1] 15 张核心表存在')
// ============================================================
const coreTables = [
  'users', 'sessions', 'categories', 'tags', 'problems', 'problem_tags',
  'solutions', 'comments', 'votes', 'bookmarks', 'verification_records',
  'notifications', 'reports', 'reputation_logs', 'user_settings',
]
expectValue(
  '15 张核心表全部存在',
  `SELECT name FROM sqlite_master WHERE type='table' AND name IN (${coreTables.map((t) => `'${t}'`).join(',')})`,
  (rows) => rows.length === 15,
  '15 rows',
)
expectValue(
  '辅助表存在（audit_logs / translations / schema_meta）',
  `SELECT name FROM sqlite_master WHERE type='table' AND name IN ('audit_logs','translations','schema_meta')`,
  (rows) => rows.length === 3,
  '3 rows',
)

// ============================================================
console.log('\n[2] 测试用户与基础数据')
// ============================================================
expectOk('插入本次运行独立测试用户 userOneId', `INSERT INTO users (id, username, email, email_normalized, password_hash, display_name)
  VALUES ('${userOneId}','${usernameOne}','${emailOne}','${emailOne}','scrypt:test','Tester One')`)
expectOk('插入本次运行独立测试用户 userTwoId', `INSERT INTO users (id, username, email, email_normalized, password_hash, display_name)
  VALUES ('${userTwoId}','tester2_${runId.replaceAll('-', '')}','tester2-${runId}@test.dev','tester2-${runId}@test.dev','scrypt:test','Tester Two')`)
// 约束测试专用固定用户：由测试自行创建，不依赖 Migration 种子账号。
expectOk('准备验证者测试用户', `INSERT OR IGNORE INTO users (id, username, email, email_normalized, password_hash, display_name)
  VALUES ('user-seed-bob','seed_bob','seed-bob@test.local','seed-bob@test.local','scrypt:test','Seed Verifier')`)
expectOk('准备管理员测试用户', `INSERT OR IGNORE INTO users (id, username, email, email_normalized, password_hash, display_name, role)
  VALUES ('user-seed-admin','seed_admin','seed-admin@test.local','seed-admin@test.local','scrypt:test','Seed Admin','admin')`)
expectValue('user_settings 由触发器自动创建', `SELECT user_id, locale FROM user_settings WHERE user_id='${userOneId}'`,
  (rows) => rows.length === 1 && rows[0].locale === 'zh-CN', '1 row with default locale')
expectValue('seed 数据：4 个分类', `SELECT COUNT(*) AS n FROM categories WHERE slug IN ('technology','work','study','life')`, (rows) => rows[0].n === 4, '4')
expectValue('seed 数据：5 个标签', `SELECT COUNT(*) AS n FROM tags WHERE slug IN ('vue','cloudflare','remote-work','health','productivity')`, (rows) => rows[0].n === 5, '5')

// ============================================================
console.log('\n[3] 唯一约束 / 外键约束 / CHECK 约束')
// ============================================================
expectFail('重复 username 被拒绝', `INSERT INTO users (id, username, email, email_normalized, password_hash, display_name)
  VALUES ('test-u3-${runId}','${usernameOne}','other-${runId}@test.dev','other-${runId}@test.dev','x','Dup')`, 'UNIQUE')
expectFail('重复 email_normalized 被拒绝', `INSERT INTO users (id, username, email, email_normalized, password_hash, display_name)
  VALUES ('test-u3-${runId}','tester3_${runId}','${emailOne}','${emailOne}','x','Dup')`, 'UNIQUE')
expectFail('非法 role 被 CHECK 拒绝', `INSERT INTO users (id, username, email, email_normalized, password_hash, display_name, role)
  VALUES ('test-u3','tester3','t3@test.dev','t3@test.dev','x','X','superadmin')`, 'CHECK')
expectFail('非法问题状态被 CHECK 拒绝', `INSERT INTO problems (id, author_id, title, body, status)
  VALUES ('test-p-bad','${userOneId}','invalid status problem','body body body','done')`, 'CHECK')
expectFail('无效 author_id 被外键拒绝', `INSERT INTO problems (id, author_id, title, body)
  VALUES ('test-p-fk','no-such-user','foreign key check','body body body')`, 'FOREIGN KEY')
expectFail('无效会话 user_id 被外键拒绝', `INSERT INTO sessions (id, user_id, token_hash, csrf_token, expires_at)
  VALUES ('test-s-fk','no-such-user','hash','csrf','2099-01-01T00:00:00Z')`, 'FOREIGN KEY')

// ============================================================
console.log('\n[4] 问题 / 解决方案 关联与查询')
// ============================================================
expectOk('创建问题 test-p1', `INSERT INTO problems (id, author_id, category_id, title, body)
  VALUES ('test-p1','${userOneId}','cat-technology','How to test D1 constraints locally?','I want to verify all database constraints with real SQL.')`)
expectOk('创建问题 test-p2', `INSERT INTO problems (id, author_id, category_id, title, body)
  VALUES ('test-p2','${userOneId}','cat-technology','Second problem for cross checks','This problem is used for cross-problem constraint tests.')`)
expectOk('问题打标签', `INSERT INTO problem_tags (problem_id, tag_id) VALUES ('test-p1','tag-cloudflare')`)
expectOk('u2 给 p1 提交方案 test-s1', `INSERT INTO solutions (id, problem_id, author_id, body)
  VALUES ('test-s1','test-p1','${userTwoId}','Run wrangler d1 execute --local and assert every constraint.')`)
expectOk('u2 给 p2 提交方案 test-s2', `INSERT INTO solutions (id, problem_id, author_id, body)
  VALUES ('test-s2','test-p2','${userTwoId}','Solution that belongs to problem two, not problem one.')`)
expectValue('查询：p1 的方案列表', `SELECT id, status FROM solutions WHERE problem_id='test-p1'`,
  (rows) => rows.length === 1 && rows[0].id === 'test-s1' && rows[0].status === 'proposed', 'test-s1 proposed')
expectValue('查询：问题与作者 join', `SELECT p.title, u.username FROM problems p JOIN users u ON u.id=p.author_id WHERE p.id='test-p1'`,
  (rows) => rows[0]?.username === usernameOne, usernameOne)

// ============================================================
console.log('\n[5] 采纳约束：只能采纳属于该问题的方案')
// ============================================================
expectFail('采纳其他问题的方案被拒绝', `UPDATE problems SET accepted_solution_id='test-s2' WHERE id='test-p1'`,
  'accepted solution must belong')
expectOk('采纳本问题的方案成功', `UPDATE problems SET accepted_solution_id='test-s1', status='in_progress' WHERE id='test-p1'`)
expectFail('采纳后缺少平台确认验证时不能标记 solved', `UPDATE problems SET status='solved' WHERE id='test-p1'`,
  'verified by the platform')
expectFail('无采纳方案直接标记 solved 被拒绝', `UPDATE problems SET status='solved' WHERE id='test-p2'`,
  'without an accepted solution')

// ============================================================
console.log('\n[6] 点赞 / 收藏 防重复')
// ============================================================
expectOk('u1 点赞方案 test-s1', `INSERT INTO votes (id, user_id, target_type, target_id) VALUES ('test-v1','${userOneId}','solution','test-s1')`)
expectFail('u1 重复点赞同一方案被拒绝', `INSERT INTO votes (id, user_id, target_type, target_id) VALUES ('test-v2','${userOneId}','solution','test-s1')`, 'UNIQUE')
expectOk('u2 点赞同一方案（不同用户允许）', `INSERT INTO votes (id, user_id, target_type, target_id) VALUES ('test-v3','${userTwoId}','solution','test-s1')`)
expectOk('u1 收藏问题 test-p1', `INSERT INTO bookmarks (id, user_id, problem_id) VALUES ('test-b1','${userOneId}','test-p1')`)
expectFail('u1 重复收藏同一问题被拒绝', `INSERT INTO bookmarks (id, user_id, problem_id) VALUES ('test-b2','${userOneId}','test-p1')`, 'UNIQUE')

// ============================================================
console.log('\n[7] 评论约束：回复必须属于同一问题')
// ============================================================
expectOk('u2 在 p1 下评论', `INSERT INTO comments (id, problem_id, author_id, body)
  VALUES ('test-c1','test-p1','${userTwoId}','First comment on problem one')`)
expectOk('u1 回复该评论（同问题，允许）', `INSERT INTO comments (id, problem_id, author_id, parent_id, body)
  VALUES ('test-c2','test-p1','${userOneId}','test-c1','Reply within same problem')`)
expectFail('跨问题回复被拒绝', `INSERT INTO comments (id, problem_id, author_id, parent_id, body)
  VALUES ('test-c3','test-p2','${userOneId}','test-c1','Cross problem reply')`, 'same problem')
expectFail('评论关联其他问题的方案被拒绝', `INSERT INTO comments (id, problem_id, solution_id, author_id, body)
  VALUES ('test-c4','test-p1','test-s2','${userOneId}','Comment on wrong solution')`, 'same problem')

// ============================================================
console.log('\n[8] 验证约束：不能自证 / verified 需要依据')
// ============================================================
expectFail('方案作者验证自己的方案被拒绝', `INSERT INTO verification_records (id, solution_id, verifier_id, result)
  VALUES ('test-vr-self','test-s1','${userTwoId}','passed')`, 'cannot verify their own')
expectFail('问题作者验证自己问题下的方案被拒绝', `INSERT INTO verification_records (id, solution_id, verifier_id, result)
  VALUES ('test-vr-problem-author','test-s1','${userOneId}','passed')`, 'problem author cannot verify')
expectFail('无验证记录直接标记 verified 被拒绝', `UPDATE solutions SET status='verified' WHERE id='test-s1'`,
  'confirmed passed verification')
expectOk('独立用户提交平台确认的通过验证', `INSERT INTO verification_records (id, solution_id, verifier_id, result, notes, platform_status, reviewed_by, reviewed_at)
  VALUES ('test-vr1','test-s1','user-seed-bob','passed','Reproduced locally, all constraints hold.','confirmed','user-seed-admin',strftime('%Y-%m-%dT%H:%M:%fZ','now'))`)
expectFail('同一验证者重复验证被拒绝', `INSERT INTO verification_records (id, solution_id, verifier_id, result)
  VALUES ('test-vr2','test-s1','user-seed-bob','passed')`, 'UNIQUE')
expectOk('有平台确认通过验证后标记 verified 成功', `UPDATE solutions SET status='verified' WHERE id='test-s1'`)
expectValue('verified 状态确认', `SELECT status FROM solutions WHERE id='test-s1'`,
  (rows) => rows[0]?.status === 'verified', 'verified')
expectOk('被采纳方案获得平台确认通过验证后可标记 solved', `UPDATE problems SET status='solved' WHERE id='test-p1'`)
expectValue('solved 状态确认', `SELECT status FROM problems WHERE id='test-p1'`,
  (rows) => rows[0]?.status === 'solved', 'solved')

// ============================================================
console.log('\n[9] 积分守卫：不能直接改 / 日志自动累加 / 日志不可变')
// ============================================================
expectFail('直接 UPDATE users.reputation 被拒绝', `UPDATE users SET reputation = 999 WHERE id='${userOneId}'`,
  'reputation can only be changed via reputation_logs')
const initialReputation = Number(execute(`SELECT reputation FROM users WHERE id='${userOneId}'`).results[0]?.reputation ?? 0)
expectOk('写入 reputation_logs（+10）', `INSERT INTO reputation_logs (id, user_id, delta, reason)
  VALUES ('${reputationLogOneId}','${userOneId}',10,'solution.verified')`)
expectValue('users.reputation 自动累加 10', `SELECT reputation FROM users WHERE id='${userOneId}'`,
  (rows) => rows[0]?.reputation === initialReputation + 10, String(initialReputation + 10))
expectOk('再写入 reputation_logs（+5）', `INSERT INTO reputation_logs (id, user_id, delta, reason)
  VALUES ('${reputationLogTwoId}','${userOneId}',5,'problem.solved')`)
expectValue('users.reputation 再累加 5', `SELECT reputation FROM users WHERE id='${userOneId}'`,
  (rows) => rows[0]?.reputation === initialReputation + 15, String(initialReputation + 15))
expectFail('修改 reputation_logs 被拒绝', `UPDATE reputation_logs SET delta=1000 WHERE id='${reputationLogOneId}'`, 'immutable')
expectFail('删除 reputation_logs 被拒绝', `DELETE FROM reputation_logs WHERE id='${reputationLogOneId}'`, 'immutable')

// ============================================================
console.log('\n[10] 审计：角色变更 / audit_logs 不可变')
// ============================================================
expectOk('管理员修改用户角色（服务端行为）', `UPDATE users SET role='moderator' WHERE id='${userTwoId}'`)
expectValue('本次运行角色变更写入 audit_logs', `SELECT action, detail FROM audit_logs WHERE target_id='${userTwoId}' AND action='user.role_changed'`,
  (rows) => rows.length === 1 && rows[0].detail.includes('moderator'), '1 audit row with detail')
expectFail('修改 audit_logs 被拒绝', `UPDATE audit_logs SET action='hacked' WHERE target_id='${userTwoId}'`, 'immutable')
expectFail('删除 audit_logs 被拒绝', `DELETE FROM audit_logs WHERE target_id='${userTwoId}'`, 'immutable')

// ============================================================
console.log('\n[11] 软删除 / 分页 / 翻译关联')
// ============================================================
expectOk('软删除问题 test-p2', `UPDATE problems SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id='test-p2'`)
expectValue('软删除后部分索引可查未删除问题', `SELECT id FROM problems WHERE deleted_at IS NULL AND id LIKE 'test-%'`,
  (rows) => rows.length === 1 && rows[0].id === 'test-p1', 'only test-p1')
expectValue('分页查询 LIMIT/OFFSET 生效', `SELECT id FROM problems ORDER BY created_at DESC LIMIT 1 OFFSET 0`,
  (rows) => rows.length === 1, '1 row page')
expectOk('插入机器翻译记录（英文）', `INSERT INTO translations (id, target_type, target_id, field, source_locale, target_locale, content, is_machine, translator)
  VALUES ('test-tr1','problem','test-p1','title','zh-CN','en','How to test D1 constraints locally? (translated)',1,'workers-ai:m2m100')`)
expectFail('同目标同语言重复翻译被 UNIQUE 拒绝', `INSERT INTO translations (id, target_type, target_id, field, source_locale, target_locale, content)
  VALUES ('test-tr2','problem','test-p1','title','zh-CN','en','duplicate')`, 'UNIQUE')
expectValue('翻译不覆盖原文', `SELECT title FROM problems WHERE id='test-p1'`,
  (rows) => rows[0]?.title === 'How to test D1 constraints locally?', 'original title unchanged')

// ============================================================
console.log('\n[12] updated_at 触发器')
// ============================================================
const before = execute(`SELECT updated_at FROM problems WHERE id='test-p1'`).results[0]?.updated_at
await new Promise((r) => setTimeout(r, 1200))
expectOk('更新问题标题', `UPDATE problems SET title='How to test D1 constraints locally? (v2)' WHERE id='test-p1'`)
const after = execute(`SELECT updated_at FROM problems WHERE id='test-p1'`).results[0]?.updated_at
if (before && after && after !== before) {
  passed++
  console.log(`  ✅ updated_at 自动变化（${before} → ${after}）`)
} else {
  failed++
  failures.push({ name: 'updated_at trigger', expected: 'timestamp changed', error: `${before} -> ${after}` })
  console.log(`  ❌ updated_at 未变化（${before} → ${after}）`)
}

// ============================================================
console.log('\n========================================')
console.log(`结果：${passed} 通过，${failed} 失败`)
console.log('========================================')
if (failures.length) {
  console.log('\n失败明细：')
  for (const f of failures) {
    console.log(`- ${f.name}\n  expected: ${f.expected}\n  error: ${String(f.error).slice(0, 500)}`)
  }
  process.exit(1)
}
process.exit(0)
