<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { categories, featuredProjects, type Project } from '../data/projects'

type DailyProject = {
  full_name: string
  name: string
  description: string | null
  html_url: string
  stars: number
  language: string | null
  license_spdx: string | null
  license_name: string | null
  pushed_at: string | null
  pick_date: string
  rank: number
}

const query = ref('')
const activeCategory = ref('全部')
const dailyProjects = ref<DailyProject[]>([])
const dailyDate = ref('')
const loadingDaily = ref(true)
const sortBy = ref('featured')
const dailySortBy = ref('stars')

const sortedDailyProjects = computed(() => {
  const list = [...dailyProjects.value]
  if (dailySortBy.value === 'updated') {
    return list.sort((a, b) => {
      const dateDiff = new Date(b.pushed_at || 0).getTime() - new Date(a.pushed_at || 0).getTime()
      return dateDiff || a.rank - b.rank
    })
  }
  if (dailySortBy.value === 'stars') return list.sort((a, b) => b.stars - a.stars || a.rank - b.rank)
  return list.sort((a, b) => a.rank - b.rank)
})

onMounted(async () => {
  try {
    const response = await fetch('/api/daily')
    if (response.ok) {
      const data = await response.json() as { items?: DailyProject[]; date?: string }
      dailyProjects.value = data.items ?? []
      dailyDate.value = data.date ?? ''
    }
  } catch {
    // The curated directory remains available when the API is temporarily unavailable.
  } finally {
    loadingDaily.value = false
  }
})

const projects = computed(() => {
  const daily: Project[] = dailyProjects.value.map((item) => ({
    fullName: item.full_name,
    name: item.name,
    category: '今日发现',
    summary: item.description || 'GitHub 今日高热度项目，查看原仓库了解详情。',
    tags: ['每日采集', 'GitHub 热门'],
    stars: item.stars,
    language: item.language || '未注明',
    license: item.license_spdx || item.license_name || '待核实',
    licenseNote: '自动采集项目；使用或转载前请前往原仓库核实许可证。',
    url: item.html_url,
    featured: false,
  }))
  const byName = new Set(featuredProjects.map((p) => p.fullName.toLowerCase()))
  return [...daily.filter((p) => !byName.has(p.fullName.toLowerCase())), ...featuredProjects]
})

const filteredProjects = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  const list = projects.value.filter((project) => {
    const categoryMatch = activeCategory.value === '全部'
      || (activeCategory.value === '今日发现' ? project.category === '今日发现' : project.category === activeCategory.value)
    const text = [project.name, project.fullName, project.summary, project.category, ...project.tags].join(' ').toLowerCase()
    return categoryMatch && (!keyword || text.includes(keyword))
  })
  if (sortBy.value === 'stars') return [...list].sort((a, b) => b.stars - a.stars)
  return list
})

const formatStars = (value: number) => {
  if (value >= 10000) return (value / 10000).toFixed(1).replace(/\.0$/, '') + '万'
  return value.toLocaleString('zh-CN')
}
</script>

<template>
  <div class="site-shell">
    <header class="topbar">
      <a class="brand" href="/" aria-label="开源发现首页">
        <span class="brand-mark">开</span>
        <span>开源发现</span>
      </a>
      <nav class="topnav">
        <a href="#projects">项目库</a>
        <a href="#daily">每日发现</a>
        <a href="https://github.com/trending" target="_blank" rel="noreferrer">GitHub Trending ↗</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <div class="hero-copy">
          <p class="eyebrow"><span class="eyebrow-dot"></span> OPEN SOURCE · DISCOVER · USE</p>
          <h1>好项目，不应该<br /><span>藏在 GitHub 里。</span></h1>
          <p class="hero-desc">帮你发现、看懂并用好值得收藏的开源项目。中文介绍、真实用途、原始出处与授权信息，一站整理。</p>
          <a class="primary-link" href="#projects">探索精选项目 <span>→</span></a>
        </div>
        <div class="hero-art" aria-hidden="true">
          <div class="orbit orbit-one"></div><div class="orbit orbit-two"></div>
          <div class="art-card art-card-main"><span class="art-icon">⌘</span><strong>OPEN SOURCE</strong><small>Ideas worth sharing</small></div>
          <div class="art-chip chip-one">✳ AI & Agents</div>
          <div class="art-chip chip-two">▦ Knowledge</div>
          <div class="art-chip chip-three">↗ Useful tools</div>
        </div>
      </section>

      <section class="stats-row">
        <div><strong>88</strong><span>首批精选项目</span></div>
        <div><strong>每日 10 个</strong><span>自动发现新项目</span></div>
        <div><strong>100%</strong><span>标注原始出处</span></div>
        <div><strong>持续更新</strong><span>关注项目热度与活跃度</span></div>
      </section>

      <section id="daily" class="section-block daily-block">
        <div class="section-heading">
          <div><p class="section-kicker">DAILY RADAR</p><h2>每日发现</h2><p class="section-sub">从 GitHub 近期高热度项目中自动筛选，每天更新 10 个。</p></div>
          <span class="live-pill"><i></i> 自动采集</span>
        </div>
        <div v-if="loadingDaily" class="daily-state">正在读取今日项目…</div>
        <div v-else-if="dailyProjects.length === 0" class="daily-state">今日项目采集暂不可用，请稍后刷新；精选项目库仍可正常浏览。</div>
        <div v-else>
          <div class="sort-row daily-sort-row">
            <span>排序</span>
            <button :class="{ selected: dailySortBy === 'stars' }" @click="dailySortBy = 'stars'">Star 热度</button>
            <button :class="{ selected: dailySortBy === 'updated' }" @click="dailySortBy = 'updated'">最近更新</button>
            <button :class="{ selected: dailySortBy === 'rank' }" @click="dailySortBy = 'rank'">今日采集顺序</button>
          </div>
          <div class="daily-grid">
          <article v-for="(item, index) in sortedDailyProjects" :key="item.full_name" class="daily-card">
            <div class="daily-card-top"><span>0{{ index + 1 }}</span><span class="daily-label">TODAY'S PICK</span></div>
            <h3><a :href="'/projects/' + item.full_name + '/'">{{ item.name }}</a></h3>
            <p>{{ item.description || '查看 GitHub 原项目了解更多。' }}</p>
            <div class="project-meta"><span>★ {{ formatStars(item.stars) }}</span><span>{{ item.language || '多语言' }}</span></div>
            <a :href="item.html_url" target="_blank" rel="noreferrer">查看原项目 ↗</a>
          </article>
          </div>
        </div>
        <p v-if="dailyDate" class="updated-note">采集日期：{{ dailyDate }} · 热度数据来自 GitHub 仓库公开信息</p>
      </section>

      <section id="projects" class="section-block">
        <div class="section-heading">
          <div><p class="section-kicker">CURATED DIRECTORY</p><h2>精选项目库</h2><p class="section-sub">从 88 个精选项目开始，持续补充实用工具与优质资源。</p></div>
          <span class="count-label">{{ filteredProjects.length }} 个项目</span>
        </div>

        <div class="search-panel">
          <label class="search-box">
            <span>⌕</span>
            <input v-model="query" type="search" placeholder="搜索项目名称、用途或关键词…" />
            <kbd>搜索</kbd>
          </label>
          <div class="filter-row">
            <button v-for="category in categories" :key="category" :class="{ active: activeCategory === category }" @click="activeCategory = category">{{ category }}</button>
            <button :class="{ active: activeCategory === '今日发现' }" @click="activeCategory = '今日发现'">今日发现</button>
          </div>
          <div class="sort-row">
            <span>排序</span>
            <button :class="{ selected: sortBy === 'featured' }" @click="sortBy = 'featured'">精选优先</button>
            <button :class="{ selected: sortBy === 'stars' }" @click="sortBy = 'stars'">Star 热度</button>
          </div>
        </div>

        <div v-if="filteredProjects.length" class="project-grid">
          <article v-for="project in filteredProjects" :key="project.fullName" class="project-card">
            <div class="project-card-head">
              <span class="category-pill">{{ project.category }}</span>
              <span class="star-count">{{ project.stars > 0 ? '★ ' + formatStars(project.stars) : '热度待核验' }}</span>
            </div>
            <h3><a :href="'/projects/' + project.fullName + '/'">{{ project.name }}</a></h3>
            <p class="repo-name">{{ project.fullName }}</p>
            <p class="project-summary">{{ project.summary }}</p>
            <div class="tag-list"><span v-for="tag in project.tags" :key="tag">{{ tag }}</span></div>
            <div class="project-details"><span>{{ project.language }}</span><span>许可：{{ project.license }}</span></div>
            <p class="license-note">{{ project.licenseNote }}</p>
            <a class="repo-link" :href="project.url" target="_blank" rel="noreferrer">访问 GitHub 项目 <span>↗</span></a>
          </article>
        </div>
        <div v-else class="empty-state">没有找到匹配的项目，试试其他关键词或分类。</div>
      </section>

      <section class="principles">
        <div><p class="section-kicker">OUR PRINCIPLES</p><h2>不搬运代码，<br />只认真介绍好项目。</h2></div>
        <div class="principle-list">
          <p><b>01</b><span><strong>注明出处</strong>每个项目都链接原作者和原始仓库。</span></p>
          <p><b>02</b><span><strong>尊重授权</strong>许可证不明确时，只做原创介绍和链接，不复制项目内容。</span></p>
          <p><b>03</b><span><strong>持续核验</strong>关注项目活跃度、热度和使用门槛，避免只看 Star 数。</span></p>
        </div>
      </section>
    </main>

    <footer class="footer">
      <a class="brand" href="/"><span class="brand-mark">开</span><span>开源发现</span></a>
      <p>发现值得使用的数字资源 · 项目版权归原作者所有</p>
      <span>© 2026 开源发现</span>
    </footer>
  </div>
</template>
