<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, Sparkles, Languages } from '@lucide/vue'
import { summarizeSolutions, translateContent } from '@/api/ai'
import { ApiError } from '@/api/client'
import type { ProblemLanguage } from '@/api/problems'

const props = defineProps<{
  problemId: string
  originalLanguage: ProblemLanguage
}>()

const { t, locale } = useI18n()

const summarizing = ref(false)
const summary = ref('')
const summaryError = ref('')
const translating = ref(false)
const translation = ref('')
const translationLocale = ref('')
const translationError = ref('')

const canTranslate = computed(() => locale.value !== props.originalLanguage)
const targetLocale = computed(() => locale.value as ProblemLanguage)

function messageFor(caught: unknown) {
  if (caught instanceof ApiError) {
    if (caught.code === 'AI_NOT_CONFIGURED') return t('ai.notConfigured')
    if (caught.code === 'RATE_LIMITED') return t('errors.rateLimited')
  }
  return t('ai.error')
}

async function summarize() {
  if (summarizing.value) return
  summarizing.value = true
  summaryError.value = ''
  try {
    const result = await summarizeSolutions(props.problemId)
    summary.value = result.summary ?? ''
    if (!summary.value) summaryError.value = t('ai.noSolutions')
  } catch (caught) {
    summaryError.value = messageFor(caught)
  } finally {
    summarizing.value = false
  }
}

async function translate() {
  if (translating.value || !canTranslate.value) return
  translating.value = true
  translationError.value = ''
  try {
    const result = await translateContent({
      target_type: 'problem',
      target_id: props.problemId,
      field: 'body',
      target_locale: targetLocale.value,
    })
    translation.value = result.translation
    translationLocale.value = result.targetLocale
  } catch (caught) {
    translationError.value = messageFor(caught)
  } finally {
    translating.value = false
  }
}
</script>

<template>
  <section class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6 space-y-4">
    <div class="flex flex-wrap items-center gap-3">
      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--color-text)] border border-[var(--color-border)] rounded-md hover:bg-[var(--color-bg-soft)] disabled:opacity-50"
        :disabled="summarizing"
        @click="summarize"
      >
        <Loader2 v-if="summarizing" :size="12" class="animate-spin" />
        <Sparkles v-else :size="12" />
        {{ t('ai.summarize') }}
      </button>
      <button
        v-if="canTranslate"
        type="button"
        class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[var(--color-text)] border border-[var(--color-border)] rounded-md hover:bg-[var(--color-bg-soft)] disabled:opacity-50"
        :disabled="translating"
        @click="translate"
      >
        <Loader2 v-if="translating" :size="12" class="animate-spin" />
        <Languages v-else :size="12" />
        {{ t('ai.translate') }}
      </button>
    </div>

    <p v-if="summaryError" class="text-xs text-[var(--color-text-soft)]">{{ summaryError }}</p>
    <div v-if="summary" class="space-y-2">
      <span class="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-primary-700)] bg-[var(--color-primary-50)] rounded-md px-2 py-1">
        <Sparkles :size="12" /> {{ t('ai.aiGenerated') }}
      </span>
      <p class="text-sm text-[var(--color-text)] whitespace-pre-line">{{ summary }}</p>
      <p class="text-xs text-[var(--color-text-soft)]">{{ t('ai.disclaimer') }}</p>
    </div>

    <p v-if="translationError" class="text-xs text-red-600">{{ translationError }}</p>
    <div v-if="translation" class="space-y-2 border-t border-[var(--color-border-soft)] pt-3">
      <div class="flex items-center gap-2 text-[11px] text-[var(--color-text-soft)]">
        <Languages :size="12" />
        <span>{{ t('ai.machine') }} · {{ translationLocale }}</span>
      </div>
      <p class="text-sm text-[var(--color-text)] whitespace-pre-line">{{ translation }}</p>
      <p class="text-xs text-[var(--color-text-soft)]">{{ t('ai.originalPreserved') }}</p>
    </div>
  </section>
</template>
