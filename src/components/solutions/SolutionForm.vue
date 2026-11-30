<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2 } from '@lucide/vue'
import { SUPPORTED_LOCALES, LOCALE_LABELS } from '@/i18n'
import type { ProblemLanguage } from '@/api/problems'
import type { Solution } from '@/api/solutions'

const props = defineProps<{
  mode: 'create' | 'edit'
  initial?: Solution | null
  submitting: boolean
  serverError?: string
}>()

const emit = defineEmits<{
  (event: 'submit', payload: {
    title: string
    content: string
    steps: string[]
    language: ProblemLanguage
  }): void
  (event: 'cancel'): void
}>()

const { t } = useI18n()

const form = reactive({
  title: '',
  content: '',
  stepsText: '',
  language: 'zh-CN' as ProblemLanguage,
})
const errors = reactive<Record<string, string>>({})

watch(
  () => props.initial,
  (solution) => {
    if (!solution) return
    form.title = solution.title ?? ''
    form.content = solution.body
    form.stepsText = solution.steps.join('\n')
    form.language = solution.originalLanguage
  },
  { immediate: true },
)

const titleCount = computed(() => form.title.trim().length)
const contentCount = computed(() => form.content.trim().length)
const steps = computed(() => form.stepsText.split('\n').map((line) => line.trim()).filter(Boolean))

function validate() {
  for (const key of Object.keys(errors)) delete errors[key]
  if (titleCount.value < 5 || titleCount.value > 200) errors.title = t('solutions.validation.titleLength')
  else if (/\p{Cc}/u.test(form.title)) errors.title = t('solutions.validation.controlChars')
  if (contentCount.value < 10) errors.content = t('solutions.validation.bodyLength')
  else if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(form.content)) {
    errors.content = t('solutions.validation.controlChars')
  }
  if (steps.value.length > 20) errors.steps = t('solutions.validation.stepsTooMany')
  else if (steps.value.some((step) => step.length > 2_000)) errors.steps = t('solutions.validation.stepTooLong')
  return Object.keys(errors).length === 0
}

function submit() {
  if (props.submitting || !validate()) return
  emit('submit', {
    title: form.title.trim(),
    content: form.content,
    steps: steps.value,
    language: form.language,
  })
}
</script>

<template>
  <form
    class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6"
    novalidate
    @submit.prevent="submit"
  >
    <h3 class="text-base font-semibold text-[var(--color-text)] mb-1">
      {{ mode === 'create' ? t('solutions.submitTitle') : t('solutions.editTitle') }}
    </h3>
    <p class="text-sm text-[var(--color-text-soft)] mb-5">
      {{ mode === 'create' ? t('solutions.submitSubtitle') : t('solutions.editSubtitle') }}
    </p>

    <div class="space-y-4">
      <div>
        <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="solution-title">
          {{ t('solutions.titleLabel') }}
        </label>
        <input
          id="solution-title"
          v-model="form.title"
          type="text"
          maxlength="200"
          class="w-full px-3 py-2 text-sm bg-white border rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
          :class="errors.title ? 'border-red-300' : 'border-[var(--color-border)]'"
          :placeholder="t('solutions.titlePlaceholder')"
        />
        <div class="flex items-center justify-between mt-1">
          <p v-if="errors.title" class="text-xs text-red-600">{{ errors.title }}</p>
          <p v-else class="text-xs text-[var(--color-text-soft)]">{{ t('solutions.titleHint') }}</p>
          <span class="text-xs text-[var(--color-text-soft)] tabular-nums">{{ titleCount }}/200</span>
        </div>
      </div>

      <div>
        <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="solution-body">
          {{ t('solutions.bodyLabel') }}
        </label>
        <textarea
          id="solution-body"
          v-model="form.content"
          rows="8"
          maxlength="20000"
          class="w-full px-3 py-2 text-sm bg-white border rounded-lg focus:outline-none focus:border-[var(--color-primary-600)] resize-y"
          :class="errors.content ? 'border-red-300' : 'border-[var(--color-border)]'"
          :placeholder="t('solutions.bodyPlaceholder')"
        ></textarea>
        <div class="flex items-center justify-between mt-1">
          <p v-if="errors.content" class="text-xs text-red-600">{{ errors.content }}</p>
          <p v-else class="text-xs text-[var(--color-text-soft)]">{{ t('solutions.bodyHint') }}</p>
          <span class="text-xs text-[var(--color-text-soft)] tabular-nums">{{ contentCount }}</span>
        </div>
      </div>

      <div>
        <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="solution-steps">
          {{ t('solutions.stepsLabel') }}
        </label>
        <textarea
          id="solution-steps"
          v-model="form.stepsText"
          rows="4"
          class="w-full px-3 py-2 text-sm bg-white border rounded-lg focus:outline-none focus:border-[var(--color-primary-600)] resize-y"
          :class="errors.steps ? 'border-red-300' : 'border-[var(--color-border)]'"
          :placeholder="t('solutions.stepsPlaceholder')"
        ></textarea>
        <p v-if="errors.steps" class="text-xs text-red-600 mt-1">{{ errors.steps }}</p>
        <p v-else class="text-xs text-[var(--color-text-soft)] mt-1">{{ t('solutions.stepsHint') }}</p>
      </div>

      <div class="sm:w-56">
        <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="solution-language">
          {{ t('solutions.languageLabel') }}
        </label>
        <select
          id="solution-language"
          v-model="form.language"
          class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
        >
          <option v-for="item in SUPPORTED_LOCALES" :key="item" :value="item">
            {{ LOCALE_LABELS[item] }}
          </option>
        </select>
      </div>
    </div>

    <p v-if="serverError" class="mt-4 px-3 py-2 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
      {{ serverError }}
    </p>

    <div class="flex items-center justify-end gap-2 mt-6">
      <button
        type="button"
        class="px-4 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)] disabled:opacity-50"
        :disabled="submitting"
        @click="emit('cancel')"
      >
        {{ t('actions.cancel') }}
      </button>
      <button
        type="submit"
        class="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50 disabled:cursor-not-allowed"
        :disabled="submitting"
      >
        <Loader2 v-if="submitting" :size="15" class="animate-spin" />
        {{ submitting
          ? (mode === 'create' ? t('solutions.submitting') : t('solutions.saving'))
          : (mode === 'create' ? t('solutions.submit') : t('solutions.save')) }}
      </button>
    </div>
  </form>
</template>
