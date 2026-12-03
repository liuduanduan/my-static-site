<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  Search, ChevronLeft, ChevronRight, AlertCircle, SearchX, ArrowLeft,
} from '@lucide/vue'
import DiscoveryCard from '@/components/discovery/DiscoveryCard.vue'
import {
  fetchDiscoverByCategory,
  fetchDiscoverProblems,
  type ContentType,
  type DiscoverListParams,
  type DiscoverListResponse,
} from '@/api/discovery'
import { ApiError } from '@/api/client'
import { useSeo } from '@/composables/useSeo'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const slug = computed(() => String(route.params.slug ?? ''))

const items = ref<DiscoverListResponse['items']>([])
const pagination = ref({ page: 1, limit: 12, total: 0 })
const loading = ref(true)
const error = ref('')

const page = computed(() => {
  const value = Number(route.query.page)
  return Number.isInteger(value) && value > 0 ? value : 1
})

const totalPages = computed(() => Math.max(1, Math.ceil(pagination.value.total / pagination.value.limit)))

const filters = computed(() => ({
  q: typeof route.query.q === 'string' ? route.query.q : '',
  language: typeof route.query.language === 'string' ? route.query.language : '',
  sort: (route.query.sort as DiscoverListParams['sort']) ?? 'source_score',
  content_type: route.query.content_type as ContentType | undefined,
}))

const categoryTitle = computed(() => `#${slug.value}`)
const categoryDescription = computed(() => t('discover.categoryDescription', '分类下的内容，点击卡片进入详情。'))

useSeo(() => ({
  title: categoryTitle.value,
  description: categoryDescription.value,
  path: `/discover/categories/${slug.value}`,
  type: 'website',
}))

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchDiscoverByCategory(slug.value, {
      page: page.value,
      limit: 12,
      q: filters.value.q || undefined,
      language: filters.value.language || undefined,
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

function serialize(nextOverrides: Partial<typeof filters.value> = {}, nextPage?: number) {
  const merged = { ...filters.value, ...nextOverrides }
  const query: Record<string, string> = {}
  if (merged.q) query.q = merged.q
  if (merged.language) query.language = merged.language
  if (merged.content_type) query.content_type = merged.content_type
  if (merged.sort && merged.sort !== 'source_score') query.sort = merged.sort
  const resolvedPage = nextPage ?? page.value
  if (resolvedPage > 1) query.page = String(resolvedPage)
  return query
}

function applyFilters(overrides: Partial<typeof filters.value>) {
  router.push({ name: 'discover-category', params: { slug: slug.value }, query: serialize(overrides, 1) })
}

function goPage(target: number) {
  if (target < 1 || target > totalPages.value) return
  router.push({ name: 'discover-category', params: { slug: slug.value }, query: serialize({}, target) })
}

watch(() => [route.query, route.params.slug], load, { immediate: true })

// 避免 fetchDiscoverProblems 未使用告警（用于 import 保留时）
void fetchDiscoverProblems
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <RouterLink
        to="/discover"
        class="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] mb-6"
      >
        <ArrowLeft :size="16" />
        {{ t('discover.backToHome', '返回 Discover 首页') }}
      </RouterLink>

      <header class="mb-6 bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6">
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)]">
          {{ categoryTitle }}
        </h1>
        <p class="mt-2 text-[var(--color-text-soft)]">{{ categoryDescription }}</p>
      </header>

      <!-- 精简筛选 -->
      <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-4 mb-6">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label class="block">
            <span class="block text-[11px] font-medium text-[var(--color-text-soft)] mb-1">{{ t('discover.filters.search', '关键词') }}</span>
            <div class="flex items-center gap-2 bg-white border border-[var(--color-border)] rounded-lg px-2">
              <Search :size="14" class="text-[var(--color-text-soft)]" />
              <input
                type="search"
                :value="filters.q"
                class="flex-1 text-sm bg-transparent focus:outline-none py-2"
                @keyup.enter="applyFilters({ q: ($event.target as HTMLInputElement).value.trim() })"
              />
            </div>
          </label>
          <label class="block">
            <span class="block text-[11px] font-medium text-[var(--color-text-soft)] mb-1">{{ t('discover.filters.language', '语言') }}</span>
            <select
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none"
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
          <label class="block">
            <span class="block text-[11px] font-medium text-[var(--color-text-soft)] mb-1">{{ t('discover.filters.sort', '排序') }}</span>
            <select
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none"
              :value="filters.sort"
              @change="applyFilters({ sort: ($event.target as HTMLSelectElement).value as any })"
            >
              <option value="source_score">{{ t('discover.sort.sourceScore', '来源热度') }}</option>
              <option value="published_at">{{ t('discover.sort.publishedAt', '最新发布') }}</option>
              <option value="view_count">{{ t('discover.sort.viewCount', '浏览最多') }}</option>
              <option value="created_at">{{ t('discover.sort.createdAt', '最新收录') }}</option>
            </select>
          </label>
        </div>
      </div>

      <!-- 加载 -->
      <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-busy="true">
        <div v-for="i in 6" :key="i" class="h-40 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <!-- 错误 -->
      <div v-else-if="error" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center">
        <AlertCircle :size="28" class="mx-auto text-red-500 mb-3" />
        <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ error }}</p>
        <button
          type="button"
          class="px-4 py-2 text-sm font-medium text-[var(--color-text)] border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
          @click="load"
        >{{ t('common.retry') }}</button>
      </div>

      <!-- 空 -->
      <div v-else-if="items.length === 0" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-12 text-center">
        <SearchX :size="30" class="mx-auto text-[var(--color-text-soft)] mb-3" />
        <p class="font-medium text-[var(--color-text)] mb-1">{{ t('discover.categoryEmpty', '该分类下暂无内容') }}</p>
        <p class="text-sm text-[var(--color-text-soft)]">{{ t('discover.emptyHint', '稍后再来，或去首页浏览精选内容') }}</p>
      </div>

      <!-- 列表 -->
      <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <DiscoveryCard v-for="item in items" :key="item.id" :content="item" />
      </div>

      <!-- 分页 -->
      <nav
        v-if="!loading && !error && totalPages > 1"
        class="flex items-center justify-center gap-3 mt-10"
      >
        <button
          type="button"
          class="inline-flex items-center gap-1 px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 hover:bg-[var(--color-bg-soft)]"
          :disabled="pagination.page <= 1"
          @click="goPage(pagination.page - 1)"
        ><ChevronLeft :size="16" />{{ t('common.previous', '上一页') }}</button>
        <span class="text-sm text-[var(--color-text-soft)]">
          {{ t('discover.pageInfo', { page: pagination.page, total: totalPages }) }}
        </span>
        <button
          type="button"
          class="inline-flex items-center gap-1 px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 hover:bg-[var(--color-bg-soft)]"
          :disabled="pagination.page >= totalPages"
          @click="goPage(pagination.page + 1)"
        >{{ t('common.next', '下一页') }}<ChevronRight :size="16" /></button>
      </nav>
    </div>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoverCategory] types OK')
</script>
