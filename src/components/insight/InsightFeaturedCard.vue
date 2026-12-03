<script setup lang="ts">
import type { InsightArticle } from '@/api/insight'
import { computed } from 'vue'
import { useLocaleStore } from '@/stores/locale'

const props = defineProps<{ article: InsightArticle | null }>()

const localeStore = useLocaleStore()

const catName = computed(() => {
  if (!props.article?.category) return ''
  return localeStore.currentLocale === 'en'
    ? (props.article.category.nameEn || props.article.category.nameZh)
    : (props.article.category.nameZh || props.article.category.nameEn)
})
</script>

<template>
  <RouterLink
    v-if="article"
    :to="`/insight/articles/${article.lang}/${article.slug}`"
    class="group relative block rounded-xl overflow-hidden"
  >
    <!-- Background image -->
    <div class="relative aspect-[21/9] sm:aspect-[24/9] bg-slate-800">
      <img
        v-if="article.coverImage"
        :src="article.coverImage"
        :alt="article.title"
        class="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/70 to-slate-900/20" />
    </div>

    <!-- Overlay content -->
    <div class="absolute inset-0 flex flex-col justify-end p-5 sm:p-8">
      <span
        v-if="catName"
        class="inline-block self-start px-2.5 py-1 mb-3 text-[11px] font-bold uppercase tracking-wider bg-blue-500 text-white rounded"
      >
        {{ catName }}
      </span>
      <h2 class="text-xl sm:text-3xl font-bold text-white leading-tight max-w-3xl group-hover:text-blue-200 transition-colors">
        {{ article.title }}
      </h2>
      <p v-if="article.summary" class="mt-2 text-sm sm:text-base text-slate-200 line-clamp-2 max-w-2xl">
        {{ article.summary }}
      </p>
      <div class="mt-3 flex items-center gap-2 text-xs sm:text-sm text-slate-300">
        <span v-if="article.author">{{ article.author.displayNameZh || article.author.displayNameEn }}</span>
        <span v-if="article.publishedAt">·</span>
        <span v-if="article.publishedAt">{{ new Date(article.publishedAt).toLocaleDateString() }}</span>
        <span v-if="article.readingTimeMin">· {{ article.readingTimeMin }} min read</span>
      </div>
    </div>
  </RouterLink>

  <div v-else class="aspect-[21/9] bg-gray-100 rounded-xl flex items-center justify-center text-slate-400">
    Featured article
  </div>
</template>
