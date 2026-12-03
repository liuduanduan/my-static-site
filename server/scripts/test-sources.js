/**
 * AI INSIGHT 1.0 — 真实 RSS 来源检测脚本
 * 验证首批 8 个来源哪些可访问
 * 
 * 运行: node server/scripts/test-sources.js
 * 
 * 注意：这是独立 Node 脚本（不用 Cloudflare Workers runtime），
 * 用于提前验证 feed URL 是否可达。
 * 实际采集在 wrangler dev 里用 Hono + fetch() 运行。
 */

const SOURCES = [
  { name: 'OpenAI News',        url: 'https://openai.com/news/rss.xml' },
  { name: 'Google DeepMind',    url: 'https://deepmind.google/discover/blog/rss.xml' },
  { name: 'Google AI',          url: 'https://blog.google/innovation-and-ai/feed/' },
  { name: 'Hugging Face',       url: 'https://huggingface.co/blog/feed.xml' },
  { name: 'NVIDIA AI Blog',     url: 'https://blogs.nvidia.com/feed/' },
  { name: 'TechCrunch AI',      url: 'https://techcrunch.com/category/artificial-intelligence/feed/' },
  { name: 'The Verge AI',       url: 'https://www.theverge.com/rss/ai-artificial-intelligence/index.xml' },
  { name: 'arXiv CS.AI',        url: 'https://rss.arxiv.org/rss/cs.AI' },
]

function parseRss(xml) {
  // 简单正则提取 item
  const items = []
  const itemRegex = /<item>([\s\S]*?)<\/item>/g
  let m
  while ((m = itemRegex.exec(xml)) !== null) {
    const block = m[1]
    const title = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1]?.trim()
    const link = (block.match(/<link>([\s\S]*?)<\/link>/) || [])[1]?.trim()
    const pubDate = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1]?.trim()
    const guid = (block.match(/<guid[^>]*>([\s\S]*?)<\/guid>/) || [])[1]?.trim()
    const desc = (block.match(/<description>([\s\S]*?)<\/description>/) || [])[1]?.trim()?.replace(/<[^>]+>/g, '')
    if (title) items.push({ title: title.slice(0, 80), link, pubDate, guid, summary: desc?.slice(0, 120) })
    if (items.length >= 3) break // 只取前 3 条快速验证
  }
  // 尝试 Atom 格式：<entry>
  if (items.length === 0) {
    const entryRegex = /<entry>([\s\S]*?)<\/entry>/g
    while ((m = entryRegex.exec(xml)) !== null && items.length < 3) {
      const block = m[1]
      const title = (block.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1]?.trim()?.replace(/<[^>]+>/g, '')
      if (title) items.push({ title: title.slice(0, 80) })
    }
  }
  return items
}

async function testSource(src) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 15000)
  try {
    const res = await fetch(src.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'AI-INSIGHT-Bot/1.0 (+https://no996noicu.com)',
        'Accept': 'application/rss+xml, application/xml, text/xml',
      },
    })
    clearTimeout(timeout)
    if (!res.ok) {
      return { ...src, ok: false, status: res.status, count: 0, error: `HTTP ${res.status}` }
    }
    const xml = await res.text()
    const items = parseRss(xml)
    return { ...src, ok: true, status: res.status, count: items.length, sample: items[0]?.title || null }
  } catch (e) {
    clearTimeout(timeout)
    return { ...src, ok: false, status: 0, count: 0, error: e.name === 'AbortError' ? 'Timeout 15s' : e.message }
  }
}

async function main() {
  console.log('🧪 AI INSIGHT 1.0 — 真实 RSS 来源检测\n')
  console.log('='.repeat(70))
  
  const results = []
  for (const s of SOURCES) {
    const r = await testSource(s)
    results.push(r)
    const icon = r.ok ? '✅' : '❌'
    const count = r.count > 0 ? `${r.count} items` : '-'
    const info = r.ok ? count : r.error
    console.log(`${icon} ${r.name.padEnd(22)} ${info}`)
    if (r.sample) console.log(`   → ${r.sample}`)
  }
  
  console.log('='.repeat(70))
  const ok = results.filter(r => r.ok).length
  const fail = results.length - ok
  console.log(`\n📊 结果：${ok}/${results.length} 来源可达，${fail} 失败`)
  
  if (fail > 0) {
    console.log('\n❌ 失败来源详情：')
    for (const r of results.filter(r => !r.ok)) {
      console.log(`   ${r.name}: ${r.error}`)
    }
  }
  
  return results
}

main()
