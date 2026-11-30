<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, Sparkles, Search } from '@lucide/vue'
import type { ProblemLanguage } from '@/api/problems'
import {
  analyzeProblem, fetchAiStatus, fetchSimilarProblems, type SimilarProblem,
} from '@/api/ai'
import { ApiError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'

const props = defineProps<{
  title: string
  content: string
  language: ProblemLanguage
}>()

const { t } = useI18n()
const auth = useAuthStore()

const aiConfigured = ref<boolean | null>(null)
const running = ref<'improve' | 'analyze' | ''>('')
const result = ref('')
const error = ref('')
const similar = ref<SimilarProblem[]>([])
const searching = ref(false)
const similarError = ref('')

const canRun = computed(() => props.content.trim().length >= 10 && Boolean(auth.isAuthenticated))

onMounted(async () => {
  try {
    aiConfigured.value = (await fetchAiStatus()).configured
  } catch {
    aiConfigured.value = false
  }
})

function messageFor(caught: unknown) {
  if (caught instanceof ApiError) {
    if (caught.code === 'AI_NOT_CONFIGURED') return t('ai.notConfigured')
    if (caught.code === 'RATE_LIMITED') return t('errors.rateLimited')
    if (caught.status === 401) return t('problems.loginRequired')
  }
  return t('ai.error')
}

async function run(mode: 'improve' | 'analyze') {
  if (running.value || !canRun.value) return
  running.value = mode
  error.value = ''
  try {
    const response = await analyzeProblem({
      title: props.title.trim() || undefined,
      content: props.content,
      language: props.language,
      mode,
    })
    result.value = response.content
  } catch (caught) {
    error.value = messageFor(caught)
  } finally {
    running.value = ''
  }
}

async function searchSimilar() {
  const query = props.title.trim() || props.content.trim().slice(0, 120)
  if (!query || searching.value) return
  searching.value = true
  similarError.value = ''
  try {
    similar.value = (await fetchSimilarProblems(query, 5)).items
  } catch (caught) {
    similarError.value = messageFor(caught)
  } finally {
    searching.value = false
  }
}
</script>

<template>
  <aside class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 space-y-4">
    <div class="flex items-center gap-2">
      <Sparkles :size="16" class="text-[var(--color-primary-600)]" />
      <h2 class="text-sm font-semibold text-[var(--color-text)]">{{ t('ai.title') }}</h2>
    </div>
    <p class="text-xs text-[var(--color-text-soft)]">{{ t('ai.subtitle') }}</p>

    <p v-if="aiConfigured === false" class="text-xs text-[var(--color-text-soft)] bg-[var(--color-bg-soft)] rounded-lg px-3 py-2">
      {{ t('ai.notConfigured') }}
    </p>

    <div v-if="aiConfigured" class="flex flex-wrap gap-2">
      <button
        type="button"
        :disabled="!canRun || Boolean(running)"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary-600)] rounded-md disabled:opacity-50"
        @click="run('improve')"
      >
        <Loader2 v-if="running === 'improve'" :size="12" class="animate-spin" />
        {{ t('ai.improve') }}
      </button>
      <button
        type="button"
        :disabled="!canRun || Boolean(running)"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--color-text)] border border-[var(--color-border)] rounded-md disabled:opacity-50"
        @click="run('analyze')"
      >
        <Loader2 v-if="running === 'analyze'" :size="12" class="animate-spin" />
        {{ t('ai.analyze') }}
      </button>
    </div>

    <p v-if="!auth.isAuthenticated" class="text-xs text-[var(--color-text-soft)]">{{ t('problems.loginRequiredHint') }}</p>
    <p v-if="error" class="text-xs text-red-600">{{ error }}</p>

    <div v-if="result" class="space-y-2">
      <div class="flex items-center gap-2 text-[11px] font-medium text-[var(--color-primary-700)] bg-[var(--color-primary-50)] rounded-md px-2 py-1">
        <Sparkles :size="12" /> {{ t('ai.aiGenerated') }}
      </div>
      <p class="text-sm text-[var(--color-text)] whitespace-pre-line max-h-72 overflow-auto">{{ result }}</p>
      <p class="text-xs text-[var(--color-text-soft)]">{{ t('ai.disclaimer') }}</p>
    </div>

    <div class="border-t border-[var(--color-border-soft)] pt-3 space-y-2">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-medium text-[var(--color-text)]">{{ t('ai.similar') }}</span>
        <button
          type="button"
          :disabled="searching || !canRun"
          class="inline-flex items-center gap-1 text-xs text-[var(--color-primary-600)] hover:underline disabled:opacity-50"
          @click="searchSimilar"
        >
          <Loader2 v-if="searching" :size="12" class="animate-spin" />
          <Search v-else :size="12" />
          {{ t('ai.similarSearch') }}
        </button>
      </div>
      <p v-if="similarError" class="text-xs text-red-600">{{ similarError }}</p>
      <p v-else-if="similar.length === 0 && !searching" class="text-xs text-[var(--color-text-soft)]">{{ t('ai.similarHint') }}</p>
      <ul v-else class="space-y-1.5">
        <li v-for="item in similar" :key="item.id">
          <RouterLink :to="`/problems/${item.id}`" class="text-xs text-[var(--color-text)] hover:text-[var(--color-primary-600)] line-clamp-2">
            {{ item.title }}
            <span class="text-[var(--color-text-soft)]">({{ item.solutionCount }})</span>
          </RouterLink>
        </li>
      </ul>
    </div>
  </aside>
</template>
