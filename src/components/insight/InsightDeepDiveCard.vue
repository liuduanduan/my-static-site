<script setup lang="ts">
import type { InsightArticle } from '@/api/insight'
import { computed } from 'vue'
import { useLocaleStore } from '@/stores/locale'

const props = defineProps<{ article: InsightArticle }>()

const localeStore = useLocaleStore()

const catName = computed(() => {
  if (!props.article.category) return ''
  return localeStore.currentLocale === 'en'
    ? (props.article.category.nameEn || props.article.category.nameZh)
    : (props.article.category.nameZh || props.article.category.nameEn)
})
</script>

<template>
  <RouterLink
    :to="`/insight/articles/${article.lang}/${article.slug}`"
    class="group block relative border-l-4 border-blue-600 pl-5 py-1"
  >
    <span
      v-if="catName"
      class="inline-block text-[10px] font-bold uppercase tracking-wider text-blue-600 mb-1"
    >
      {{ catName }}
    </span>
    <h3 class="text-base sm:text-lg font-semibold text-slate-900 group-hover:text-blue-700 transition-colors leading-snug line-clamp-2">
      {{ article.title }}
    </h3>
    <p v-if="article.summary" class="mt-1 text-sm text-slate-600 leading-relaxed line-clamp-3">
      {{ article.summary }}
    </p>
    <div class="mt-2 flex items-center gap-2 text-xs text-slate-500">
      <span v-if="article.author">{{ article.author.displayNameZh || article.author.displayNameEn }}</span>
      <span v-if="article.readingTimeMin">· {{ article.readingTimeMin }} min read</span>
    </div>
  </RouterLink>
</template>
