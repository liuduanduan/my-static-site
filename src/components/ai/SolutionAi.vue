<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, Sparkles, Languages } from '@lucide/vue'
import { assistSolution, translateContent } from '@/api/ai'
import { ApiError } from '@/api/client'
import type { ProblemLanguage } from '@/api/problems'

const props = defineProps<{
  solutionId: string
  originalLanguage: ProblemLanguage
}>()

const { t, locale } = useI18n()
const running = ref<'' | 'summary' | 'risks' | 'steps'>('')
const content = ref('')
const action = ref('')
const error = ref('')
const translating = ref(false)
const translation = ref('')
const translationError = ref('')

const canTranslate = computed(() => locale.value !== props.originalLanguage)

function messageFor(caught: unknown) {
  if (caught instanceof ApiError) {
    if (caught.code === 'AI_NOT_CONFIGURED') return t('ai.notConfigured')
    if (caught.code === 'RATE_LIMITED') return t('errors.rateLimited')
  }
  return t('ai.error')
}

async function run(mode: 'summary' | 'risks' | 'steps') {
  if (running.value) return
  running.value = mode
  error.value = ''
  try {
    const result = await assistSolution(props.solutionId, mode)
    content.value = result.content
    action.value = mode
  } catch (caught) {
    error.value = messageFor(caught)
  } finally {
    running.value = ''
  }
}

async function translate() {
  if (translating.value || !canTranslate.value) return
  translating.value = true
  translationError.value = ''
  try {
    const result = await translateContent({
      target_type: 'solution',
      target_id: props.solutionId,
      field: 'body',
      target_locale: locale.value as ProblemLanguage,
    })
    translation.value = result.translation
  } catch (caught) {
    translationError.value = messageFor(caught)
  } finally {
    translating.value = false
  }
}
</script>

<template>
  <section class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 space-y-3">
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-xs font-medium text-[var(--color-text)] inline-flex items-center gap-1 mr-1">
        <Sparkles :size="13" class="text-[var(--color-primary-600)]" /> {{ t('ai.assistTitle') }}
      </span>
      <button
        v-for="mode in (['summary', 'risks', 'steps'] as const)"
        :key="mode"
        type="button"
        class="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[var(--color-border)] rounded-md hover:bg-[var(--color-bg-soft)] disabled:opacity-50"
        :disabled="Boolean(running)"
        @click="run(mode)"
      >
        <Loader2 v-if="running === mode" :size="11" class="animate-spin" />
        {{ t(`ai.assist.${mode}`) }}
      </button>
      <button
        v-if="canTranslate"
        type="button"
        class="inline-flex items-center gap-1 px-2.5 py-1 text-xs border border-[var(--color-border)] rounded-md hover:bg-[var(--color-bg-soft)] disabled:opacity-50"
        :disabled="translating"
        @click="translate"
      >
        <Loader2 v-if="translating" :size="11" class="animate-spin" />
        <Languages v-else :size="11" />
        {{ t('ai.translate') }}
      </button>
    </div>

    <p v-if="error" class="text-xs text-[var(--color-text-soft)]">{{ error }}</p>

    <div v-if="content" class="space-y-2">
      <span class="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-primary-700)] bg-[var(--color-primary-50)] rounded-md px-2 py-1">
        <Sparkles :size="11" /> {{ t('ai.aiGenerated') }} · {{ t(`ai.assist.${action}`) }}
      </span>
      <p class="text-sm text-[var(--color-text)] whitespace-pre-line">{{ content }}</p>
      <p class="text-xs text-[var(--color-text-soft)]">{{ t('ai.disclaimer') }}</p>
    </div>

    <p v-if="translationError" class="text-xs text-red-600">{{ translationError }}</p>
    <div v-if="translation" class="border-t border-[var(--color-border-soft)] pt-3 space-y-2">
      <span class="inline-flex items-center gap-1 text-[11px] text-[var(--color-text-soft)]">
        <Languages :size="11" /> {{ t('ai.machine') }}
      </span>
      <p class="text-sm text-[var(--color-text)] whitespace-pre-line">{{ translation }}</p>
      <p class="text-xs text-[var(--color-text-soft)]">{{ t('ai.originalPreserved') }}</p>
    </div>
  </section>
</template>
