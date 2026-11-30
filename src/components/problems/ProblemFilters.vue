<script setup lang="ts">
import { computed, ref } from 'vue'
import { Search, X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import type { ProblemCategory, ProblemTag } from '@/api/problems'
import type { ProblemFilterState } from './types'

const props = defineProps<{
  modelValue: ProblemFilterState
  categories: ProblemCategory[]
  tags: ProblemTag[]
}>()
const emit = defineEmits<{ (event: 'update:modelValue', value: ProblemFilterState): void }>()
const { t, locale } = useI18n()

const hasFilters = computed(() =>
  Boolean(props.modelValue.q || props.modelValue.categoryId || props.modelValue.tagId || props.modelValue.status),
)

const searchInput = ref<HTMLInputElement | null>(null)

function submitSearch() {
  patch({ q: searchInput.value?.value.trim() ?? '' })
}

function patch(part: Partial<ProblemFilterState>) {
  emit('update:modelValue', { ...props.modelValue, ...part })
}

function categoryLabel(category: ProblemCategory) {
  return category.nameTranslations[locale.value] ?? category.name
}
</script>

<template>
  <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-4 sm:p-5 space-y-4">
    <form class="relative" @submit.prevent="submitSearch">
      <Search :size="16" class="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-soft)]" />
      <input
        ref="searchInput"
        :value="modelValue.q"
        type="search"
        maxlength="100"
        :placeholder="t('problems.searchPlaceholder')"
        class="w-full pl-10 pr-10 py-2.5 text-sm bg-[var(--color-bg-soft)] border border-transparent rounded-lg focus:bg-white focus:border-[var(--color-primary-600)] focus:outline-none transition-all"
        @change="patch({ q: ($event.target as HTMLInputElement).value.trim() })"
      />
      <button
        v-if="modelValue.q"
        type="button"
        class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
        :aria-label="t('problems.clearFilters')"
        @click="patch({ q: '' })"
      >
        <X :size="15" />
      </button>
    </form>

    <div class="flex flex-wrap items-center gap-2">
      <button
        type="button"
        class="px-3 py-1.5 text-xs font-medium rounded-full border transition-colors"
        :class="modelValue.categoryId === ''
          ? 'bg-[var(--color-primary-600)] text-white border-[var(--color-primary-600)]'
          : 'bg-white text-[var(--color-text-soft)] border-[var(--color-border-soft)] hover:border-[var(--color-border)]'"
        @click="patch({ categoryId: '' })"
      >
        {{ t('problems.allCategories') }}
      </button>
      <button
        v-for="category in categories"
        :key="category.id"
        type="button"
        class="px-3 py-1.5 text-xs font-medium rounded-full border transition-colors"
        :class="modelValue.categoryId === category.id
          ? 'bg-[var(--color-primary-600)] text-white border-[var(--color-primary-600)]'
          : 'bg-white text-[var(--color-text-soft)] border-[var(--color-border-soft)] hover:border-[var(--color-border)]'"
        @click="patch({ categoryId: category.id })"
      >
        {{ categoryLabel(category) }}
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      <select
        :value="modelValue.status"
        class="px-3 py-1.5 text-xs bg-[var(--color-bg-soft)] border border-transparent rounded-md focus:border-[var(--color-primary-600)] focus:outline-none"
        :aria-label="t('problems.statusLabel')"
        @change="patch({ status: ($event.target as HTMLSelectElement).value })"
      >
        <option value="">{{ t('problems.allStatuses') }}</option>
        <option value="open">{{ t('problem.status.open') }}</option>
        <option value="in_progress">{{ t('problem.status.in_progress') }}</option>
        <option value="solved">{{ t('problem.status.solved') }}</option>
        <option value="unresolved">{{ t('problem.status.unresolved') }}</option>
      </select>

      <select
        :value="modelValue.tagId"
        class="px-3 py-1.5 text-xs bg-[var(--color-bg-soft)] border border-transparent rounded-md focus:border-[var(--color-primary-600)] focus:outline-none max-w-[12rem]"
        :aria-label="t('problems.tagsLabel')"
        @change="patch({ tagId: ($event.target as HTMLSelectElement).value })"
      >
        <option value="">{{ t('problems.allTags') }}</option>
        <option v-for="tag in tags" :key="tag.id" :value="tag.id">{{ tag.name }}</option>
      </select>

      <div class="inline-flex rounded-md bg-[var(--color-bg-soft)] p-0.5 ml-auto">
        <button
          type="button"
          class="px-3 py-1 text-xs font-medium rounded transition-colors"
          :class="modelValue.sort === 'latest' ? 'bg-white text-[var(--color-text)] shadow-sm' : 'text-[var(--color-text-soft)]'"
          @click="patch({ sort: 'latest' })"
        >
          {{ t('problems.sortLatest') }}
        </button>
        <button
          type="button"
          class="px-3 py-1 text-xs font-medium rounded transition-colors"
          :class="modelValue.sort === 'popular' ? 'bg-white text-[var(--color-text)] shadow-sm' : 'text-[var(--color-text-soft)]'"
          @click="patch({ sort: 'popular' })"
        >
          {{ t('problems.sortPopular') }}
        </button>
      </div>

      <button
        v-if="hasFilters"
        type="button"
        class="px-2.5 py-1.5 text-xs text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
        @click="patch({ q: '', categoryId: '', tagId: '', status: '' })"
      >
        {{ t('problems.clearFilters') }}
      </button>
    </div>
  </div>
</template>
