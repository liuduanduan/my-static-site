<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  Search, ChevronLeft, ChevronRight, AlertCircle, SearchX, Filter, RefreshCw,
} from '@lucide/vue'
import DiscoveryCard from '@/components/discovery/DiscoveryCard.vue'
import {
  fetchDiscoverProblems,
  fetchDiscoverSources,
  type ContentType,
  type DiscoverListParams,
  type DiscoverListResponse,
  type PublicDiscoverSourcesListItem,
} from '@/api/discovery'
import { ApiError } from '@/api/client'
import { useSeo } from '@/composables/useSeo'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const items = ref<DiscoverListResponse['items']>([])
const pagination = ref({ page: 1, limit: 12, total: 0 })
const loading = ref(true)
const error = ref('')
const sources = ref<PublicDiscoverSourcesListItem[]>([])

const page = computed(() => {
  const value = Number(route.query.page)
  return Number.isInteger(value) && value > 0 ? value : 1
})

const totalPages = computed(() =>
  Math.max(1, Math.ceil(pagination.value.total / pagination.value.limit))
)

const filters = computed(() => ({
  q: typeof route.query.q === 'string' ? route.query.q : '',
  language: typeof route.query.language === 'string' ? route.query.language : '',
  source_id: typeof route.query.source_id === 'string' ? route.query.source_id : '',
  category_slug: typeof route.query.category_slug === 'string' ? route.query.category_slug : '',
  content_type: route.query.content_type as ContentType | undefined,
  sort: (route.query.sort as DiscoverListParams['sort']) ?? 'source_score',
}))

const searchDraft = ref(filters.value.q)
watch(() => filters.value.q, (v) => { searchDraft.value = v })

useSeo(() => ({
  title: t('discover.problemsTitle', '问题发现'),
  description: t('discover.problemsDescription', '来自全球真实来源的问题内容，已由 SOLVE ONE 编辑整理。'),
  path: '/discover/problems',
  type: 'website',
}))

const sortOptions: { value: NonNullable<DiscoverListParams['sort']>; label: string }[] = [
  { value: 'source_score', label: t('discover.sort.sourceScore', '来源热度') },
  { value: 'published_at', label: t('discover.sort.publishedAt', '最新发布') },
  { value: 'view_count', label: t('discover.sort.viewCount', '浏览最多') },
  { value: 'created_at', label: t('discover.sort.createdAt', '最新收录') },
]

const contentTypeOptions: { value: ContentType; label: string }[] = [
  { value: 'raw_external', label: t('discover.contentType.rawExternal', '原始外部') },
  { value: 'imported_external', label: t('discover.contentType.importedExternal', '已导入') },
  { value: 'solvedited', label: t('discover.contentType.solvedEdited', 'SOLVE ONE 编辑') },
  { value: 'solveoriginal', label: t('discover.contentType.solveOriginal', '原创') },
]

function serialize(nextOverrides: Partial<typeof filters.value> = {}, nextPage?: number) {
  const merged = { ...filters.value, ...nextOverrides }
  const query: Record<string, string> = {}
  if (merged.q) query.q = merged.q
  if (merged.language) query.language = merged.language
  if (merged.source_id) query.source_id = merged.source_id
  if (merged.category_slug) query.category_slug = merged.category_slug
  if (merged.content_type) query.content_type = merged.content_type
  if (merged.sort && merged.sort !== 'source_score') query.sort = merged.sort
  const resolvedPage = nextPage ?? page.value
  if (resolvedPage > 1) query.page = String(resolvedPage)
  return query
}

function applyFilters(overrides: Partial<typeof filters.value>) {
  router.push({ name: 'discover-problems', query: serialize(overrides, 1) })
}

function goPage(target: number) {
  if (target < 1 || target > totalPages.value) return
  router.push({ name: 'discover-problems', query: serialize({}, target) })
}

function resetAll() {
  router.push({ name: 'discover-problems' })
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchDiscoverProblems({
      page: page.value,
      limit: 12,
      q: filters.value.q || undefined,
      language: filters.value.language || undefined,
      source_id: filters.value.source_id || undefined,
      category_slug: filters.value.category_slug || undefined,
      content_type: filters.value.content_type,
      sort: filters.value.sort,
    })
    items.value = result.items
    pagination.value = { page: result.page, limit: result.limit, total: result.total }
  } catch (caught) {
    error.value = caught instanceof ApiError ? caught.message : t('common.error')
  } finally {
    loading.value = false
  }
}

async function loadSources() {
  try {
    const result = await fetchDiscoverSources()
    sources.value = result.sources.filter((s) => s.permissionStatus !== 'rejected' && s.permissionStatus !== 'takedown')
  } catch {
    // 失败不阻塞主列表
  }
}

function submitSearch() {
  applyFilters({ q: searchDraft.value.trim() })
}

watch(() => route.query, load, { immediate: true })
loadSources()
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="mb-6">
        <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)]">
          {{ t('discover.problemsTitle', '问题发现') }}
        </h1>
        <p class="mt-2 text-[var(--color-text-soft)]">{{ t('discover.problemsSubtitle', '来自全球真实来源的问题内容，已由 SOLVE ONE 编辑整理与分类。') }}</p>
      </header>

      <!-- 筛选器 -->
      <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-4 sm:p-5 mb-6">
        <div class="flex items-center gap-2 text-sm font-medium text-[var(--color-text)] mb-3">
          <Filter :size="15" />
          {{ t('discover.filters.title', '筛选') }}
        </div>

        <!-- 搜索 -->
        <div class="flex items-center gap-2 bg-white border border-[var(--color-border)] rounded-lg px-3 py-2 mb-4 focus-within:border-[var(--color-primary-600)]">
          <Search :size="16" class="text-[var(--color-text-soft)] shrink-0" />
          <input
            v-model="searchDraft"
            type="search"
            class="flex-1 text-sm bg-transparent focus:outline-none"
            :placeholder="t('discover.filters.searchPlaceholder', '搜索标题、描述或标签…')"
            @keyup.enter="submitSearch"
          />
          <button
            type="button"
            class="text-xs px-2.5 py-1 rounded-md bg-[var(--color-primary-600)] text-white hover:bg-[var(--color-primary-700)]"
            @click="submitSearch"
          >{{ t('common.search') }}</button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <!-- 排序 -->
          <label class="block">
            <span class="block text-[11px] font-medium text-[var(--color-text-soft)] mb-1">{{ t('discover.filters.sort', '排序') }}</span>
            <select
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none"
              :value="filters.sort"
              @change="applyFilters({ sort: ($event.target as HTMLSelectElement).value as any, page: 1 } as any)"
            >
              <option v-for="opt in sortOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
          </label>

          <!-- 语言 -->
          <label class="block">
            <span class="block text-[11px] font-medium text-[var(--color-text-soft)] mb-1">{{ t('discover.filters.language', '语言') }}</span>
            <select
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none"
              :value="filters.language"
              @change="applyFilters({ language: ($event.target as HTMLSelectElement).value })"
            >
              <option value="">{{ t('discover.filters.allLanguages', '全部') }}</option>
              <option value="zh-CN">简体中文</option>
              <option value="en">English</option>
              <option value="ja">日本語</option>
              <option value="ko">한국어</option>
              <option value="vi">Tiếng Việt</option>
              <option value="es">Español</option>
            </select>
          </label>

          <!-- 来源 -->
          <label class="block">
            <span class="block text-[11px] font-medium text-[var(--color-text-soft)] mb-1">{{ t('discover.filters.source', '来源') }}</span>
            <select
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none"
              :value="filters.source_id"
              @change="applyFilters({ source_id: ($event.target as HTMLSelectElement).value })"
            >
              <option value="">{{ t('discover.filters.allSources', '全部来源') }}</option>
              <option v-for="s in sources" :key="s.id" :value="s.id">{{ s.sourceName }}</option>
            </select>
          </label>

          <!-- 内容类型 -->
          <label class="block">
            <span class="block text-[11px] font-medium text-[var(--color-text-soft)] mb-1">{{ t('discover.filters.contentType', '内容类型') }}</span>
            <select
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none"
              :value="filters.content_type ?? ''"
              @change="applyFilters({ content_type: (($event.target as HTMLSelectElement).value || undefined) as ContentType | undefined })"
            >
              <option value="">{{ t('discover.filters.allTypes', '全部类型') }}</option>
              <option v-for="opt in contentTypeOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
            </select>
          </label>
        </div>

        <div v-if="filters.category_slug" class="mt-3 inline-flex items-center gap-2 px-3 py-1.5 bg-[var(--color-bg-soft)] rounded-md text-xs text-[var(--color-text-soft)]">
          {{ t('discover.filters.currentCategory', '当前分类') }}：#{{ filters.category_slug }}
          <button
            type="button"
            class="underline hover:text-[var(--color-text)]"
            @click="applyFilters({ category_slug: '' })"
          >{{ t('discover.filters.clearCategory', '清除') }}</button>
        </div>

        <button
          v-if="filters.q || filters.language || filters.source_id || filters.content_type || filters.category_slug || filters.sort !== 'source_score'"
          type="button"
          class="mt-3 inline-flex items-center gap-1 text-xs text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
          @click="resetAll"
        >
          <RefreshCw :size="12" />
          {{ t('discover.filters.reset', '重置筛选') }}
        </button>
      </div>

      <!-- 结果计数 -->
      <div class="flex items-center justify-between mb-4 text-sm text-[var(--color-text-soft)]">
        <span>{{ t('discover.resultCount', { count: pagination.total }) }}</span>
        <span v-if="totalPages > 1">
          {{ t('discover.pageInfo', { page: pagination.page, total: totalPages }) }}
        </span>
      </div>

      <!-- 加载 -->
      <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
        <div v-for="i in 6" :key="i" class="h-40 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <!-- 错误 -->
      <div
        v-else-if="error"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center"
      >
        <AlertCircle :size="28" class="mx-auto text-red-500 mb-3" />
        <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ error }}</p>
        <button
          type="button"
          class="px-4 py-2 text-sm font-medium text-[var(--color-text)] border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
          @click="load"
        >
          {{ t('common.retry') }}
        </button>
      </div>

      <!-- 空 -->
      <div
        v-else-if="items.length === 0"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-12 text-center"
      >
        <SearchX :size="30" class="mx-auto text-[var(--color-text-soft)] mb-3" />
        <p class="font-medium text-[var(--color-text)] mb-1">{{ t('discover.empty', '暂无匹配内容') }}</p>
        <p class="text-sm text-[var(--color-text-soft)] mb-5">{{ t('discover.emptyHint', '试试调整筛选条件或更换关键词') }}</p>
        <button
          type="button"
          class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
          @click="resetAll"
        >
          <RefreshCw :size="14" />
          {{ t('discover.filters.reset', '重置筛选') }}
        </button>
      </div>

      <!-- 列表 -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <DiscoveryCard v-for="item in items" :key="item.id" :content="item" />
      </div>

      <!-- 分页 -->
      <nav
        v-if="!loading && !error && totalPages > 1"
        class="flex items-center justify-center gap-3 mt-10"
        :aria-label="t('discover.pagination', '分页')"
      >
        <button
          type="button"
          class="inline-flex items-center gap-1 px-3 py-2 text-sm text-[var(--color-text)] bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--color-bg-soft)]"
          :disabled="pagination.page <= 1"
          @click="goPage(pagination.page - 1)"
        >
          <ChevronLeft :size="16" />
          {{ t('common.previous', '上一页') }}
        </button>
        <span class="text-sm text-[var(--color-text-soft)]">
          {{ t('discover.pageInfo', { page: pagination.page, total: totalPages }) }}
        </span>
        <button
          type="button"
          class="inline-flex items-center gap-1 px-3 py-2 text-sm text-[var(--color-text)] bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--color-bg-soft)]"
          :disabled="pagination.page >= totalPages"
          @click="goPage(pagination.page + 1)"
        >
          {{ t('common.next', '下一页') }}
          <ChevronRight :size="16" />
        </button>
      </nav>
    </div>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoverProblemsPage] types OK')
</script>
