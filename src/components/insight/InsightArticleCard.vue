<script setup lang="ts">
import type { InsightArticle } from '@/api/insight'
import { computed } from 'vue'
import { useLocaleStore } from '@/stores/locale'

const props = defineProps<{
  article: InsightArticle
  variant?: 'default' | 'compact' | 'list'
}>()

const localeStore = useLocaleStore()

const title = computed(() => props.article.title)
const summary = computed(() => props.article.summary)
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
    class="group flex gap-4"
    :class="{
      'flex-col gap-3': variant === 'default' || !variant,
      'flex-row gap-4': variant === 'compact' || variant === 'list',
    }"
  >
    <!-- Image -->
    <div
      v-if="article.coverImage && (variant === 'default' || !variant)"
      class="relative w-full aspect-[16/10] bg-gray-100 rounded overflow-hidden flex-shrink-0"
    >
      <img
        :src="article.coverImage"
        :alt="title"
        loading="lazy"
        class="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
      />
    </div>
    <div
      v-else-if="article.coverImage"
      class="relative w-28 h-20 sm:w-32 sm:h-24 bg-gray-100 rounded overflow-hidden flex-shrink-0"
    >
      <img
        :src="article.coverImage"
        :alt="title"
        loading="lazy"
        class="absolute inset-0 w-full h-full object-cover"
      />
    </div>

    <!-- Body -->
    <div class="flex-1 min-w-0">
      <div v-if="catName" class="mb-1">
        <span
          class="text-[11px] font-semibold uppercase tracking-wider text-blue-600 group-hover:text-blue-700"
        >
          {{ catName }}
        </span>
      </div>
      <h3
        class="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug line-clamp-2"
        :class="{ 'text-base': variant === 'compact' || variant === 'list', 'text-lg': !variant || variant === 'default' }"
      >
        {{ title }}
      </h3>
      <p
        v-if="summary && (variant === 'default' || !variant)"
        class="mt-1 text-sm text-slate-600 leading-relaxed line-clamp-2"
      >
        {{ summary }}
      </p>
      <div class="mt-2 flex items-center gap-2 text-xs text-slate-500">
        <span v-if="article.author">{{ article.author.displayNameZh || article.author.displayNameEn }}</span>
        <span v-if="article.publishedAt">·</span>
        <span v-if="article.publishedAt">{{ new Date(article.publishedAt).toLocaleDateString() }}</span>
        <span v-if="article.readingTimeMin">·</span>
        <span v-if="article.readingTimeMin">{{ article.readingTimeMin }} min read</span>
      </div>
    </div>
  </RouterLink>
</template>
