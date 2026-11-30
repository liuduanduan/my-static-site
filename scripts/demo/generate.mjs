/**
 * SOLVE ONE — 示例数据生成器
 * 从 catalog-*.mjs 生成 519 个问题与 519 个解决方案，写入 data/*.json。
 * 数据完全确定：重复执行输出一致。
 */
import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { LIFE_SUBTOPICS } from './catalog-life.mjs'
import { TECH_SUBTOPICS } from './catalog-tech.mjs'
import { WORK_SUBTOPICS } from './catalog-work.mjs'
import { STUDY_SUBTOPICS } from './catalog-study.mjs'

export const DEMO_USER_ID = 'demo-author-solve-one'
export const DEMO_USERNAME = 'solve-one-demo'
export const DEMO_EMAIL = 'demo@solve-one.invalid'

const ROOT = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(ROOT, 'data')

const GROUPS = [
  { categoryId: 'cat-life', expected: 240, subtopics: LIFE_SUBTOPICS },
  { categoryId: 'cat-technology', expected: 120, subtopics: TECH_SUBTOPICS },
  { categoryId: 'cat-work', expected: 90, subtopics: WORK_SUBTOPICS },
  { categoryId: 'cat-study', expected: 69, subtopics: STUDY_SUBTOPICS },
]

function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? `{${key}}`)
}

/**
 * 生成确定性的 UUID v4 形式 ID。
 * 平台路由要求问题/方案 ID 为 UUID，因此使用 hash 派生稳定值，
 * 同一序号每次生成结果一致，便于幂等写入。
 */
function stableUuid(kind, seq) {
  const hex = createHash('sha1').update(`solve-one-demo:${kind}:${seq}`).digest('hex')
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0')
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `${variant}${hex.slice(18, 20)}`,
    hex.slice(20, 32),
  ].join('-')
}

function build() {
  const problems = []
  const solutions = []
  const tags = []
  const seenTags = new Set()
  const seenTitles = new Set()
  const problemPrefix = '【示例内容】'

  for (const group of GROUPS) {
    let groupCount = 0
    for (const sub of group.subtopics) {
      if (!seenTags.has(sub.tagId)) {
        seenTags.add(sub.tagId)
        tags.push({
          id: sub.tagId,
          slug: sub.tagSlug,
          name: sub.tagName,
          description: `SOLVE ONE 示例资料标签：${sub.tagName}`,
        })
      }

      sub.items.forEach(([name, detail], index) => {
        groupCount += 1
        const seq = problems.length + 1
        const problemId = stableUuid('problem', seq)
        const solutionId = stableUuid('solution', seq)
        const titleTemplate = sub.titles[index % sub.titles.length]
        const bodyTemplate = sub.bodies[index % sub.bodies.length]

        const title = fill(titleTemplate, { x: name, detail })
        if (seenTitles.has(title)) {
          throw new Error(`重复标题：${title}`)
        }
        seenTitles.add(title)

        const createdAt = new Date(Date.UTC(2025, 2, 1, 0, 0, 0) + seq * 7 * 60 * 1000).toISOString()
        const solvedAt = new Date(Date.UTC(2025, 2, 1, 1, 0, 0) + seq * 7 * 60 * 1000).toISOString()

        problems.push({
          id: problemId,
          author_id: DEMO_USER_ID,
          category_id: group.categoryId,
          title,
          body: `${problemPrefix}${fill(bodyTemplate, { x: name, detail })}`,
          original_language: 'zh-CN',
          status: 'open',
          views_count: 0,
          created_at: createdAt,
          updated_at: createdAt,
          tag_id: sub.tagId,
        })

        const steps = sub.steps.map((step) => fill(step, { x: name, detail }))
        solutions.push({
          id: solutionId,
          problem_id: problemId,
          author_id: DEMO_USER_ID,
          title: `${name}：${sub.tagName}问题的处理思路`,
          body: [
            sub.approach.replace(/\{x\}/g, name),
            '',
            `适用条件：${sub.conditions}`,
            '',
            `注意事项：${sub.cautions}`,
            '',
            '（本方案为 SOLVE ONE 平台示例资料，尚未经过独立验证。）',
          ].join('\n'),
          steps: JSON.stringify(steps),
          original_language: 'zh-CN',
          status: 'proposed',
          accepted_at: null,
          created_at: solvedAt,
          updated_at: solvedAt,
        })
      })
    }
    if (groupCount !== group.expected) {
      throw new Error(`${group.categoryId} 数量不符：期望 ${group.expected}，实际 ${groupCount}`)
    }
  }

  return { problems, solutions, tags }
}

function validate({ problems, solutions, tags }) {
  const errors = []
  if (problems.length !== 519) errors.push(`问题数量 ${problems.length}，应为 519`)
  if (solutions.length !== 519) errors.push(`方案数量 ${solutions.length}，应为 519`)

  const problemIds = new Set()
  const solutionIds = new Set()
  const titleSet = new Set()
  const solutionByProblem = new Map()

  for (const p of problems) {
    if (problemIds.has(p.id)) errors.push(`重复问题 ID：${p.id}`)
    problemIds.add(p.id)
    if (titleSet.has(p.title)) errors.push(`重复问题标题：${p.title}`)
    titleSet.add(p.title)
    if (!p.title || !p.title.trim()) errors.push(`空标题：${p.id}`)
    if (!p.body || p.body.trim().length < 10) errors.push(`正文过短：${p.id}`)
    if (p.title.length > 300) errors.push(`标题过长：${p.id}`)
  }

  for (const s of solutions) {
    if (solutionIds.has(s.id)) errors.push(`重复方案 ID：${s.id}`)
    solutionIds.add(s.id)
    if (!problemIds.has(s.problem_id)) errors.push(`方案指向不存在的问题：${s.id}`)
    if (!s.title || !s.title.trim()) errors.push(`方案空标题：${s.id}`)
    if (!s.body || s.body.trim().length < 10) errors.push(`方案正文过短：${s.id}`)
    let steps = []
    try {
      steps = JSON.parse(s.steps)
    } catch {
      errors.push(`方案步骤不是合法 JSON：${s.id}`)
    }
    if (!Array.isArray(steps) || steps.length < 3) errors.push(`方案步骤少于 3 步：${s.id}`)
    solutionByProblem.set(s.problem_id, (solutionByProblem.get(s.problem_id) ?? 0) + 1)
  }

  for (const p of problems) {
    if ((solutionByProblem.get(p.id) ?? 0) !== 1) errors.push(`问题方案关联异常：${p.id}`)
  }

  const counts = {}
  for (const p of problems) counts[p.category_id] = (counts[p.category_id] ?? 0) + 1
  const expectedCounts = { 'cat-life': 240, 'cat-technology': 120, 'cat-work': 90, 'cat-study': 69 }
  for (const [key, value] of Object.entries(expectedCounts)) {
    if (counts[key] !== value) errors.push(`分类 ${key} 数量 ${counts[key] ?? 0}，应为 ${value}`)
  }

  const tagIds = new Set(tags.map((t) => t.id))
  for (const p of problems) {
    if (!tagIds.has(p.tag_id)) errors.push(`问题使用未定义标签：${p.id}`)
  }

  if (errors.length) {
    throw new Error(`数据校验失败：\n${errors.slice(0, 20).join('\n')}`)
  }

  return { counts, tags: tags.length }
}

const data = build()
const stats = validate(data)
fs.mkdirSync(DATA_DIR, { recursive: true })

// 问题文件不输出内部 tag_id 字段之外的实现细节，保留 tag_id 便于 seeding。
fs.writeFileSync(path.join(DATA_DIR, 'problems.json'), JSON.stringify(data.problems, null, 2) + '\n', 'utf8')
fs.writeFileSync(path.join(DATA_DIR, 'solutions.json'), JSON.stringify(data.solutions, null, 2) + '\n', 'utf8')
fs.writeFileSync(path.join(DATA_DIR, 'tags.json'), JSON.stringify(data.tags, null, 2) + '\n', 'utf8')

console.log('示例数据生成完成')
console.log(`问题：${data.problems.length}`)
console.log(`方案：${data.solutions.length}`)
console.log(`标签：${stats.tags}`)
console.log(`分类分布：${JSON.stringify(stats.counts)}`)
