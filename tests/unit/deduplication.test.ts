/**
 * deduplication.ts 纯函数单元测试
 * 不需要 DB / fetch / Worker 环境
 * 2026-12-03 normalizeUrl 去掉整体 .toLowerCase() 后验证
 */
import { describe, it, expect } from 'vitest'
import { normalizeUrl, normalizeTitle } from '../../server/services/insight/deduplication'

// ===== normalizeUrl（核心：用户要求覆盖的 6 个 case）=====
describe('normalizeUrl', () => {
  it('1. hostname 大小写不同 → 相同', () => {
    expect(normalizeUrl('https://OpenAI.COM/blog/gpt-5')).toBe(
      normalizeUrl('https://openai.com/blog/gpt-5'),
    )
  })

  it('2. path 大小写不同 → 不同（path 可能区分大小写）', () => {
    expect(normalizeUrl('https://openai.com/API/docs')).not.toBe(
      normalizeUrl('https://openai.com/api/docs'),
    )
  })

  it('3. query 参数顺序不同 → 相同（按 key 字母序排序）', () => {
    expect(normalizeUrl('https://example.com/page?b=2&a=1&c=3')).toBe(
      normalizeUrl('https://example.com/page?a=1&c=3&b=2'),
    )
  })

  it('4. URL hash 不同 → 相同（hash 被移除）', () => {
    expect(normalizeUrl('https://example.com/page#section-1')).toBe(
      normalizeUrl('https://example.com/page#section-2'),
    )
    expect(normalizeUrl('https://example.com/page')).toBe(
      normalizeUrl('https://example.com/page#anything'),
    )
  })

  it('5. query 参数值大小写不同 → 不同（保守策略）', () => {
    expect(normalizeUrl('https://example.com/page?tag=Apple')).not.toBe(
      normalizeUrl('https://example.com/page?tag=apple'),
    )
  })

  it('6. utm_* 参数不同 → 不同（当前策略明确保留 tracking）', () => {
    expect(normalizeUrl('https://example.com/article?utm_source=twitter')).not.toBe(
      normalizeUrl('https://example.com/article?utm_source=linkedin'),
    )
  })

  // — 补充边界 case —

  it('http vs https → 不同（不统一 scheme）', () => {
    expect(normalizeUrl('http://example.com/page')).not.toBe(
      normalizeUrl('https://example.com/page'),
    )
  })

  it('path 末尾斜杠不同 → 不同（不统一 trailing slash）', () => {
    expect(normalizeUrl('https://example.com/blog')).not.toBe(
      normalizeUrl('https://example.com/blog/'),
    )
  })

  it('无效 URL → fallback url.toLowerCase()', () => {
    expect(normalizeUrl('NOT-A-URL')).toBe('not-a-url')
  })

  it('port 不同 → 不同', () => {
    expect(normalizeUrl('https://example.com:8080/page')).not.toBe(
      normalizeUrl('https://example.com/page'),
    )
  })
})

// ===== normalizeTitle（真实实现：[^\p{L}\p{N}\s] 全部去掉）=====
describe('normalizeTitle', () => {
  it('前后空白和换行被移除', () => {
    expect(normalizeTitle('  \n  Hello World  \n  ')).toBe('hello world')
  })

  it('多空格压缩为单空格', () => {
    expect(normalizeTitle('OpenAI   Announces    GPT5')).toBe('openai announces gpt5')
  })

  it('全部转小写', () => {
    expect(normalizeTitle('GPT5 BY OPENAI')).toBe('gpt5 by openai')
  })

  it('标点包括连字符、冒号、感叹号全部被去掉', () => {
    // [^\p{L}\p{N}\s] 匹配非字母非数字非空白 → 被替换为 ''
    expect(normalizeTitle('GPT-5: Next Generation!')).toBe('gpt5 next generation')
    expect(normalizeTitle('OpenAI *Releases* GPT-5')).toBe('openai releases gpt5')
  })

  it('截断 80 字符', () => {
    const long = 'a'.repeat(100)
    expect(normalizeTitle(long)).toHaveLength(80)
  })
})
