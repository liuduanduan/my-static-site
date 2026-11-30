import { describe, it, expect } from 'vitest'
import {
  createProblemSchema, problemListQuerySchema, updateProblemSchema,
} from '@server/validators/problems'

const valid = {
  title: 'How to paginate D1 queries safely?',
  content: 'I need stable server-side pagination for a list of problems with a tie-breaker.',
  category_id: 'cat-technology',
  tags: ['tag-cloudflare'],
  language: 'en',
}

describe('createProblemSchema', () => {
  it('accepts a valid payload', () => {
    expect(createProblemSchema.safeParse(valid).success).toBe(true)
  })

  it('rejects titles shorter than 5 characters', () => {
    expect(createProblemSchema.safeParse({ ...valid, title: 'D1?' }).success).toBe(false)
  })

  it('rejects titles longer than 300 characters', () => {
    expect(createProblemSchema.safeParse({ ...valid, title: 'a'.repeat(301) }).success).toBe(false)
  })

  it('rejects content shorter than 10 characters', () => {
    expect(createProblemSchema.safeParse({ ...valid, content: 'too short' }).success).toBe(false)
  })

  it('rejects content longer than 20000 characters', () => {
    expect(createProblemSchema.safeParse({ ...valid, content: 'a'.repeat(20_001) }).success).toBe(false)
  })

  it('rejects control characters in title and content', () => {
    expect(createProblemSchema.safeParse({ ...valid, title: 'bad\u0007title' }).success).toBe(false)
    expect(createProblemSchema.safeParse({ ...valid, content: 'bad\u0000content here' }).success).toBe(false)
  })

  it('rejects client supplied author_id / role / reputation', () => {
    expect(createProblemSchema.safeParse({ ...valid, author_id: 'user-admin' }).success).toBe(false)
    expect(createProblemSchema.safeParse({ ...valid, role: 'admin' }).success).toBe(false)
    expect(createProblemSchema.safeParse({ ...valid, reputation: 9999 }).success).toBe(false)
  })

  it('requires a known language', () => {
    expect(createProblemSchema.safeParse({ ...valid, language: 'fr' }).success).toBe(false)
  })

  it('limits tags to five unique items', () => {
    expect(createProblemSchema.safeParse({ ...valid, tags: ['a', 'b', 'c', 'd', 'e', 'f'] }).success).toBe(false)
    expect(createProblemSchema.safeParse({ ...valid, tags: ['a', 'a'] }).success).toBe(false)
  })

  it('accepts multilingual original content', () => {
    expect(createProblemSchema.safeParse({
      ...valid,
      title: '如何在 Cloudflare D1 中做稳定分页？',
      content: '中文正文，包含 emoji 🚀 与多语言内容，长度足够。',
      language: 'zh-CN',
    }).success).toBe(true)
  })
})

describe('updateProblemSchema', () => {
  const base = { expected_updated_at: new Date().toISOString() }

  it('requires expected_updated_at', () => {
    expect(updateProblemSchema.safeParse({ title: 'New title here' }).success).toBe(false)
  })

  it('requires at least one editable field', () => {
    expect(updateProblemSchema.safeParse(base).success).toBe(false)
  })

  it('accepts a partial update', () => {
    expect(updateProblemSchema.safeParse({ ...base, title: 'Updated problem title' }).success).toBe(true)
  })

  it('rejects unknown status', () => {
    expect(updateProblemSchema.safeParse({ ...base, status: 'done' }).success).toBe(false)
  })

  it('rejects sensitive fields', () => {
    expect(updateProblemSchema.safeParse({ ...base, author_id: 'other' }).success).toBe(false)
    expect(updateProblemSchema.safeParse({ ...base, reputation: 100 }).success).toBe(false)
    expect(updateProblemSchema.safeParse({ ...base, role: 'admin' }).success).toBe(false)
  })
})

describe('problemListQuerySchema', () => {
  it('applies defaults and coerces numbers', () => {
    const result = problemListQuerySchema.safeParse({})
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data.page).toBe(1)
      expect(result.data.limit).toBe(20)
      expect(result.data.sort).toBe('latest')
    }
    const coerced = problemListQuerySchema.safeParse({ page: '2', limit: '50' })
    expect(coerced.success).toBe(true)
    if (coerced.success) {
      expect(coerced.data.page).toBe(2)
      expect(coerced.data.limit).toBe(50)
    }
  })

  it('rejects oversized pages and invalid values', () => {
    expect(problemListQuerySchema.safeParse({ limit: '51' }).success).toBe(false)
    expect(problemListQuerySchema.safeParse({ limit: '0' }).success).toBe(false)
    expect(problemListQuerySchema.safeParse({ page: '0' }).success).toBe(false)
    expect(problemListQuerySchema.safeParse({ sort: 'random' }).success).toBe(false)
    expect(problemListQuerySchema.safeParse({ status: 'closed' }).success).toBe(false)
  })

  it('rejects unknown query keys', () => {
    expect(problemListQuerySchema.safeParse({ sql: 'DROP TABLE problems' }).success).toBe(false)
  })
})
