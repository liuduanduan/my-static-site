<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Search, ArrowRight, ExternalLink, Loader2, AlertCircle, SearchX } from '@lucide/vue'
import DiscoveryCard from '@/components/discovery/DiscoveryCard.vue'
import {
  fetchDiscoverProblems,
  fetchDiscoverSources,
  type PublicDiscoverSourcesListItem,
  type PublicDiscoveryContent,
} from '@/api/discovery'
import { ApiError } from '@/api/client'
import { useSeo } from '@/composables/useSeo'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const featured = ref<PublicDiscoveryContent[]>([])
const sources = ref<PublicDiscoverSourcesListItem[]>([])
const loading = ref(true)
const error = ref('')

const q = computed(() => typeof route.query.q === 'string' ? route.query.q : '')
const searchDraft = ref(q.value)

watch(q, (v) => { searchDraft.value = v })

useSeo(() => ({
  title: t('discover.homeTitle', '全球问题发现中心'),
  description: t('discover.homeDescription', '从全球真实来源发现有价值的问题，SOLVE ONE 编辑整理、翻译和独立分析。'),
  path: '/discover',
  type: 'website',
}))

const categories = computed(() => {
  const map = new Map<string, number>()
  featured.value.forEach((c) => {
    if (c.categorySlug) {
      map.set(c.categorySlug, (map.get(c.categorySlug) ?? 0) + 1)
    }
  })
  return Array.from(map.entries()).map(([slug, count]) => ({ slug, count }))
})

const enabledSources = computed(() => sources.value.slice(0, 5))

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [feaResult] = await Promise.all([
      fetchDiscoverProblems({ page: 1, limit: 6, sort: 'source_score' }),
    ])
    featured.value = feaResult.items.filter((c) => c.isFeatured === 1).slice(0, 6)
    // 如果没有 featured，就退化为前 6 条
    if (featured.value.length === 0) {
      featured.value = feaResult.items.slice(0, 6)
    }
  } catch (caught) {
    error.value = caught instanceof ApiError ? caught.message : t('common.error')
  } finally {
    loading.value = false
  }
}

async function loadSources() {
  try {
    const result = await fetchDiscoverSources()
    // 只保留 enabled + allowed 的
    sources.value = result.sources.filter((s) => s.permissionStatus !== 'rejected' && s.permissionStatus !== 'takedown')
  } catch {
    // 失败不阻塞首页
  }
}

function handleSearch() {
  const qVal = searchDraft.value.trim()
  router.push({
    name: 'discover-problems',
    query: qVal ? { q: qVal } : {},
  })
}

function goProblems() {
  router.push({ name: 'discover-problems' })
}

function goCategory(slug: string) {
  router.push({ name: 'discover-category', params: { slug } })
}

function goSource(id: string) {
  router.push({ name: 'discover-source-detail', params: { id } })
}

onMounted(() => {
  load()
  loadSources()
})
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <!-- Hero -->
    <section class="bg-white border-b border-[var(--color-border-soft)]">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div class="max-w-3xl">
          <h1 class="text-3xl sm:text-5xl font-bold tracking-tight text-[var(--color-text)] leading-tight">
            {{ t('discover.homeTitle', '全球问题发现中心') }}
          </h1>
          <p class="mt-4 text-base sm:text-lg text-[var(--color-text-soft)] leading-relaxed">
            {{ t('discover.homeSubtitle', '从全球真实来源发现有价值的问题，SOLVE ONE 编辑整理、翻译并提供独立分析。') }}
          </p>

          <!-- 搜索 -->
          <div class="mt-8 flex items-center gap-2 bg-white border border-[var(--color-border)] rounded-xl p-1.5 shadow-sm focus-within:border-[var(--color-primary-600)]">
            <Search :size="18" class="text-[var(--color-text-soft)] ml-2 shrink-0" />
            <input
              v-model="searchDraft"
              type="search"
              class="flex-1 px-2 py-2 text-sm bg-transparent focus:outline-none placeholder:text-[var(--color-text-soft)]"
              :placeholder="t('discover.homeSearchPlaceholder', '搜索 Discovery 内容，例如『数据库』、『客服』、『API』…')"
              @keyup.enter="handleSearch"
            />
            <button
              type="button"
              class="inline-flex items-center gap-1 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] transition-colors"
              @click="handleSearch"
            >
              {{ t('common.search') }}
            </button>
          </div>

          <div class="mt-5 flex flex-wrap items-center gap-2 text-sm">
            <RouterLink
              to="/discover/problems"
              class="inline-flex items-center gap-1.5 text-[var(--color-primary-700)] font-medium hover:underline"
            >
              {{ t('discover.homeExploreAll', '浏览全部内容') }} <ArrowRight :size="14" />
            </RouterLink>
            <span class="text-[var(--color-text-soft)]">·</span>
            <RouterLink
              to="/discover/sources"
              class="inline-flex items-center gap-1.5 text-[var(--color-text-soft)] hover:text-[var(--color-text)] hover:underline"
            >
              {{ t('discover.homeSourcesLink', '来源政策说明') }}
            </RouterLink>
          </div>
        </div>
      </div>
    </section>

    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <!-- 加载状态 -->
      <div v-if="loading" class="space-y-4" aria-busy="true">
        <div v-for="i in 6" :key="i" class="h-40 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <!-- 错误状态 -->
      <div
        v-else-if="error"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center"
      >
        <AlertCircle :size="28" class="mx-auto text-red-500 mb-3" />
        <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ error }}</p>
        <button
          type="button"
          class="px-4 py-2 text-sm font-medium text-[var(--color-text)] border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)] inline-flex items-center gap-2"
          @click="load"
        >
          <Loader2 class="animate-spin" :size="14" />
          {{ t('common.retry') }}
        </button>
      </div>

      <!-- 精选问题 -->
      <section v-else class="mb-14">
        <div class="flex items-center justify-between mb-5">
          <h2 class="text-lg sm:text-xl font-semibold text-[var(--color-text)]">
            {{ t('discover.homeFeatured', '精选问题') }}
          </h2>
          <button
            type="button"
            class="text-sm text-[var(--color-primary-700)] hover:underline inline-flex items-center gap-1"
            @click="goProblems"
          >
            {{ t('discover.homeViewAll', '查看全部') }} <ArrowRight :size="14" />
          </button>
        </div>

        <div
          v-if="featured.length === 0"
          class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center"
        >
          <SearchX :size="28" class="mx-auto text-[var(--color-text-soft)] mb-3" />
          <p class="text-sm text-[var(--color-text-soft)]">{{ t('discover.homeNoFeatured', '暂无可展示的内容') }}</p>
        </div>

        <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <DiscoveryCard v-for="item in featured" :key="item.id" :content="item" />
        </div>
      </section>

      <!-- 两栏：分类 + 来源 -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
        <!-- 分类快览 -->
        <section class="md:col-span-1 bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
          <h2 class="text-base font-semibold text-[var(--color-text)] mb-3">
            {{ t('discover.homeCategories', '分类快览') }}
          </h2>
          <div v-if="categories.length === 0" class="text-sm text-[var(--color-text-soft)] py-4">
            {{ t('discover.homeEmptyHint', '暂无分类数据') }}
          </div>
          <ul v-else class="space-y-2">
            <li v-for="cat in categories" :key="cat.slug">
              <button
                type="button"
                class="w-full flex items-center justify-between px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
                @click="goCategory(cat.slug)"
              >
                <span class="text-[var(--color-text)] font-medium">#{{ cat.slug }}</span>
                <span class="text-xs text-[var(--color-text-soft)]">{{ t('discover.homeCategoryCount', { count: cat.count }) }}</span>
              </button>
            </li>
          </ul>
          <RouterLink
            to="/discover/problems"
            class="mt-4 inline-flex items-center gap-1 text-sm text-[var(--color-primary-700)] hover:underline"
          >
            {{ t('discover.homeExploreAll', '浏览全部内容') }}
          </RouterLink>
        </section>

        <!-- 来源介绍 -->
        <section class="md:col-span-2 bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-base font-semibold text-[var(--color-text)]">
              {{ t('discover.homeSources', '精选来源') }}
            </h2>
            <RouterLink
              to="/discover/sources"
              class="text-sm text-[var(--color-primary-700)] hover:underline inline-flex items-center gap-1"
            >
              {{ t('discover.homeSourcesLink', '来源政策说明') }} <ArrowRight :size="14" />
            </RouterLink>
          </div>
          <div v-if="enabledSources.length === 0" class="text-sm text-[var(--color-text-soft)] py-4">
            {{ t('discover.homeEmptyHint', '暂无来源数据') }}
          </div>
          <ul v-else class="space-y-3">
            <li
              v-for="s in enabledSources"
              :key="s.id"
              class="flex items-start justify-between gap-4 p-3 rounded-md border border-[var(--color-border-soft)] hover:border-[var(--color-border)] transition-colors"
            >
              <div class="min-w-0">
                <button
                  type="button"
                  class="text-sm font-semibold text-[var(--color-text)] hover:text-[var(--color-primary-700)] truncate block text-left"
                  @click="goSource(s.id)"
                >
                  {{ s.sourceName }}
                </button>
                <div class="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[var(--color-text-soft)]">
                  <span>{{ s.sourceType }}</span>
                  <span v-if="s.websiteUrl" class="inline-flex items-center gap-1">
                    <ExternalLink :size="11" />
                    <a
                      :href="s.websiteUrl"
                      target="_blank"
                      rel="nofollow noopener noreferrer"
                      class="hover:underline truncate max-w-[16rem]"
                    >{{ s.websiteUrl }}</a>
                  </span>
                  <span
                    v-if="s.counts?.published"
                    class="px-1.5 py-0.5 rounded bg-[var(--color-bg-soft)] text-[var(--color-text-soft)]"
                  >{{ t('discover.homePublishedCount', { count: s.counts.published }) }}</span>
                </div>
              </div>
            </li>
          </ul>
        </section>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoverHome] types OK')
</script>
