<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Plus, ChevronLeft, ChevronRight, AlertCircle, SearchX } from '@lucide/vue'
import ProblemCard from '@/components/problems/ProblemCard.vue'
import ProblemFilters from '@/components/problems/ProblemFilters.vue'
import type { ProblemFilterState } from '@/components/problems/types'
import {
  fetchProblemMetadata, fetchProblems,
  type Problem, type ProblemCategory, type ProblemStatus, type ProblemTag,
} from '@/api/problems'
import { ApiError } from '@/api/client'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const items = ref<Problem[]>([])
const categories = ref<ProblemCategory[]>([])
const tags = ref<ProblemTag[]>([])
const pagination = ref({ page: 1, limit: 20, total: 0, totalPages: 0 })
const loading = ref(true)
const error = ref('')

const filters = computed<ProblemFilterState>(() => ({
  q: typeof route.query.q === 'string' ? route.query.q : '',
  categoryId: typeof route.query.category_id === 'string' ? route.query.category_id : '',
  tagId: typeof route.query.tag === 'string' ? route.query.tag : '',
  status: typeof route.query.status === 'string' ? route.query.status : '',
  sort: route.query.sort === 'popular' ? 'popular' : 'latest',
}))

const page = computed(() => {
  const value = Number(route.query.page)
  return Number.isInteger(value) && value > 0 ? value : 1
})

function serialize(state: ProblemFilterState, nextPage = 1): Record<string, string> {
  const query: Record<string, string> = {}
  if (state.q) query.q = state.q
  if (state.categoryId) query.category_id = state.categoryId
  if (state.tagId) query.tag = state.tagId
  if (state.status) query.status = state.status
  if (state.sort === 'popular') query.sort = 'popular'
  if (nextPage > 1) query.page = String(nextPage)
  return query
}

function applyFilters(state: ProblemFilterState) {
  router.push({ name: 'problems', query: serialize(state) })
}

function goPage(target: number) {
  if (target < 1 || target > pagination.value.totalPages) return
  router.push({ name: 'problems', query: { ...serialize(filters.value), ...(target > 1 ? { page: String(target) } : {}) } })
}

async function load() {
  loading.value = true
  error.value = ''
  const state = filters.value
  try {
    const result = await fetchProblems({
      page: page.value,
      limit: 20,
      q: state.q || undefined,
      category_id: state.categoryId || undefined,
      tag: state.tagId || undefined,
      status: state.status ? (state.status as ProblemStatus) : undefined,
      sort: state.sort,
    })
    items.value = result.items
    pagination.value = result.pagination
  } catch (caught) {
    error.value = caught instanceof ApiError ? caught.message : t('problems.loadFailed')
  } finally {
    loading.value = false
  }
}

async function loadMetadata() {
  try {
    const metadata = await fetchProblemMetadata()
    categories.value = metadata.categories
    tags.value = metadata.tags
  } catch {
    // 元数据失败不阻塞问题列表
  }
}

watch(() => route.query, load, { immediate: true })
onMounted(loadMetadata)
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)]">
            {{ t('problems.listTitle') }}
          </h1>
          <p class="mt-2 text-[var(--color-text-soft)]">{{ t('problems.listSubtitle') }}</p>
        </div>
        <RouterLink
          to="/ask"
          class="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--color-primary-600)] text-white text-sm font-medium rounded-lg hover:bg-[var(--color-primary-700)] transition-colors self-start sm:self-auto"
        >
          <Plus :size="16" />
          {{ t('problems.ask') }}
        </RouterLink>
      </header>

      <ProblemFilters
        :model-value="filters"
        :categories="categories"
        :tags="tags"
        class="mb-6"
        @update:model-value="applyFilters"
      />

      <div class="flex items-center justify-between mb-4 text-sm text-[var(--color-text-soft)]">
        <span>{{ t('problems.resultCount', { count: pagination.total }) }}</span>
        <span v-if="pagination.totalPages > 1">
          {{ t('problems.pageInfo', { page: pagination.page, total: pagination.totalPages }) }}
        </span>
      </div>

      <div v-if="loading" class="space-y-4" aria-busy="true">
        <div v-for="i in 3" :key="i" class="h-36 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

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

      <div
        v-else-if="items.length === 0"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-12 text-center"
      >
        <SearchX :size="30" class="mx-auto text-[var(--color-text-soft)] mb-3" />
        <p class="font-medium text-[var(--color-text)] mb-1">{{ t('problems.empty') }}</p>
        <p class="text-sm text-[var(--color-text-soft)] mb-5">{{ t('problems.emptyHint') }}</p>
        <RouterLink
          to="/ask"
          class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)]"
        >
          <Plus :size="16" />
          {{ t('problems.ask') }}
        </RouterLink>
      </div>

      <div v-else class="space-y-4">
        <ProblemCard v-for="problem in items" :key="problem.id" :problem="problem" />
      </div>

      <nav
        v-if="!loading && !error && pagination.totalPages > 1"
        class="flex items-center justify-center gap-3 mt-8"
        :aria-label="t('problems.listTitle')"
      >
        <button
          type="button"
          class="inline-flex items-center gap-1 px-3 py-2 text-sm text-[var(--color-text)] bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--color-bg-soft)]"
          :disabled="pagination.page <= 1"
          @click="goPage(pagination.page - 1)"
        >
          <ChevronLeft :size="16" />
          {{ t('problems.previous') }}
        </button>
        <span class="text-sm text-[var(--color-text-soft)]">
          {{ t('problems.pageInfo', { page: pagination.page, total: pagination.totalPages }) }}
        </span>
        <button
          type="button"
          class="inline-flex items-center gap-1 px-3 py-2 text-sm text-[var(--color-text)] bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--color-bg-soft)]"
          :disabled="pagination.page >= pagination.totalPages"
          @click="goPage(pagination.page + 1)"
        >
          {{ t('problems.next') }}
          <ChevronRight :size="16" />
        </button>
      </nav>
    </div>
  </div>
</template>
