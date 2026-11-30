<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Bookmark, Loader2 } from '@lucide/vue'
import {
  fetchProblemBookmarks, fetchSolutionBookmarks, toggleProblemBookmark,
  toggleSolutionBookmark, type BookmarkedProblem, type BookmarkedSolution,
} from '@/api/community'
import { useSeo } from '@/composables/useSeo'
import { formatDate } from '@/utils/date'

const { t, locale } = useI18n()

type Tab = 'problems' | 'solutions'
const tab = ref<Tab>('problems')
const problems = ref<BookmarkedProblem[]>([])
const solutions = ref<BookmarkedSolution[]>([])
const loading = ref(true)
const error = ref('')

useSeo(() => ({ title: t('bookmarks.title'), noindex: true }))

async function load() {
  loading.value = true
  error.value = ''
  try {
    if (tab.value === 'problems') problems.value = (await fetchProblemBookmarks()).items
    else solutions.value = (await fetchSolutionBookmarks()).items
  } catch {
    error.value = t('common.error')
  } finally {
    loading.value = false
  }
}

async function removeProblem(id: string) {
  await toggleProblemBookmark(id)
  problems.value = problems.value.filter((item) => item.id !== id)
}

async function removeSolution(id: string) {
  await toggleSolutionBookmark(id)
  solutions.value = solutions.value.filter((item) => item.id !== id)
}

function switchTab(next: Tab) {
  tab.value = next
  load()
}

onMounted(load)
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="mb-6">
        <h1 class="text-3xl font-bold tracking-tight text-[var(--color-text)] inline-flex items-center gap-2">
          <Bookmark :size="22" class="text-[var(--color-primary-600)]" /> {{ t('bookmarks.title') }}
        </h1>
        <p class="mt-1.5 text-sm text-[var(--color-text-soft)]">{{ t('bookmarks.subtitle') }}</p>
      </header>

      <div class="flex gap-1 mb-4">
        <button
          v-for="item in (['problems', 'solutions'] as Tab[])"
          :key="item"
          type="button"
          class="px-3 py-1.5 text-sm rounded-lg"
          :class="tab === item ? 'bg-white border border-[var(--color-border-soft)] text-[var(--color-text)]' : 'text-[var(--color-text-soft)]'"
          @click="switchTab(item)"
        >
          {{ t(`bookmarks.tabs.${item}`) }}
        </button>
      </div>

      <div class="bg-white border border-[var(--color-border-soft)] rounded-2xl overflow-hidden">
        <p v-if="loading" class="p-10 text-center text-sm text-[var(--color-text-soft)]">
          <Loader2 :size="18" class="animate-spin mx-auto mb-2" />{{ t('common.loading') }}
        </p>
        <p v-else-if="error" class="p-8 text-center text-sm text-red-600">{{ error }}</p>
        <template v-else>
          <p v-if="tab === 'problems' && !problems.length" class="p-10 text-center text-sm text-[var(--color-text-soft)]">{{ t('bookmarks.empty') }}</p>
          <ul v-else-if="tab === 'problems'" class="divide-y divide-[var(--color-border-soft)]">
            <li v-for="item in problems" :key="item.id" class="px-5 py-3.5 flex items-center gap-3">
              <div class="min-w-0 flex-1">
                <RouterLink :to="`/problems/${item.id}`" class="text-sm font-medium text-[var(--color-text)] hover:text-[var(--color-primary-600)] line-clamp-1">
                  {{ item.title }}
                </RouterLink>
                <p class="text-xs text-[var(--color-text-soft)] mt-0.5">
                  @{{ item.authorUsername }} · {{ formatDate(item.bookmarkedAt, locale) }}
                </p>
              </div>
              <button type="button" class="p-1.5 text-[var(--color-text-soft)] hover:text-red-600" :aria-label="t('bookmarks.remove')" @click="removeProblem(item.id)">
                <Bookmark :size="15" />
              </button>
            </li>
          </ul>

          <p v-if="tab === 'solutions' && !solutions.length" class="p-10 text-center text-sm text-[var(--color-text-soft)]">{{ t('bookmarks.empty') }}</p>
          <ul v-else-if="tab === 'solutions'" class="divide-y divide-[var(--color-border-soft)]">
            <li v-for="item in solutions" :key="item.id" class="px-5 py-3.5 flex items-center gap-3">
              <div class="min-w-0 flex-1">
                <RouterLink :to="`/solutions/${item.id}`" class="text-sm font-medium text-[var(--color-text)] hover:text-[var(--color-primary-600)] line-clamp-1">
                  {{ item.title || t('solutions.untitled') }}
                </RouterLink>
                <RouterLink :to="`/problems/${item.problemId}`" class="text-xs text-[var(--color-text-soft)] hover:underline line-clamp-1">
                  {{ item.problemTitle }}
                </RouterLink>
              </div>
              <button type="button" class="p-1.5 text-[var(--color-text-soft)] hover:text-red-600" :aria-label="t('bookmarks.remove')" @click="removeSolution(item.id)">
                <Bookmark :size="15" />
              </button>
            </li>
          </ul>
        </template>
      </div>
    </div>
  </div>
</template>
