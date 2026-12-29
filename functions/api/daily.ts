interface Env {
  DAILY_CACHE?: Cache
}

type GitHubRepository = {
  full_name: string
  name: string
  description: string | null
  html_url: string
  stargazers_count: number
  language: string | null
  license: { spdx_id?: string | null; name?: string | null } | null
  pushed_at: string
}

export const onRequestGet: PagesFunction<Env> = async ({ request }) => {
  const cache = (caches as CacheStorage & { default?: Cache }).default
  const cacheKey = new Request(new URL('/api/daily-cache-v1', request.url).toString())
  if (cache) {
    const cached = await cache.match(cacheKey)
    if (cached) return cached
  }

  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const queries = [
    `stars:%3E50+created:%3E${since}+fork:false`,
    `stars:%3E100+pushed:%3E${since}+fork:false`,
  ]
  const unique = new Map<string, GitHubRepository>()

  try {
    for (const query of queries) {
      const response = await fetch(`https://api.github.com/search/repositories?q=${query}&sort=stars&order=desc&per_page=50`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'OpenSourceDiscovery/1.0' },
      })
      if (!response.ok) throw new Error(`GitHub API returned ${response.status}`)
      const payload = await response.json() as { items?: GitHubRepository[] }
      for (const repo of payload.items ?? []) {
        if (repo.full_name && !unique.has(repo.full_name)) unique.set(repo.full_name, repo)
      }
      if (unique.size >= 10) break
    }

    const items = [...unique.values()].slice(0, 10).map((repo, index) => ({
      full_name: repo.full_name,
      name: repo.name,
      description: repo.description,
      html_url: repo.html_url,
      stars: repo.stargazers_count,
      language: repo.language,
      license_spdx: repo.license?.spdx_id ?? null,
      license_name: repo.license?.name ?? null,
      pushed_at: repo.pushed_at,
      pick_date: new Date().toISOString().slice(0, 10),
      rank: index + 1,
    }))
    const result = new Response(JSON.stringify({ date: new Date().toISOString().slice(0, 10), items }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
    })
    if (cache) {
      const cachedResponse = result.clone()
      cachedResponse.headers.set('Cache-Control', 'public, max-age=3600')
      await cache.put(cacheKey, cachedResponse)
    }
    return result
  } catch (error) {
    return Response.json({ date: new Date().toISOString().slice(0, 10), items: [], error: 'daily_collection_temporarily_unavailable' }, { status: 503 })
  }
}
