<script setup lang="ts">
/**
 * AdminInsightDashboard.vue — AI INSIGHT 运营后台
 * 7 Tabs：仪表盘 / 来源管理 / 新闻发现 / 文章管理 / AI 编辑工作台 / 分类标签专题作者 / 广告位设置
 */
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import {
  fetchAdminInsightStatsOverview,
  fetchAdminInsightSources, triggerInsightDiscovery, toggleInsightSource, createInsightSource,
  fetchAdminDiscoveryItems, promoteDiscoveryItem,
  fetchAdminInsightArticles, createInsightArticle, updateInsightArticle,
  changeArticleStatus, publishInsightArticle, withdrawInsightArticle,
  fetchAdminInsightProviders, callAiOnArticle, confirmAiProcessing,
  fetchAdminInsightAdSlots,
  fetchAdminInsightCategories, fetchAdminInsightTags, fetchAdminInsightAuthors, fetchAdminInsightTopics,
} from '@/api/insight'
import type {
  InsightSource, DiscoveryItem, InsightAiProvider, InsightAdSlot,
  InsightCategory, InsightTag, InsightAuthor, InsightTopic, ArticleStatus,
} from '@/api/insight'

// ============ 登录态 ============
const router = useRouter()
const auth = useAuthStore()
const ready = ref(false)

onMounted(async () => {
  await auth.ensureLoaded()
  if (!auth.isAuthenticated || auth.user?.role !== 'admin') {
    alert('需要管理员登录')
    router.replace({ name: 'login', query: { redirect: '/admin/insight' } })
    return
  }
  ready.value = true
})

// ============ Tab 定义 ============
type TabKey = 'dashboard' | 'sources' | 'discovery' | 'articles' | 'ai_workbench' | 'taxonomy' | 'ad_settings'
const currentTab = ref<TabKey>('dashboard')
const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'dashboard', label: '仪表盘' },
  { key: 'sources', label: '来源管理' },
  { key: 'discovery', label: '新闻发现' },
  { key: 'articles', label: '文章管理' },
  { key: 'ai_workbench', label: 'AI 编辑工作台' },
  { key: 'taxonomy', label: '分类/标签/专题/作者' },
  { key: 'ad_settings', label: '广告位/设置' },
]

// ============ 文章状态 badge ============
function articleStatusBadge(status: string): string {
  const s = String(status || '').toLowerCase()
  if (s === 'drafted') return 'bg-gray-100 text-gray-700'
  if (s === 'fact_check') return 'bg-yellow-100 text-yellow-700'
  if (s === 'reviewed') return 'bg-blue-100 text-blue-700'
  if (s === 'published') return 'bg-green-100 text-green-700'
  if (s === 'withdrawn') return 'bg-red-100 text-red-700'
  return 'bg-slate-100 text-slate-600'
}

// ============================================================
// 1. DASHBOARD
// ============================================================

const stats = ref<any>(null)
const loadingStats = ref(false)

async function loadStats() {
  loadingStats.value = true
  try { stats.value = await fetchAdminInsightStatsOverview() } catch (e) { console.warn(e) }
  finally { loadingStats.value = false }
}

onMounted(async () => {
  if (!ready.value) return
  await loadStats()
})

// ============================================================
// 2. SOURCES
// ============================================================

const sources = ref<InsightSource[]>([])
const loadingSources = ref(false)
const showSourceDialog = ref(false)
const sourceForm = ref<Record<string, any>>({
  name: '', slug: '', sourceType: 'rss', websiteUrl: '', feedUrl: '',
})

async function loadSources() {
  loadingSources.value = true
  try { sources.value = (await fetchAdminInsightSources()).sources } catch (e) { console.warn(e) }
  finally { loadingSources.value = false }
}

async function handleToggleSource(s: InsightSource) {
  await toggleInsightSource(s.id, !s.enabled)
  await loadSources()
}

async function handleTriggerSource(s: InsightSource) {
  const n = Number(prompt('本次采集数量（1–100，默认 20）', '20') || '20')
  await triggerInsightDiscovery(s.id, Math.min(Math.max(n, 1), 100))
  alert('触发完成，请稍后在【新闻发现】中查看结果。')
  await loadDiscoveryItems()
}

async function submitSource() {
  await createInsightSource(sourceForm.value)
  alert('已添加来源')
  showSourceDialog.value = false
  sourceForm.value = { name: '', slug: '', sourceType: 'rss', websiteUrl: '', feedUrl: '' }
  await loadSources()
}

// ============================================================
// 3. DISCOVERY
// ============================================================

const discoveryItems = ref<DiscoveryItem[]>([])
const loadingDiscovery = ref(false)
const discoveryFilter = ref('')

async function loadDiscoveryItems() {
  loadingDiscovery.value = true
  try {
    const q: Record<string, unknown> = { page: 1, limit: 50 }
    if (discoveryFilter.value) q.discovery_status = discoveryFilter.value
    discoveryItems.value = (await fetchAdminDiscoveryItems(q as any)).items
  } catch (e) { console.warn(e) }
  finally { loadingDiscovery.value = false }
}

const promoteDialogFor = ref<DiscoveryItem | null>(null)
const promoteForm = ref({
  lang: 'zh-CN', categoryId: '', authorId: '',
  title: '', summary: '', canonicalId: '', topicId: '',
})

async function openPromoteDialog(item: DiscoveryItem) {
  promoteDialogFor.value = item
  promoteForm.value = {
    ...promoteForm.value,
    title: item.externalTitle || '',
    summary: item.externalSummary || '',
    canonicalId: item.id,
  }
  await loadCategories()
  await loadAuthors()
}

async function confirmPromote() {
  if (!promoteDialogFor.value) return
  await promoteDiscoveryItem(promoteDialogFor.value.id, promoteForm.value)
  alert('已转为文章，请到【文章管理】查看。')
  promoteDialogFor.value = null
  await loadDiscoveryItems()
  await loadArticles()
}

// ============================================================
// 4. ARTICLES
// ============================================================

const articles = ref<any[]>([])
const loadingArticles = ref(false)
const articleStatusFilter = ref('')
const articleQ = ref('')

async function loadArticles() {
  loadingArticles.value = true
  try {
    const q: Record<string, unknown> = { page: 1, limit: 50 }
    if (articleStatusFilter.value) q.article_status = articleStatusFilter.value
    if (articleQ.value) q.q = articleQ.value
    articles.value = (await fetchAdminInsightArticles(q as any)).items
  } catch (e) { console.warn(e) }
  finally { loadingArticles.value = false }
}

async function quickStatus(a: any, to: ArticleStatus) {
  const note = to === 'withdrawn' ? prompt('撤回原因（可选）') || undefined : undefined
  await changeArticleStatus(a.id, to, note)
  alert('状态已更新')
  await loadArticles()
}

async function handlePublish(a: any) {
  await publishInsightArticle(a.id)
  alert('已发布')
  await loadArticles()
}

async function handleWithdraw(a: any) {
  const reason = prompt('撤回原因')
  if (!reason) return
  await withdrawInsightArticle(a.id, reason)
  alert('已撤回')
  await loadArticles()
}

// 编辑/新建文章 Dialog
const articleDialogFor = ref<any | null>(null)
const showArticleDialog = ref(false)
const articleEditorSaving = ref(false)
const articleForm = ref({
  slug: '', lang: 'zh-CN', categoryId: '', authorId: '', topicId: '' as string,
  title: '', summary: '', bodyMarkdown: '', coverImage: '',
  isFeatured: 0, isBreaking: 0, readingTimeMin: 0, wordCount: 0,
  seoTitle: '', seoDescription: '', noindex: 0,
})

async function openArticleEditor(a?: any) {
  await loadCategories(); await loadAuthors(); await loadTopics()
  showArticleDialog.value = true
  if (a) {
    articleDialogFor.value = a
    articleForm.value = {
      slug: a.slug || '', lang: a.lang || 'zh-CN',
      categoryId: a.categoryId || '', authorId: a.authorId || '', topicId: a.topicId || '',
      title: a.title || '', summary: a.summary || '', bodyMarkdown: a.bodyMarkdown || a.bodyHtml || '',
      coverImage: a.coverImage || '',
      isFeatured: a.isFeatured ? 1 : 0, isBreaking: a.isBreaking ? 1 : 0,
      readingTimeMin: a.readingTimeMin || 0, wordCount: a.wordCount || 0,
      seoTitle: a.seoTitle || '', seoDescription: a.seoDescription || '',
      noindex: a.noindex ? 1 : 0,
    }
  } else {
    articleDialogFor.value = null
    articleForm.value = {
      slug: '', lang: 'zh-CN', categoryId: '', authorId: '', topicId: '',
      title: '', summary: '', bodyMarkdown: '', coverImage: '',
      isFeatured: 0, isBreaking: 0, readingTimeMin: 0, wordCount: 0,
      seoTitle: '', seoDescription: '', noindex: 0,
    }
  }
}

async function saveArticle() {
  articleEditorSaving.value = true
  try {
    if (articleDialogFor.value) {
      await updateInsightArticle(articleDialogFor.value.id, articleForm.value)
    } else {
      await createInsightArticle(articleForm.value)
    }
    alert('已保存')
    showArticleDialog.value = false
    articleDialogFor.value = null
    await loadArticles()
  } finally { articleEditorSaving.value = false }
}

// ============================================================
// 5. AI WORKBENCH
// ============================================================

const providers = ref<InsightAiProvider[]>([])
const loadingProviders = ref(false)

const aiForArticle = ref<any>(null)
const aiTask = ref<'summary' | 'classify' | 'seo'>('summary')
const aiProcessingId = ref('')
const aiOutput = ref('')
const aiTokens = ref(0)
const aiLoading = ref(false)

async function loadProviders() {
  loadingProviders.value = true
  try { providers.value = (await fetchAdminInsightProviders()).providers } catch (e) { console.warn(e) }
  finally { loadingProviders.value = false }
}

async function openAIWorkbench(a: any) {
  aiForArticle.value = a
  aiTask.value = 'summary'
  aiOutput.value = ''
  aiProcessingId.value = ''
  await loadProviders()
}

async function runAI() {
  if (!aiForArticle.value) return
  aiLoading.value = true
  try {
    const r = await callAiOnArticle(aiForArticle.value.id, {
      task: aiTask.value,
      lang: aiForArticle.value.lang || 'zh-CN',
    })
    aiProcessingId.value = r.processing_id
    aiOutput.value = r.output
    aiTokens.value = r.tokens_used || 0
  } catch (e) {
    alert('AI 调用失败：' + (e as Error).message)
  } finally { aiLoading.value = false }
}

async function confirmAI() {
  if (!aiProcessingId.value) { alert('请先运行 AI'); return }
  await confirmAiProcessing(aiProcessingId.value, aiOutput.value || undefined)
  alert('已确认并保存')
  aiForArticle.value = null
  aiProcessingId.value = ''
  aiOutput.value = ''
  await loadArticles()
}

// ============================================================
// 6. TAXONOMY
// ============================================================

const categories = ref<InsightCategory[]>([])
const tags = ref<InsightTag[]>([])
const topics = ref<InsightTopic[]>([])
const authors = ref<InsightAuthor[]>([])

async function loadCategories() {
  try { categories.value = (await fetchAdminInsightCategories()).categories } catch { /* noop */ }
}
async function loadTags() {
  try { tags.value = (await fetchAdminInsightTags()).tags } catch { /* noop */ }
}
async function loadTopics() {
  try { topics.value = (await fetchAdminInsightTopics()).topics } catch { /* noop */ }
}
async function loadAuthors() {
  try { authors.value = (await fetchAdminInsightAuthors()).authors } catch { /* noop */ }
}

async function loadAllTaxonomy() {
  await Promise.allSettled([loadCategories(), loadTags(), loadTopics(), loadAuthors()])
}

// ============================================================
// 7. AD SLOTS + SETTINGS
// ============================================================

const adSlots = ref<InsightAdSlot[]>([])
const loadingAdSlots = ref(false)

async function loadAdSlots() {
  loadingAdSlots.value = true
  try { adSlots.value = (await fetchAdminInsightAdSlots()).slots } catch { /* noop */ }
  finally { loadingAdSlots.value = false }
}

// ============ 切换 Tab 时懒加载 ============
async function onTabChange(t: TabKey) {
  currentTab.value = t
  if (t === 'dashboard') await loadStats()
  else if (t === 'sources') await loadSources()
  else if (t === 'discovery') await loadDiscoveryItems()
  else if (t === 'articles') await loadArticles()
  else if (t === 'ai_workbench') await loadProviders()
  else if (t === 'taxonomy') await loadAllTaxonomy()
  else if (t === 'ad_settings') await loadAdSlots()
}
</script>

<template>
  <div v-if="!ready" class="p-8 text-center text-slate-500">加载中…</div>
  <div v-else class="p-4">
    <h2 class="text-xl font-bold mb-4">AI INSIGHT 运营后台</h2>

    <!-- Tabs -->
    <div class="flex gap-2 mb-4 border-b border-slate-200 flex-wrap">
      <button v-for="t in tabs" :key="t.key"
        @click="onTabChange(t.key)"
        :class="['px-3 py-1.5 text-sm font-medium border-b-2 transition',
                 currentTab === t.key ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700']">
        {{ t.label }}
      </button>
    </div>

    <!-- ============ 1. DASHBOARD ============ -->
    <div v-if="currentTab === 'dashboard'">
      <div v-if="loadingStats" class="text-slate-500 text-sm">加载中…</div>
      <template v-else-if="stats">
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <div class="p-4 bg-white border border-slate-200 rounded-lg">
            <div class="text-xs text-slate-500 mb-1">文章总数</div>
            <div class="text-2xl font-bold">{{ stats.totalArticles }}</div>
          </div>
          <div class="p-4 bg-white border border-slate-200 rounded-lg">
            <div class="text-xs text-slate-500 mb-1">已发布</div>
            <div class="text-2xl font-bold text-green-600">{{ stats.publishedArticles }}</div>
          </div>
          <div class="p-4 bg-white border border-slate-200 rounded-lg">
            <div class="text-xs text-slate-500 mb-1">待审核</div>
            <div class="text-2xl font-bold text-yellow-600">{{ stats.pendingReview }}</div>
          </div>
          <div class="p-4 bg-white border border-slate-200 rounded-lg">
            <div class="text-xs text-slate-500 mb-1">活跃来源</div>
            <div class="text-2xl font-bold text-blue-600">{{ stats.activeSources }}</div>
          </div>
          <div class="p-4 bg-white border border-slate-200 rounded-lg">
            <div class="text-xs text-slate-500 mb-1">今日阅读</div>
            <div class="text-2xl font-bold">{{ stats.todayViews }}</div>
          </div>
        </div>

        <h4 class="font-semibold text-sm text-slate-700 mb-2">按状态分布</h4>
        <div class="overflow-x-auto mb-5">
          <table class="w-full text-sm bg-white border border-slate-200 rounded">
            <thead class="bg-slate-50 text-left">
              <tr><th class="px-3 py-2">状态</th><th class="px-3 py-2">数量</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in stats.byStatus" :key="row.status" class="border-t border-slate-100">
                <td class="px-3 py-2">
                  <span :class="['px-2 py-0.5 rounded text-xs font-medium', articleStatusBadge(row.status)]">
                    {{ row.status }}
                  </span>
                </td>
                <td class="px-3 py-2 font-medium">{{ row.count }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h4 class="font-semibold text-sm text-slate-700 mb-2">按栏目分布</h4>
        <div class="overflow-x-auto mb-5">
          <table class="w-full text-sm bg-white border border-slate-200 rounded">
            <thead class="bg-slate-50 text-left">
              <tr><th class="px-3 py-2">栏目</th><th class="px-3 py-2">数量</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in stats.byCategory" :key="row.categoryId" class="border-t border-slate-100">
                <td class="px-3 py-2">{{ row.nameZh || row.nameEn }}</td>
                <td class="px-3 py-2 font-medium">{{ row.count }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <h4 class="font-semibold text-sm text-slate-700 mb-2">按语言分布</h4>
        <div class="overflow-x-auto">
          <table class="w-full text-sm bg-white border border-slate-200 rounded">
            <thead class="bg-slate-50 text-left">
              <tr><th class="px-3 py-2">语言</th><th class="px-3 py-2">数量</th></tr>
            </thead>
            <tbody>
              <tr v-for="row in stats.byLang" :key="row.lang" class="border-t border-slate-100">
                <td class="px-3 py-2">{{ row.lang }}</td>
                <td class="px-3 py-2 font-medium">{{ row.count }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
      <div v-else class="text-slate-400 text-sm">无数据</div>
    </div>

    <!-- ============ 2. SOURCES ============ -->
    <div v-if="currentTab === 'sources'">
      <div class="mb-3 flex items-center gap-2">
        <button @click="showSourceDialog = true" class="text-xs px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded">+ 添加来源</button>
        <button @click="loadSources" class="text-xs px-2 py-1 bg-slate-100 rounded">刷新</button>
      </div>
      <div v-if="loadingSources" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">来源</th>
              <th class="px-3 py-2">类型</th>
              <th class="px-3 py-2">总数</th>
              <th class="px-3 py-2">状态</th>
              <th class="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in sources" :key="s.id" class="border-t border-slate-100">
              <td class="px-3 py-2">
                {{ s.name }}
                <a :href="s.websiteUrl" target="_blank" class="ml-2 text-blue-500 text-xs">🔗</a>
              </td>
              <td class="px-3 py-2">{{ s.sourceType }}</td>
              <td class="px-3 py-2 text-xs">{{ s.totalItems }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs font-medium', s.enabled ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600']">
                  {{ s.enabled ? '启用' : '停用' }}
                </span>
                <div v-if="s.lastError" class="text-xs text-red-500 mt-1 truncate max-w-[240px]" :title="s.lastError">⚠ {{ s.lastError }}</div>
              </td>
              <td class="px-3 py-2 flex gap-2 flex-wrap">
                <button @click="handleToggleSource(s)" class="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">
                  {{ s.enabled ? '停用' : '启用' }}
                </button>
                <button @click="handleTriggerSource(s)" class="text-xs px-2 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded">手动采集</button>
              </td>
            </tr>
            <tr v-if="sources.length === 0">
              <td colspan="5" class="px-3 py-4 text-center text-slate-400">暂无来源。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============ ADD SOURCE DIALOG ============ -->
    <div v-if="showSourceDialog"
      class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"
      @click.self="showSourceDialog = false">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full p-4">
        <h3 class="font-bold mb-3">添加来源</h3>
        <div class="space-y-3 text-sm">
          <div>
            <label class="block text-xs text-slate-600 mb-1">名称 *</label>
            <input v-model="sourceForm.name" class="w-full border rounded px-2 py-1.5" required />
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">Slug *</label>
            <input v-model="sourceForm.slug" class="w-full border rounded px-2 py-1.5" required />
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">类型</label>
            <select v-model="sourceForm.sourceType" class="w-full border rounded px-2 py-1.5">
              <option value="rss">rss</option><option value="api">api</option>
              <option value="blog">blog</option><option value="official_news">official_news</option>
              <option value="arxiv">arxiv</option>
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">Website URL *</label>
            <input v-model="sourceForm.websiteUrl" class="w-full border rounded px-2 py-1.5" required />
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">Feed URL</label>
            <input v-model="sourceForm.feedUrl" class="w-full border rounded px-2 py-1.5" />
          </div>
        </div>
        <div class="flex justify-end gap-2 mt-4">
          <button @click="showSourceDialog = false" class="text-xs px-3 py-1.5 bg-slate-100 rounded">取消</button>
          <button @click="submitSource" class="text-xs px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded">确认</button>
        </div>
      </div>
    </div>

    <!-- ============ 3. DISCOVERY ============ -->
    <div v-if="currentTab === 'discovery'">
      <div class="mb-3 flex items-center gap-2 flex-wrap">
        <select v-model="discoveryFilter" class="text-sm border rounded px-2 py-1">
          <option value="">全部状态</option>
          <option value="new">new</option>
          <option value="processing">processing</option>
          <option value="promoted">promoted</option>
          <option value="failed">failed</option>
        </select>
        <button @click="loadDiscoveryItems" class="text-xs px-2 py-1 bg-slate-100 rounded">刷新</button>
      </div>
      <div v-if="loadingDiscovery" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">来源</th>
              <th class="px-3 py-2">标题 / 链接</th>
              <th class="px-3 py-2">状态</th>
              <th class="px-3 py-2">采集时间</th>
              <th class="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in discoveryItems" :key="item.id" class="border-t border-slate-100">
              <td class="px-3 py-2 text-xs">{{ item.source?.name || item.sourceId }}</td>
              <td class="px-3 py-2 max-w-[320px]">
                <a :href="item.externalUrl" target="_blank" class="text-blue-500 hover:underline truncate block">
                  {{ item.externalTitle || '(无标题)' }}
                </a>
                <div class="text-xs text-slate-400 truncate">{{ item.externalSummary }}</div>
              </td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs font-medium',
                  item.discoveryStatus === 'promoted' ? 'bg-green-100 text-green-700' :
                  item.discoveryStatus === 'failed' ? 'bg-red-100 text-red-700' :
                  item.discoveryStatus === 'processing' ? 'bg-yellow-100 text-yellow-700' :
                  'bg-slate-100 text-slate-600']">
                  {{ item.discoveryStatus }}
                </span>
              </td>
              <td class="px-3 py-2 text-xs">{{ new Date(item.collectedAt).toLocaleDateString() }}</td>
              <td class="px-3 py-2">
                <button v-if="item.discoveryStatus !== 'promoted'"
                  @click="openPromoteDialog(item)"
                  class="text-xs px-2 py-1 bg-purple-500 hover:bg-purple-600 text-white rounded">
                  ✨ Promote
                </button>
                <span v-else class="text-xs text-slate-400">已发布</span>
              </td>
            </tr>
            <tr v-if="discoveryItems.length === 0">
              <td colspan="5" class="px-3 py-4 text-center text-slate-400">暂无发现。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============ PROMOTE DIALOG ============ -->
    <div v-if="promoteDialogFor"
      class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"
      @click.self="promoteDialogFor = null">
      <div class="bg-white rounded-lg shadow-xl max-w-lg w-full p-4">
        <h3 class="font-bold mb-3">Promote 为文章</h3>
        <div class="space-y-3 text-sm">
          <div>
            <label class="block text-xs text-slate-600 mb-1">标题</label>
            <input v-model="promoteForm.title" class="w-full border rounded px-2 py-1.5" />
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">摘要</label>
            <textarea v-model="promoteForm.summary" rows="2" class="w-full border rounded px-2 py-1.5"></textarea>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-600 mb-1">语言</label>
              <select v-model="promoteForm.lang" class="w-full border rounded px-2 py-1.5">
                <option value="zh-CN">zh-CN</option><option value="en">en</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">栏目</label>
              <select v-model="promoteForm.categoryId" class="w-full border rounded px-2 py-1.5">
                <option value="">--</option>
                <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.nameZh || c.nameEn }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">作者</label>
              <select v-model="promoteForm.authorId" class="w-full border rounded px-2 py-1.5">
                <option value="">--</option>
                <option v-for="a in authors" :key="a.id" :value="a.id">{{ a.displayNameZh || a.displayNameEn }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">专题</label>
              <select v-model="promoteForm.topicId" class="w-full border rounded px-2 py-1.5">
                <option value="">--</option>
                <option v-for="t in topics" :key="t.id" :value="t.id">{{ t.titleZh || t.titleEn }}</option>
              </select>
            </div>
          </div>
        </div>
        <div class="flex justify-end gap-2 mt-4">
          <button @click="promoteDialogFor = null" class="text-xs px-3 py-1.5 bg-slate-100 rounded">取消</button>
          <button @click="confirmPromote" class="text-xs px-3 py-1.5 bg-purple-500 hover:bg-purple-600 text-white rounded">确认 Promote</button>
        </div>
      </div>
    </div>

    <!-- ============ 4. ARTICLES ============ -->
    <div v-if="currentTab === 'articles'">
      <div class="mb-3 flex items-center gap-2 flex-wrap">
        <select v-model="articleStatusFilter" class="text-sm border rounded px-2 py-1">
          <option value="">全部状态</option>
          <option value="drafted">drafted</option>
          <option value="fact_check">fact_check</option>
          <option value="reviewed">reviewed</option>
          <option value="published">published</option>
          <option value="withdrawn">withdrawn</option>
        </select>
        <input v-model="articleQ" placeholder="搜索标题" class="text-sm border rounded px-2 py-1 w-40" />
        <button @click="loadArticles" class="text-xs px-2 py-1 bg-blue-500 text-white rounded">查询</button>
        <button @click="openArticleEditor()" class="text-xs px-3 py-1 bg-green-500 hover:bg-green-600 text-white rounded">+ 新建文章</button>
      </div>
      <div v-if="loadingArticles" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">标题 / Slug</th>
              <th class="px-3 py-2">语言</th>
              <th class="px-3 py-2">状态</th>
              <th class="px-3 py-2">阅读</th>
              <th class="px-3 py-2">发布时间</th>
              <th class="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in articles" :key="a.id" class="border-t border-slate-100">
              <td class="px-3 py-2">
                <div class="font-medium truncate max-w-[260px]">{{ a.title }}</div>
                <div class="text-xs text-slate-400">{{ a.slug }}</div>
              </td>
              <td class="px-3 py-2 text-xs">{{ a.lang }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs font-medium', articleStatusBadge(a.articleStatus)]">
                  {{ a.articleStatus }}
                </span>
              </td>
              <td class="px-3 py-2 text-xs">{{ a.viewCount }}</td>
              <td class="px-3 py-2 text-xs">{{ a.publishedAt ? new Date(a.publishedAt).toLocaleDateString() : '—' }}</td>
              <td class="px-3 py-2 flex gap-2 flex-wrap">
                <button @click="openArticleEditor(a)" class="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">编辑</button>
                <button v-if="a.articleStatus === 'drafted'" @click="quickStatus(a, 'fact_check')" class="text-xs px-2 py-1 bg-yellow-500 hover:bg-yellow-600 text-white rounded">送审</button>
                <button v-if="a.articleStatus === 'fact_check'" @click="quickStatus(a, 'reviewed')" class="text-xs px-2 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded">审核通过</button>
                <button v-if="a.articleStatus === 'reviewed'" @click="handlePublish(a)" class="text-xs px-2 py-1 bg-green-500 hover:bg-green-600 text-white rounded">发布</button>
                <button v-if="a.articleStatus === 'published'" @click="handleWithdraw(a)" class="text-xs px-2 py-1 bg-red-500 hover:bg-red-600 text-white rounded">撤回</button>
                <button v-if="a.articleStatus !== 'drafted'" @click="quickStatus(a, 'drafted')" class="text-xs px-2 py-1 bg-slate-200 hover:bg-slate-300 rounded">退回草稿</button>
              </td>
            </tr>
            <tr v-if="articles.length === 0">
              <td colspan="6" class="px-3 py-4 text-center text-slate-400">暂无文章。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============ ARTICLE EDITOR DIALOG ============ -->
    <div v-if="showArticleDialog"
      class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"
      @click.self="showArticleDialog = false">
      <div class="bg-white rounded-lg shadow-xl max-w-3xl w-full max-h-[90vh] flex flex-col">
        <div class="px-4 py-3 border-b flex items-center justify-between">
          <h3 class="font-bold">{{ articleDialogFor ? '编辑文章' : '新建文章' }}</h3>
          <button @click="showArticleDialog = false" class="text-slate-500 hover:text-slate-800">✕</button>
        </div>
        <div class="flex-1 overflow-auto p-4 space-y-4 text-sm">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-600 mb-1">Title *</label>
              <input v-model="articleForm.title" class="w-full border rounded px-2 py-1.5" />
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">Slug *</label>
              <input v-model="articleForm.slug" class="w-full border rounded px-2 py-1.5" />
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">Language</label>
              <select v-model="articleForm.lang" class="w-full border rounded px-2 py-1.5">
                <option value="zh-CN">zh-CN</option><option value="en">en</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">栏目</label>
              <select v-model="articleForm.categoryId" class="w-full border rounded px-2 py-1.5">
                <option value="">--</option>
                <option v-for="c in categories" :key="c.id" :value="c.id">{{ c.nameZh || c.nameEn }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">作者</label>
              <select v-model="articleForm.authorId" class="w-full border rounded px-2 py-1.5">
                <option value="">--</option>
                <option v-for="a in authors" :key="a.id" :value="a.id">{{ a.displayNameZh || a.displayNameEn }}</option>
              </select>
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">专题</label>
              <select v-model="articleForm.topicId" class="w-full border rounded px-2 py-1.5">
                <option value="">--</option>
                <option v-for="t in topics" :key="t.id" :value="t.id">{{ t.titleZh || t.titleEn }}</option>
              </select>
            </div>
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">摘要</label>
            <textarea v-model="articleForm.summary" rows="2" class="w-full border rounded px-2 py-1.5"></textarea>
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">正文 Markdown</label>
            <textarea v-model="articleForm.bodyMarkdown" rows="8" class="w-full border rounded px-2 py-1.5 font-mono text-xs"></textarea>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-600 mb-1">封面图 URL</label>
              <input v-model="articleForm.coverImage" class="w-full border rounded px-2 py-1.5" />
            </div>
            <div class="flex items-center gap-3 pt-5">
              <label class="inline-flex items-center gap-1 text-xs text-slate-600">
                <input type="checkbox" :checked="articleForm.isFeatured === 1" @change="articleForm.isFeatured = ($event.target as HTMLInputElement).checked ? 1 : 0" /> 精选
              </label>
              <label class="inline-flex items-center gap-1 text-xs text-slate-600">
                <input type="checkbox" :checked="articleForm.isBreaking === 1" @change="articleForm.isBreaking = ($event.target as HTMLInputElement).checked ? 1 : 0" /> 快讯
              </label>
              <label class="inline-flex items-center gap-1 text-xs text-slate-600">
                <input type="checkbox" :checked="articleForm.noindex === 1" @change="articleForm.noindex = ($event.target as HTMLInputElement).checked ? 1 : 0" /> noindex
              </label>
            </div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-600 mb-1">SEO Title</label>
              <input v-model="articleForm.seoTitle" class="w-full border rounded px-2 py-1.5" />
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">SEO Description</label>
              <input v-model="articleForm.seoDescription" class="w-full border rounded px-2 py-1.5" />
            </div>
          </div>
        </div>
        <div class="px-4 py-3 border-t flex justify-end gap-2">
          <button @click="showArticleDialog = false" class="text-xs px-3 py-1.5 bg-slate-100 rounded">取消</button>
          <button @click="saveArticle" :disabled="articleEditorSaving"
            class="text-xs px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded disabled:opacity-50">
            {{ articleEditorSaving ? '保存中…' : '保存' }}
          </button>
        </div>
      </div>
    </div>

    <!-- ============ 5. AI WORKBENCH ============ -->
    <div v-if="currentTab === 'ai_workbench'">
      <p class="text-sm text-slate-500 mb-3">选择一篇文章调用 AI 生成摘要/分类/SEO，人工确认后保存。</p>

      <div class="mb-3 flex items-center gap-2">
        <select v-model="articleQ" class="text-sm border rounded px-2 py-1 w-40" placeholder="搜索文章">
        </select>
        <button @click="loadArticles" class="text-xs px-2 py-1 bg-slate-100 rounded">刷新文章列表</button>
      </div>

      <table class="w-full text-sm mb-5">
        <thead class="bg-slate-50 text-left">
          <tr>
            <th class="px-3 py-2">标题</th>
            <th class="px-3 py-2">状态</th>
            <th class="px-3 py-2">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="a in articles.slice(0, 15)" :key="a.id" class="border-t border-slate-100">
            <td class="px-3 py-2 font-medium truncate max-w-[320px]">{{ a.title }}</td>
            <td class="px-3 py-2">
              <span :class="['px-2 py-0.5 rounded text-xs font-medium', articleStatusBadge(a.articleStatus)]">{{ a.articleStatus }}</span>
            </td>
            <td class="px-3 py-2">
              <button @click="openAIWorkbench(a)" class="text-xs px-2 py-1 bg-purple-500 hover:bg-purple-600 text-white rounded">🤖 AI 处理</button>
            </td>
          </tr>
        </tbody>
      </table>

      <!-- AI Output Panel -->
      <div v-if="aiForArticle" class="border border-slate-200 rounded p-4 bg-slate-50">
        <h4 class="font-semibold text-sm mb-2">AI 工作台 — {{ aiForArticle.title }}</h4>
        <div class="flex items-center gap-2 mb-3 flex-wrap">
          <label class="text-xs text-slate-600">任务：</label>
          <select v-model="aiTask" class="text-sm border rounded px-2 py-1">
            <option value="summary">生成摘要</option>
            <option value="classify">智能分类</option>
            <option value="seo">SEO 建议</option>
          </select>
          <button @click="runAI" :disabled="aiLoading"
            class="text-xs px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded disabled:opacity-50">
            {{ aiLoading ? '运行中…' : '运行 AI' }}
          </button>
          <span v-if="aiTokens" class="text-xs text-slate-500">tokens: {{ aiTokens }}</span>
        </div>
        <div class="mb-3">
          <label class="block text-xs text-slate-600 mb-1">AI 输出（可编辑）</label>
          <textarea v-model="aiOutput" rows="8" class="w-full border rounded px-2 py-1.5 font-mono text-xs"></textarea>
        </div>
        <div class="flex gap-2">
          <button @click="confirmAI" :disabled="!aiProcessingId"
            class="text-xs px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded disabled:opacity-50">
            ✅ 确认保存
          </button>
          <button @click="aiForArticle = null; aiProcessingId = ''; aiOutput = ''" class="text-xs px-3 py-1.5 bg-slate-100 rounded">关闭</button>
        </div>
      </div>

      <div v-else class="text-slate-400 text-sm">请从上方表格选择一篇文章开始 AI 辅助编辑。</div>
    </div>

    <!-- ============ 6. TAXONOMY ============ -->
    <div v-if="currentTab === 'taxonomy'">
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- 分类 -->
        <section class="border border-slate-200 rounded p-4">
          <h4 class="font-semibold text-sm text-slate-700 mb-3">栏目 ({{ categories.length }})</h4>
          <table class="w-full text-xs">
            <thead class="bg-slate-50 text-left">
              <tr><th class="px-2 py-1">Slug</th><th class="px-2 py-1">中/英</th><th class="px-2 py-1">排序</th></tr>
            </thead>
            <tbody>
              <tr v-for="c in categories" :key="c.id" class="border-t border-slate-100">
                <td class="px-2 py-1 font-mono">{{ c.slug }}</td>
                <td class="px-2 py-1">{{ c.nameZh }} / {{ c.nameEn }}</td>
                <td class="px-2 py-1">{{ c.sortOrder }}</td>
              </tr>
              <tr v-if="categories.length === 0"><td colspan="3" class="px-2 py-3 text-center text-slate-400">暂无</td></tr>
            </tbody>
          </table>
        </section>

        <!-- 标签 -->
        <section class="border border-slate-200 rounded p-4">
          <h4 class="font-semibold text-sm text-slate-700 mb-3">标签 ({{ tags.length }})</h4>
          <table class="w-full text-xs">
            <thead class="bg-slate-50 text-left">
              <tr><th class="px-2 py-1">Slug</th><th class="px-2 py-1">中/英</th><th class="px-2 py-1">使用次数</th></tr>
            </thead>
            <tbody>
              <tr v-for="t in tags" :key="t.id" class="border-t border-slate-100">
                <td class="px-2 py-1 font-mono">{{ t.slug }}</td>
                <td class="px-2 py-1">{{ t.nameZh }} / {{ t.nameEn }}</td>
                <td class="px-2 py-1">{{ t.usageCount }}</td>
              </tr>
              <tr v-if="tags.length === 0"><td colspan="3" class="px-2 py-3 text-center text-slate-400">暂无</td></tr>
            </tbody>
          </table>
        </section>

        <!-- 专题 -->
        <section class="border border-slate-200 rounded p-4">
          <h4 class="font-semibold text-sm text-slate-700 mb-3">专题 ({{ topics.length }})</h4>
          <table class="w-full text-xs">
            <thead class="bg-slate-50 text-left">
              <tr><th class="px-2 py-1">Slug</th><th class="px-2 py-1">标题</th><th class="px-2 py-1">文章数</th><th class="px-2 py-1">精选</th></tr>
            </thead>
            <tbody>
              <tr v-for="t in topics" :key="t.id" class="border-t border-slate-100">
                <td class="px-2 py-1 font-mono">{{ t.slug }}</td>
                <td class="px-2 py-1">{{ t.titleZh || t.titleEn }}</td>
                <td class="px-2 py-1">{{ t.articleCount }}</td>
                <td class="px-2 py-1">{{ t.isFeatured ? '⭐' : '' }}</td>
              </tr>
              <tr v-if="topics.length === 0"><td colspan="4" class="px-2 py-3 text-center text-slate-400">暂无</td></tr>
            </tbody>
          </table>
        </section>

        <!-- 作者 -->
        <section class="border border-slate-200 rounded p-4">
          <h4 class="font-semibold text-sm text-slate-700 mb-3">作者 ({{ authors.length }})</h4>
          <table class="w-full text-xs">
            <thead class="bg-slate-50 text-left">
              <tr><th class="px-2 py-1">Slug</th><th class="px-2 py-1">显示名</th><th class="px-2 py-1">角色</th></tr>
            </thead>
            <tbody>
              <tr v-for="a in authors" :key="a.id" class="border-t border-slate-100">
                <td class="px-2 py-1 font-mono">{{ a.slug }}</td>
                <td class="px-2 py-1">{{ a.displayNameZh || a.displayNameEn }}</td>
                <td class="px-2 py-1">{{ a.role }}</td>
              </tr>
              <tr v-if="authors.length === 0"><td colspan="3" class="px-2 py-3 text-center text-slate-400">暂无</td></tr>
            </tbody>
          </table>
        </section>
      </div>
    </div>

    <!-- ============ 7. AD SLOTS + SETTINGS ============ -->
    <div v-if="currentTab === 'ad_settings'">
      <div class="mb-3">
        <button @click="loadAdSlots" class="text-xs px-2 py-1 bg-slate-100 rounded">刷新</button>
      </div>
      <h4 class="font-semibold text-sm text-slate-700 mb-2">广告位</h4>
      <div v-if="loadingAdSlots" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto mb-5">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">Slot Key</th>
              <th class="px-3 py-2">名称</th>
              <th class="px-3 py-2">位置</th>
              <th class="px-3 py-2">页面</th>
              <th class="px-3 py-2">活跃</th>
              <th class="px-3 py-2">赞助</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in adSlots" :key="s.id" class="border-t border-slate-100">
              <td class="px-3 py-2 font-mono">{{ s.slotKey }}</td>
              <td class="px-3 py-2">{{ s.slotNameZh || s.slotNameEn }}</td>
              <td class="px-3 py-2 text-xs">{{ s.position }}</td>
              <td class="px-3 py-2 text-xs">{{ s.pageType }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs', s.isActive ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600']">
                  {{ s.isActive ? '启用' : '停用' }}
                </span>
              </td>
              <td class="px-3 py-2 text-xs">{{ s.isSponsored ? s.sponsorName || 'sponsored' : '—' }}</td>
            </tr>
            <tr v-if="adSlots.length === 0">
              <td colspan="6" class="px-3 py-4 text-center text-slate-400">暂无广告位。</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h4 class="font-semibold text-sm text-slate-700 mb-2">AI Providers</h4>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">名称</th>
              <th class="px-3 py-2">类型</th>
              <th class="px-3 py-2">Model</th>
              <th class="px-3 py-2">默认</th>
              <th class="px-3 py-2">启用</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in providers" :key="p.id" class="border-t border-slate-100">
              <td class="px-3 py-2">{{ p.name }}</td>
              <td class="px-3 py-2 text-xs">{{ p.providerType }}</td>
              <td class="px-3 py-2 font-mono text-xs">{{ p.modelName }}</td>
              <td class="px-3 py-2">{{ p.isDefault ? '⭐' : '' }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs', p.enabled ? 'bg-green-100 text-green-700' : 'bg-slate-200 text-slate-600']">
                  {{ p.enabled ? '启用' : '停用' }}
                </span>
              </td>
            </tr>
            <tr v-if="providers.length === 0">
              <td colspan="5" class="px-3 py-4 text-center text-slate-400">暂无 Provider。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
