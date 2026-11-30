/**
 * SOLVE ONE — 示例数据质量校验
 * 用法：node scripts/demo/verify.mjs [--remote]
 * 只读查询，不修改任何数据。
 */
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const WRANGLER = path.join(ROOT, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
const DB_NAME = 'solve-one-db'
const target = process.argv.includes('--remote') ? '--remote' : '--local'

const D = "'demo-author-solve-one'"
const DEMO_PROBLEM_IDS = `SELECT id FROM problems WHERE author_id = ${D}`
const DEMO_SOLUTION_IDS = `SELECT id FROM solutions WHERE author_id = ${D}`

const CHECKS = [
  ['demo_problems', `SELECT COUNT(*) FROM problems WHERE author_id = ${D}`, 519],
  ['demo_solutions', `SELECT COUNT(*) FROM solutions WHERE author_id = ${D}`, 519],
  ['cat_life', `SELECT COUNT(*) FROM problems WHERE author_id = ${D} AND category_id = 'cat-life'`, 240],
  ['cat_technology', `SELECT COUNT(*) FROM problems WHERE author_id = ${D} AND category_id = 'cat-technology'`, 120],
  ['cat_work', `SELECT COUNT(*) FROM problems WHERE author_id = ${D} AND category_id = 'cat-work'`, 90],
  ['cat_study', `SELECT COUNT(*) FROM problems WHERE author_id = ${D} AND category_id = 'cat-study'`, 69],
  ['empty_titles', `SELECT COUNT(*) FROM problems WHERE author_id = ${D} AND (title IS NULL OR trim(title) = '')`, 0],
  ['empty_bodies', `SELECT COUNT(*) FROM problems WHERE author_id = ${D} AND (body IS NULL OR length(trim(body)) < 10)`, 0],
  ['duplicate_titles', `SELECT COUNT(*) FROM (SELECT title FROM problems WHERE author_id = ${D} GROUP BY title HAVING COUNT(*) > 1)`, 0],
  ['problems_without_solution', `SELECT COUNT(*) FROM problems p WHERE p.author_id = ${D} AND NOT EXISTS (SELECT 1 FROM solutions s WHERE s.problem_id = p.id)`, 0],
  ['orphan_solutions', `SELECT COUNT(*) FROM solutions s WHERE s.author_id = ${D} AND NOT EXISTS (SELECT 1 FROM problems p WHERE p.id = s.problem_id)`, 0],
  ['tag_links', `SELECT COUNT(*) FROM problem_tags pt JOIN problems p ON p.id = pt.problem_id WHERE p.author_id = ${D}`, 519],
  ['demo_verifications', `SELECT COUNT(*) FROM verification_records WHERE verifier_id = ${D} OR solution_id IN (${DEMO_SOLUTION_IDS})`, 0],
  ['demo_contribution_events', `SELECT COUNT(*) FROM contribution_events WHERE user_id = ${D}`, 0],
  ['demo_votes', `SELECT COUNT(*) FROM votes WHERE target_id IN (${DEMO_PROBLEM_IDS} UNION ${DEMO_SOLUTION_IDS})`, 0],
  ['demo_bookmarks', `SELECT COUNT(*) FROM bookmarks WHERE problem_id IN (${DEMO_PROBLEM_IDS})`, 0],
  ['demo_comments', `SELECT COUNT(*) FROM comments WHERE problem_id IN (${DEMO_PROBLEM_IDS})`, 0],
  ['demo_notifications', `SELECT COUNT(*) FROM notifications WHERE target_id IN (${DEMO_PROBLEM_IDS} UNION ${DEMO_SOLUTION_IDS})`, 0],
  ['demo_accepted', `SELECT COUNT(*) FROM problems WHERE author_id = ${D} AND accepted_solution_id IS NOT NULL`, 0],
  ['demo_non_open_status', `SELECT COUNT(*) FROM problems WHERE author_id = ${D} AND status <> 'open'`, 0],
  ['demo_non_proposed_solutions', `SELECT COUNT(*) FROM solutions WHERE author_id = ${D} AND status <> 'proposed'`, 0],
  ['demo_author_role', `SELECT COUNT(*) FROM users WHERE id = ${D} AND role = 'user'`, 1],
  ['real_users_untouched', `SELECT COUNT(*) FROM users WHERE id <> ${D}`, null],
]

function execSql(sql) {
  const result = spawnSync(
    process.execPath,
    [WRANGLER, 'd1', 'execute', DB_NAME, target, '--json', '--command', sql],
    { cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  )
  if (result.status !== 0) {
    throw new Error(`查询失败：${result.stderr || result.stdout}`)
  }
  const text = `${result.stdout ?? ''}`
  const start = text.indexOf('[')
  const end = text.lastIndexOf(']')
  if (start < 0 || end < 0) throw new Error(`无法解析输出：${text.slice(0, 400)}`)
  const parsed = JSON.parse(text.slice(start, end + 1))
  const first = Array.isArray(parsed) ? parsed[0] : parsed
  return first?.results ?? []
}

const metrics = {}
const BATCH = 4
for (let i = 0; i < CHECKS.length; i += BATCH) {
  const batch = CHECKS.slice(i, i + BATCH)
  const sql = batch
    .map(([key, query]) => `SELECT '${key}' AS k, (${query}) AS v`)
    .join('\nUNION ALL\n')
  for (const row of execSql(sql)) metrics[row.k] = row.v
}

const failures = []
for (const [key, , expected] of CHECKS) {
  if (expected === null) continue
  const actual = Number(metrics[key] ?? -1)
  const ok = actual === expected
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${key}: ${actual}（期望 ${expected}）`)
  if (!ok) failures.push(key)
}

console.log(`\n真实用户数量（未受影响）：${metrics.real_users_untouched ?? 0}`)

if (failures.length) {
  console.error(`\n校验未通过：${failures.join(', ')}`)
  process.exit(1)
}
console.log('\n示例数据质量校验全部通过')
