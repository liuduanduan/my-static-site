<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Eye, MessageSquare, Lightbulb, ArrowUp } from '@lucide/vue'
import StatusBadge from './StatusBadge.vue'
import type { Problem } from '@/api/problems'
import { formatDate } from '@/utils/date'
import { isDemoProblem } from '@/utils/demo'

defineProps<{ problem: Problem }>()
const { t, locale } = useI18n()
</script>

<template>
  <article
    class="group bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6 hover:border-[var(--color-border)] hover:shadow-sm transition-all"
  >
    <div class="flex items-start justify-between gap-3 mb-2">
      <RouterLink
        :to="`/problems/${problem.id}`"
        class="text-base sm:text-lg font-semibold text-[var(--color-text)] leading-snug group-hover:text-[var(--color-primary-700)] transition-colors"
      >
        {{ problem.title }}
      </RouterLink>
      <StatusBadge :status="problem.status" />
    </div>

    <p class="text-sm text-[var(--color-text-soft)] leading-relaxed whitespace-pre-line line-clamp-2 mb-4">
      {{ problem.content }}
    </p>

    <div class="flex flex-wrap items-center gap-2 mb-4">
      <span
        v-if="isDemoProblem(problem)"
        class="px-2 py-0.5 text-xs rounded-md border border-amber-200 bg-amber-50 text-amber-700"
      >
        {{ t('demo.problemBadge') }}
      </span>
      <span
        v-if="problem.category"
        class="px-2 py-0.5 text-xs rounded-md bg-[var(--color-bg-soft)] text-[var(--color-text-soft)]"
      >
        {{ problem.category.nameTranslations[locale] ?? problem.category.name }}
      </span>
      <span
        v-for="tag in problem.tags"
        :key="tag.id"
        class="px-2 py-0.5 text-xs rounded-md border border-[var(--color-border-soft)] text-[var(--color-text-soft)]"
      >
        #{{ tag.name }}
      </span>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--color-text-soft)]">
      <div class="flex items-center gap-3">
        <span class="inline-flex items-center gap-1">
          <Eye :size="14" />{{ problem.viewsCount }}
        </span>
        <span class="inline-flex items-center gap-1">
          <Lightbulb :size="14" />{{ problem.stats.solutions }}
        </span>
        <span class="inline-flex items-center gap-1">
          <MessageSquare :size="14" />{{ problem.stats.comments }}
        </span>
        <span class="inline-flex items-center gap-1">
          <ArrowUp :size="14" />{{ problem.stats.votes }}
        </span>
      </div>
      <div class="flex items-center gap-2">
        <span class="truncate max-w-[10rem]">{{ problem.author.displayName }}</span>
        <span aria-hidden="true">·</span>
        <time :datetime="problem.createdAt">{{ formatDate(problem.createdAt, locale) }}</time>
      </div>
    </div>

    <div v-if="$slots.actions" class="flex items-center gap-2 mt-4 pt-4 border-t border-[var(--color-border-soft)]">
      <slot name="actions" />
    </div>
  </article>
</template>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
