/**
 * SOLVE ONE — 示例数据导入脚本（幂等）
 * 用法：
 *   node scripts/demo/seed.mjs --local
 *   node scripts/demo/seed.mjs --remote
 * 说明：
 *   - 全部使用 INSERT OR IGNORE + 固定 ID，重复执行不会产生重复数据；
 *   - 不更新、不删除任何已有记录，不覆盖真实用户内容；
 *   - 不写入贡献积分、投票、收藏、评论、通知和验证记录。
 */
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const DATA_DIR = path.join(ROOT, 'scripts', 'demo', 'data')
const TMP_DIR = path.join(ROOT, '.cache', 'demo-seed')
const DB_NAME = 'solve-one-db'
const DEMO_USER_ID = 'demo-author-solve-one'
const DEMO_CREATED_AT = '2025-03-01T00:00:00.000Z'

const args = process.argv.slice(2)
const target = args.includes('--remote') ? '--remote' : '--local'

function q(value) {
  if (value === null || value === undefined) return 'NULL'
  return `'${String(value).replace(/'/g, "''")}'`
}

function n(value) {
  return Number.isFinite(value) ? String(value) : '0'
}

function load(name) {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf8'))
}

const problems = load('problems.json')
const solutions = load('solutions.json')
const tags = load('tags.json')

if (problems.length !== 519 || solutions.length !== 519) {
  throw new Error(`数据文件数量异常：problems=${problems.length} solutions=${solutions.length}`)
}

const solutionByProblem = new Map(solutions.map((s) => [s.problem_id, s]))

const userSql = `INSERT OR IGNORE INTO users
  (id, username, email, email_normalized, password_hash, display_name, avatar_url, bio, role, reputation, locale, status, email_verified_at, created_at, updated_at)
VALUES
  (${q(DEMO_USER_ID)}, 'solve-one-demo', 'demo@solve-one.invalid', 'demo@solve-one.invalid',
   'demo-account-disabled', 'SOLVE ONE 示例资料', '/default-avatar.svg',
   'SOLVE ONE 平台示例内容，非真实用户投稿；该账号不可登录。',
   'user', 0, 'zh-CN', 'active', ${q(DEMO_CREATED_AT)}, ${q(DEMO_CREATED_AT)}, ${q(DEMO_CREATED_AT)});`

const tagSql =
  'INSERT OR IGNORE INTO tags (id, slug, name, description) VALUES\n' +
  tags
    .map((t) => `  (${q(t.id)}, ${q(t.slug)}, ${q(t.name)}, ${q(t.description)})`)
    .join(',\n') +
  ';'

function problemSql(chunk) {
  const values = chunk.map((p) =>
    `  (${q(p.id)}, ${q(p.author_id)}, ${q(p.category_id)}, ${q(p.title)}, ${q(p.body)},
    'zh-CN', 'open', ${n(p.views_count)}, ${q(p.created_at)}, ${q(p.updated_at)})`,
  )
  return `INSERT OR IGNORE INTO problems
  (id, author_id, category_id, title, body, original_language, status, views_count, created_at, updated_at)
VALUES\n${values.join(',\n')};`
}

function solutionSql(chunk) {
  const values = chunk.map((s) =>
    `  (${q(s.id)}, ${q(s.problem_id)}, ${q(s.author_id)}, ${q(s.title)}, ${q(s.body)}, ${q(s.steps)},
    'zh-CN', 'proposed', NULL, ${q(s.created_at)}, ${q(s.updated_at)})`,
  )
  return `INSERT OR IGNORE INTO solutions
  (id, problem_id, author_id, title, body, steps, original_language, status, accepted_at, created_at, updated_at)
VALUES\n${values.join(',\n')};`
}

function tagLinksSql(chunk) {
  const values = chunk.map(
    (p) => `  (${q(p.id)}, ${q(p.tag_id)}, ${q(p.created_at)})`,
  )
  return `INSERT OR IGNORE INTO problem_tags (problem_id, tag_id, created_at)
VALUES\n${values.join(',\n')};`
}

function runSql(file) {
  const isWin = process.platform === 'win32'
  const result = spawnSync(
    isWin ? 'npx.cmd' : 'npx',
    ['wrangler', 'd1', 'execute', DB_NAME, target, '--file', file],
    { cwd: ROOT, stdio: 'inherit', shell: isWin },
  )
  if (result.status !== 0) {
    throw new Error(`导入失败：${path.basename(file)}（exit ${result.status}）`)
  }
}

fs.rmSync(TMP_DIR, { recursive: true, force: true })
fs.mkdirSync(TMP_DIR, { recursive: true })

const chunks = []
const CHUNK_SIZE = 40
for (let i = 0; i < problems.length; i += CHUNK_SIZE) {
  chunks.push(problems.slice(i, i + CHUNK_SIZE))
}

const files = []
const firstFile = path.join(TMP_DIR, '000-setup.sql')
fs.writeFileSync(firstFile, `${userSql}\n\n${tagSql}\n`, 'utf8')
files.push(firstFile)

chunks.forEach((chunk, index) => {
  const chunkSolutions = chunk.map((p) => {
    const s = solutionByProblem.get(p.id)
    if (!s) throw new Error(`缺少方案：${p.id}`)
    return s
  })
  const file = path.join(TMP_DIR, `${String(index + 1).padStart(3, '0')}-problems.sql`)
  fs.writeFileSync(
    file,
    `${problemSql(chunk)}\n\n${solutionSql(chunkSolutions)}\n\n${tagLinksSql(chunk)}\n`,
    'utf8',
  )
  files.push(file)
})

console.log(`目标：${target === '--remote' ? '生产 D1' : '本地 D1'}（${DB_NAME}）`)
console.log(`SQL 分片：${files.length} 个`)

files.forEach((file, index) => {
  process.stdout.write(`[${index + 1}/${files.length}] ${path.basename(file)} ... `)
  runSql(file)
  console.log('ok')
})

console.log('示例数据导入完成（幂等，可重复执行）')
