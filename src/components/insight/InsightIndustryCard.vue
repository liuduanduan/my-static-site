<script setup lang="ts">
import type { InsightArticle } from '@/api/insight'

defineProps<{ article: InsightArticle }>()
</script>

<template>
  <RouterLink
    :to="`/insight/articles/${article.lang}/${article.slug}`"
    class="group flex gap-3 p-3 rounded-lg hover:bg-slate-50 transition-colors"
  >
    <div
      v-if="article.coverImage"
      class="w-16 h-16 flex-shrink-0 bg-slate-100 rounded-md overflow-hidden"
    >
      <img
        :src="article.coverImage"
        :alt="article.title"
        loading="lazy"
        class="w-full h-full object-cover"
      />
    </div>
    <div class="flex-1 min-w-0">
      <span class="text-[10px] font-bold uppercase tracking-wider text-amber-600">
        INDUSTRY
      </span>
      <h4 class="text-sm font-semibold text-slate-900 group-hover:text-blue-700 line-clamp-2 leading-snug">
        {{ article.title }}
      </h4>
      <p v-if="article.readingTimeMin" class="text-[11px] text-slate-500 mt-0.5">
        {{ article.readingTimeMin }} min
      </p>
    </div>
  </RouterLink>
</template>
