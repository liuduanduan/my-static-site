<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  AlertCircle, ArrowLeft, Bookmark, Share2,
  BookOpen, Pencil, Languages, Sparkles, Eye, TrendingUp, MessageSquare,
} from '@lucide/vue'
import DiscoveryCard from '@/components/discovery/DiscoveryCard.vue'
import DiscoveryLicenseBanner from '@/components/discovery/DiscoveryLicenseBanner.vue'
import DiscoveryServiceCTA from '@/components/discovery/DiscoveryServiceCTA.vue'
import DiscoveryTranslator, { type SupportedLang } from '@/components/discovery/DiscoveryTranslator.vue'
import DiscoverySourceBadge from '@/components/discovery/DiscoverySourceBadge.vue'
import {
  fetchDiscoverProblem,
  fetchRelatedDiscoverContent,
  bookmarkDiscoverContent,
  type PublicDiscoveryContent,
} from '@/api/discovery'
import { ApiError } from '@/api/client'
import { useSeo } from '@/composables/useSeo'
import { useAuthStore } from '@/stores/auth'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const slug = computed(() => String(route.params.slug ?? ''))

const content = ref<PublicDiscoveryContent | null>(null)
const related = ref<PublicDiscoveryContent[]>([])
const loading = ref(true)
const errorKind = ref<'' | 'not_found' | 'error'>('')
const bookmarked = ref(false)
const bookmarking = ref(false)
const actionError = ref('')

// Tab
type TabKey = 'original' | 'edited' | 'translation' | 'solved'
const activeTab = ref<TabKey>('original')

// 翻译
const activeTranslation = ref<SupportedLang | null>(null)

// noindex meta
let prevRobotsContent = ''
onUnmounted(() => {
  const meta = document.head.querySelector('meta[name="robots"]')
  if (meta) meta.setAttribute('content', prevRobotsContent || 'index, follow')
})

useSeo(() => {
  const desc = content.value?.metaDescription
    ?? ((content.value?.body ?? content.value?.editedBody ?? '').slice(0, 160))
  const idx = content.value?.noindex === 1
  return {
    title: content.value?.title ?? t('discover.problemDetail', '问题详情'),
    description: desc || t('discover.problemsDescription', 'Discovery 问题内容详情'),
    path: `/discover/problems/${slug.value}`,
    type: 'article',
    noindex: idx,
  }
})

// ============ 衍生 ============

const translations = computed(() => {
  if (!content.value) return {}
  const out: Record<string, string | null | undefined> = {}
  const b = content.value.translatedBody
  if (b) {
    // 若后端直接返回单一翻译体，按内容的 language 字段 + translatedBody 简单归类
    const lang = content.value.language
    // 默认我们假设 translatedBody 是翻译到 zh-CN（多数情况下）；若 translatedBody 已带多语言，后续接口再扩展
    if (!lang || lang === 'zh-CN') {
      out['zh-CN'] = b
    } else {
      out[lang] = b
    }
    out.en = content.value.translatedTitle && b ? b : null
  }
  return out
})

const tabList = computed<TabKey[]>(() => {
  const list: TabKey[] = ['original']
  const c = content.value
  if (!c) return list
  if (c.editedBody) list.push('edited')
  const hasTranslations = Boolean(c.translatedBody)
  if (hasTranslations) list.push('translation')
  if (c.contentType === 'solvedited' || c.contentType === 'solveoriginal' || (c.originalBody && c.contentType !== 'raw_external')) {
    list.push('solved')
  }
  return list
})

const showTab = (key: TabKey) => tabList.value.includes(key)

function tabLabel(key: TabKey) {
  switch (key) {
    case 'original': return t('discover.detail.tabOriginal', '原文')
    case 'edited': return t('discover.detail.tabEdited', 'SOLVE ONE 整理')
    case 'translation': return t('discover.detail.tabTranslation', '翻译')
    case 'solved': return t('discover.detail.tabSolved', '独立分析')
  }
}

const displayedBody = computed(() => {
  if (!content.value) return ''
  if (activeTab.value === 'edited' && content.value.editedBody) return content.value.editedBody
  if (activeTab.value === 'translation') {
    if (activeTranslation.value) {
      const tr = translations.value[activeTranslation.value]
      if (tr) return tr
    }
    // 默认显示 translatedBody
    return content.value.translatedBody ?? ''
  }
  if (activeTab.value === 'solved') {
    return content.value.contentType === 'solveoriginal'
      ? content.value.originalBody ?? content.value.editedBody ?? content.value.body ?? ''
      : content.value.originalBody ?? ''
  }
  // original
  if (content.value.contentType === 'solveoriginal') {
    return content.value.originalBody ?? content.value.body ?? ''
  }
  return content.value.body ?? content.value.originalBody ?? ''
})

const bodyMarkdownSource = computed(() => displayedBody.value)

// ============ 操作 ============

async function load() {
  loading.value = true
  errorKind.value = ''
  try {
    const result = await fetchDiscoverProblem(slug.value)
    content.value = result.content
    // noindex
    if (result.content.noindex === 1) {
      const meta = document.head.querySelector('meta[name="robots"]')
      if (meta) prevRobotsContent = meta.getAttribute('content') || ''
    }
    // 关联问题 / 相关
    try {
      const rel = await fetchRelatedDiscoverContent(result.content.id)
      related.value = rel.items
    } catch {
      related.value = []
    }
  } catch (err) {
    errorKind.value = err instanceof ApiError && err.status === 404 ? 'not_found' : 'error'
  } finally {
    loading.value = false
    // 若当前 tab 不可用，重置
    if (content.value && !tabList.value.includes(activeTab.value)) {
      activeTab.value = tabList.value[0] ?? 'original'
    }
  }
}

async function toggleBookmark() {
  if (!content.value || bookmarking.value) return
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  bookmarking.value = true
  actionError.value = ''
  try {
    await bookmarkDiscoverContent(content.value.id)
    bookmarked.value = !bookmarked.value
  } catch (caught) {
    actionError.value = caught instanceof ApiError ? caught.message : t('common.error')
  } finally {
    bookmarking.value = false
  }
}

function share() {
  const url = window.location.href
  if (navigator.share) {
    navigator.share({ title: content.value?.title ?? '', url }).catch(() => {})
  } else {
    navigator.clipboard?.writeText(url)
  }
}

watch(slug, load, { immediate: true })
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <RouterLink
        to="/discover"
        class="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] mb-6"
      >
        <ArrowLeft :size="16" />
        {{ t('discover.backToHome', '返回 Discover 首页') }}
      </RouterLink>

      <!-- 加载 -->
      <div v-if="loading" class="space-y-4" aria-busy="true">
        <div class="h-10 w-2/3 bg-white border border-[var(--color-border-soft)] rounded-lg animate-pulse"></div>
        <div class="h-64 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <!-- 错误 -->
      <div
        v-else-if="errorKind"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-12 text-center"
      >
        <AlertCircle :size="28" class="mx-auto text-red-500 mb-3" />
        <p class="font-medium text-[var(--color-text)] mb-1">
          {{ errorKind === 'not_found' ? t('discover.detail.notFound', '未找到该内容') : t('common.error') }}
        </p>
        <p class="text-sm text-[var(--color-text-soft)] mb-5">
          {{ errorKind === 'not_found' ? t('discover.detail.notFoundHint', '该内容可能已被下架或尚未发布') : t('discover.detail.loadFailed', '加载失败，请稍后重试') }}
        </p>
        <div class="flex items-center justify-center gap-3">
          <button
            v-if="errorKind === 'error'"
            type="button"
            class="px-4 py-2 text-sm font-medium border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
            @click="load"
          >{{ t('common.retry') }}</button>
          <RouterLink
            to="/discover"
            class="px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)]"
          >{{ t('discover.backToHome', '返回 Discover 首页') }}</RouterLink>
        </div>
      </div>

      <!-- 主体 -->
      <template v-else-if="content">
        <DiscoveryLicenseBanner :content="content" class="mb-6" />

        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <!-- 左侧主内容 -->
          <div class="lg:col-span-2 space-y-6">
            <!-- 标题区 -->
            <header>
              <div class="mb-3">
                <DiscoverySourceBadge :content="content" />
              </div>
              <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)] leading-tight">
                {{ content.title }}
              </h1>
              <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--color-text-soft)]">
                <span v-if="content.language">
                  {{ t('discover.detail.language', '语言') }}：{{ content.language }}
                </span>
                <span>
                  {{ t('discover.detail.collectedAt', '收录于') }} {{ new Date(content.collectedAt).toLocaleDateString() }}
                </span>
                <span>
                  <Eye :size="13" class="inline -mt-0.5 mr-1" />
                  {{ content.viewCount }}
                </span>
                <span v-if="content.sourceScore" class="inline-flex items-center gap-1">
                  <TrendingUp :size="13" /> 🔥 {{ content.sourceScore }}
                </span>
              </div>
            </header>

            <!-- 标签 -->
            <div v-if="content.tags?.length" class="flex flex-wrap gap-2">
              <RouterLink
                v-for="tag in content.tags"
                :key="tag"
                :to="{ name: 'discover-problems', query: { q: tag } }"
                class="px-2.5 py-1 text-xs rounded-full border border-[var(--color-border-soft)] text-[var(--color-text-soft)] hover:border-[var(--color-border)] hover:text-[var(--color-text)]"
              >#{{ tag }}</RouterLink>
            </div>

            <!-- 标签页 -->
            <div class="bg-white border border-[var(--color-border-soft)] rounded-xl overflow-hidden">
              <nav class="flex items-center gap-1 px-3 pt-3 border-b border-[var(--color-border-soft)]" role="tablist">
                <button
                  v-if="showTab('original')"
                  type="button"
                  role="tab"
                  class="px-3 py-2 text-sm font-medium border-b-2 transition-colors inline-flex items-center gap-1.5"
                  :class="activeTab === 'original'
                    ? 'border-[var(--color-primary-600)] text-[var(--color-primary-700)]'
                    : 'border-transparent text-[var(--color-text-soft)] hover:text-[var(--color-text)]'"
                  @click="activeTab = 'original'"
                >
                  <BookOpen :size="14" /> {{ tabLabel('original') }}
                </button>
                <button
                  v-if="showTab('edited')"
                  type="button"
                  role="tab"
                  class="px-3 py-2 text-sm font-medium border-b-2 transition-colors inline-flex items-center gap-1.5"
                  :class="activeTab === 'edited'
                    ? 'border-[var(--color-primary-600)] text-[var(--color-primary-700)]'
                    : 'border-transparent text-[var(--color-text-soft)] hover:text-[var(--color-text)]'"
                  @click="activeTab = 'edited'"
                >
                  <Pencil :size="14" /> {{ tabLabel('edited') }}
                </button>
                <button
                  v-if="showTab('translation')"
                  type="button"
                  role="tab"
                  class="px-3 py-2 text-sm font-medium border-b-2 transition-colors inline-flex items-center gap-1.5"
                  :class="activeTab === 'translation'
                    ? 'border-[var(--color-primary-600)] text-[var(--color-primary-700)]'
                    : 'border-transparent text-[var(--color-text-soft)] hover:text-[var(--color-text)]'"
                  @click="activeTab = 'translation'"
                >
                  <Languages :size="14" /> {{ tabLabel('translation') }}
                </button>
                <button
                  v-if="showTab('solved')"
                  type="button"
                  role="tab"
                  class="px-3 py-2 text-sm font-medium border-b-2 transition-colors inline-flex items-center gap-1.5"
                  :class="activeTab === 'solved'
                    ? 'border-[var(--color-primary-600)] text-[var(--color-primary-700)]'
                    : 'border-transparent text-[var(--color-text-soft)] hover:text-[var(--color-text)]'"
                  @click="activeTab = 'solved'"
                >
                  <Sparkles :size="14" /> {{ tabLabel('solved') }}
                </button>
              </nav>

              <div class="p-5 sm:p-6">
                <DiscoveryTranslator
                  v-if="activeTab === 'translation'"
                  v-model="activeTranslation"
                  :translations="translations"
                  :original-language="content.language"
                  class="mb-2"
                />

                <!-- 内容体 -->
                <div
                  v-if="bodyMarkdownSource"
                  class="prose-sm sm:prose max-w-none text-[var(--color-text)] leading-7 whitespace-pre-line break-words"
                >
                  {{ bodyMarkdownSource }}
                </div>
                <div
                  v-else
                  class="text-sm text-[var(--color-text-soft)] italic"
                >
                  {{ t('discover.detail.noContent', '此 tab 暂无可展示的内容。') }}
                </div>

                <!-- 相关 SOLVE ONE 问题 -->
                <div
                  v-if="content.problemId"
                  class="mt-6 pt-4 border-t border-[var(--color-border-soft)] text-xs text-[var(--color-text-soft)]"
                >
                  <RouterLink
                    :to="`/problems/${content.problemId}`"
                    class="inline-flex items-center gap-1.5 hover:text-[var(--color-primary-700)]"
                  >
                    <MessageSquare :size="13" />
                    {{ t('discover.detail.relatedSolveOne', '关联到 SOLVE ONE 社区问题') }} →
                  </RouterLink>
                </div>
              </div>
            </div>

            <!-- 操作栏 -->
            <div class="flex flex-wrap items-center gap-3 text-xs text-[var(--color-text-soft)]">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border disabled:opacity-50 transition-colors"
                :class="bookmarked
                  ? 'border-[var(--color-primary-200)] text-[var(--color-primary-700)] bg-[var(--color-primary-50)]'
                  : 'border-[var(--color-border-soft)] hover:bg-white'"
                :disabled="bookmarking"
                @click="toggleBookmark"
              >
                <Bookmark :size="13" :fill="bookmarked ? 'currentColor' : 'none'" />
                {{ bookmarked ? t('discover.detail.bookmarked', '已收藏') : t('discover.detail.bookmark', '收藏') }}
              </button>
              <button
                type="button"
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--color-border-soft)] hover:bg-white"
                @click="share"
              >
                <Share2 :size="13" />
                {{ t('discover.detail.share', '分享') }}
              </button>
              <p v-if="actionError" class="text-xs text-red-600" role="alert">{{ actionError }}</p>
            </div>
          </div>

          <!-- 右侧边栏 -->
          <aside class="lg:col-span-1 space-y-5">
            <!-- 来源热度快照 -->
            <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
              <h3 class="text-sm font-semibold text-[var(--color-text)] mb-3">
                {{ t('discover.detail.sourceSnapshot', '来源热度快照') }}
              </h3>
              <div class="space-y-2 text-sm">
                <div class="flex items-center justify-between">
                  <span class="text-[var(--color-text-soft)]">{{ t('discover.detail.score', '来源分数') }}</span>
                  <span class="font-medium text-[var(--color-text)]">🔥 {{ content.sourceScore ?? '-' }}</span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-[var(--color-text-soft)]">{{ t('discover.detail.answers', '回答数') }}</span>
                  <span class="font-medium text-[var(--color-text)]">{{ content.sourceAnswerCount ?? '-' }}</span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-[var(--color-text-soft)]">{{ t('discover.detail.views', '浏览数') }}</span>
                  <span class="font-medium text-[var(--color-text)]">{{ content.sourceViewCount ?? content.viewCount }}</span>
                </div>
                <div class="flex items-center justify-between">
                  <span class="text-[var(--color-text-soft)]">{{ t('discover.detail.updated', '热度更新时间') }}</span>
                  <span class="font-medium text-[var(--color-text)] text-xs">
                    {{ content.sourceScoreUpdatedAt ? new Date(content.sourceScoreUpdatedAt).toLocaleDateString() : '-' }}
                  </span>
                </div>
              </div>
              <RouterLink
                v-if="content.source"
                :to="`/discover/sources/${content.source.id}`"
                class="mt-3 inline-flex items-center gap-1.5 text-xs text-[var(--color-primary-700)] hover:underline"
              >
                {{ t('discover.detail.viewSource', '查看来源详情') }} →
              </RouterLink>
            </div>

            <DiscoveryServiceCTA :content-id="content.id" />
          </aside>
        </div>

        <!-- 相关内容 -->
        <section v-if="related.length > 0" class="mt-10">
          <h2 class="text-lg font-semibold text-[var(--color-text)] mb-4">
            {{ t('discover.detail.relatedTitle', '相关内容推荐') }}
          </h2>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <DiscoveryCard v-for="item in related" :key="item.id" :content="item" />
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoverProblemDetail] types OK')
</script>
