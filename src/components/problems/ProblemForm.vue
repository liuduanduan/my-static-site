<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check } from '@lucide/vue'
import { SUPPORTED_LOCALES, LOCALE_LABELS } from '@/i18n'
import type {
  Problem, ProblemCategory, ProblemLanguage, ProblemStatus, ProblemTag,
} from '@/api/problems'

const props = defineProps<{
  mode: 'create' | 'edit'
  initial?: Problem | null
  categories: ProblemCategory[]
  tags: ProblemTag[]
  submitting: boolean
  serverError?: string
}>()

const emit = defineEmits<{
  (event: 'submit', payload: {
    title: string
    content: string
    category_id: string
    tags: string[]
    language: ProblemLanguage
    status?: ProblemStatus
  }): void
  (event: 'cancel'): void
  (event: 'draft-change', payload: {
    title: string
    content: string
    language: ProblemLanguage
  }): void
}>()

const { t, locale } = useI18n()

const form = reactive({
  title: '',
  content: '',
  categoryId: '',
  tagIds: [] as string[],
  language: 'zh-CN' as ProblemLanguage,
  status: 'open' as ProblemStatus,
})
const errors = reactive<Record<string, string>>({})

watch(
  () => props.initial,
  (problem) => {
    if (!problem) return
    form.title = problem.title
    form.content = problem.content
    form.categoryId = problem.category?.id ?? ''
    form.tagIds = problem.tags.map((tag) => tag.id)
    form.language = problem.originalLanguage
    form.status = problem.status
  },
  { immediate: true },
)

watch(
  () => [form.title, form.content, form.language] as const,
  ([title, content, language]) => emit('draft-change', { title, content, language }),
)

const titleCount = computed(() => form.title.trim().length)
const contentCount = computed(() => form.content.trim().length)

function categoryLabel(category: ProblemCategory) {
  return category.nameTranslations[locale.value] ?? category.name
}

function toggleTag(id: string) {
  if (form.tagIds.includes(id)) {
    form.tagIds = form.tagIds.filter((tagId) => tagId !== id)
  } else if (form.tagIds.length < 5) {
    form.tagIds = [...form.tagIds, id]
  }
}

function validate() {
  for (const key of Object.keys(errors)) delete errors[key]
  if (titleCount.value < 5 || titleCount.value > 300) errors.title = t('problems.validation.titleLength')
  else if (/\p{Cc}/u.test(form.title)) errors.title = t('problems.validation.controlChars')
  if (contentCount.value < 10) errors.content = t('problems.validation.contentLength')
  else if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(form.content)) {
    errors.content = t('problems.validation.controlChars')
  }
  if (!form.categoryId) errors.category = t('problems.validation.categoryRequired')
  if (form.tagIds.length > 5) errors.tags = t('problems.validation.tooManyTags')
  return Object.keys(errors).length === 0
}

function handleSubmit() {
  if (props.submitting || !validate()) return
  emit('submit', {
    title: form.title.trim(),
    content: form.content.trim(),
    category_id: form.categoryId,
    tags: form.tagIds,
    language: form.language,
    ...(props.mode === 'edit' ? { status: form.status } : {}),
  })
}

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none transition-colors'
</script>

<template>
  <form class="space-y-6" @submit.prevent="handleSubmit">
    <div
      v-if="serverError"
      class="px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg"
      role="alert"
    >
      {{ serverError }}
    </div>

    <div>
      <div class="flex items-baseline justify-between mb-1.5">
        <label for="problem-title" class="text-sm font-medium text-[var(--color-text)]">
          {{ t('problems.titleLabel') }}
        </label>
        <span class="text-xs text-[var(--color-text-soft)]">{{ titleCount }}/300</span>
      </div>
      <input
        id="problem-title"
        v-model="form.title"
        type="text"
        maxlength="300"
        :placeholder="t('problems.titleHint')"
        :class="[inputClass, errors.title ? 'border-red-300' : '']"
      />
      <p v-if="errors.title" class="mt-1 text-xs text-red-600">{{ errors.title }}</p>
    </div>

    <div>
      <div class="flex items-baseline justify-between mb-1.5">
        <label for="problem-content" class="text-sm font-medium text-[var(--color-text)]">
          {{ t('problems.contentLabel') }}
        </label>
        <span class="text-xs text-[var(--color-text-soft)]">{{ contentCount }}</span>
      </div>
      <textarea
        id="problem-content"
        v-model="form.content"
        rows="10"
        maxlength="20000"
        :placeholder="t('problems.contentHint')"
        class="w-full px-3.5 py-3 text-sm leading-relaxed bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none transition-colors resize-y"
        :class="errors.content ? 'border-red-300' : ''"
      ></textarea>
      <p v-if="errors.content" class="mt-1 text-xs text-red-600">{{ errors.content }}</p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div>
        <label for="problem-category" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
          {{ t('problems.categoryLabel') }}
        </label>
        <select
          id="problem-category"
          v-model="form.categoryId"
          :class="[inputClass, errors.category ? 'border-red-300' : '']"
        >
          <option value="" disabled>{{ t('problems.categoryPlaceholder') }}</option>
          <option v-for="category in categories" :key="category.id" :value="category.id">
            {{ categoryLabel(category) }}
          </option>
        </select>
        <p v-if="errors.category" class="mt-1 text-xs text-red-600">{{ errors.category }}</p>
      </div>

      <div>
        <label for="problem-language" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
          {{ t('problems.languageLabel') }}
        </label>
        <select id="problem-language" v-model="form.language" :class="inputClass">
          <option v-for="item in SUPPORTED_LOCALES" :key="item" :value="item">
            {{ LOCALE_LABELS[item] }}
          </option>
        </select>
      </div>
    </div>

    <div>
      <div class="flex items-baseline justify-between mb-1.5">
        <span class="text-sm font-medium text-[var(--color-text)]">{{ t('problems.tagsLabel') }}</span>
        <span class="text-xs text-[var(--color-text-soft)]">{{ t('problems.tagsHint') }}</span>
      </div>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="tag in tags"
          :key="tag.id"
          type="button"
          class="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-full border transition-colors"
          :class="form.tagIds.includes(tag.id)
            ? 'bg-[var(--color-primary-50)] text-[var(--color-primary-700)] border-[var(--color-primary-200)]'
            : 'bg-white text-[var(--color-text-soft)] border-[var(--color-border-soft)] hover:border-[var(--color-border)]'"
          @click="toggleTag(tag.id)"
        >
          <Check v-if="form.tagIds.includes(tag.id)" :size="12" />
          {{ tag.name }}
        </button>
      </div>
      <p v-if="errors.tags" class="mt-1 text-xs text-red-600">{{ errors.tags }}</p>
    </div>

    <div v-if="mode === 'edit'">
      <label for="problem-status" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
        {{ t('problems.statusLabel') }}
      </label>
      <select id="problem-status" v-model="form.status" :class="inputClass">
        <option value="open">{{ t('problem.status.open') }}</option>
        <option value="in_progress">{{ t('problem.status.in_progress') }}</option>
        <option value="solved">{{ t('problem.status.solved') }}</option>
        <option value="unresolved">{{ t('problem.status.unresolved') }}</option>
      </select>
    </div>

    <div class="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
      <button
        type="button"
        class="px-4 py-2.5 text-sm font-medium text-[var(--color-text)] bg-white border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)] transition-colors"
        @click="emit('cancel')"
      >
        {{ t('actions.cancel') }}
      </button>
      <button
        type="submit"
        :disabled="submitting"
        class="px-5 py-2.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {{ submitting ? t('common.loading') : mode === 'create' ? t('problems.publish') : t('problems.save') }}
      </button>
    </div>
  </form>
</template>
