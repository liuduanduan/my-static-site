<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useSeo } from '@/composables/useSeo'
import { fetchInsightArticles, fetchInsightAuthor, type InsightArticle } from '@/api/insight'

const route = useRoute()
const slug = computed(() => String(route.params.slug))

const items = ref<InsightArticle[]>([])
const author = ref<any>(null)
const loading = ref(true)

useSeo(() => ({ title: '作者 · AI INSIGHT', path: route.fullPath, type: 'website' }))

onMounted(async () => {
  loading.value = true
  try {
    try {
      const res = await fetchInsightAuthor(slug.value)
      author.value = res.author
      items.value = res.articles.items
    } catch {
      const res = await fetchInsightArticles({ limit: 30 })
      items.value = res.items.filter((a: any) => a.author?.slug === slug.value)
    }
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <header class="mb-10 border-b border-gray-200 pb-6">
      <h1 class="text-3xl sm:text-4xl font-bold text-slate-900">作者主页</h1>
      <p v-if="author" class="mt-2 text-slate-600">{{ author.bioZh || author.bioEn || '' }}</p>
    </header>
    <div v-if="loading" class="text-center py-20 text-slate-400">Loading...</div>
    <div v-else-if="items.length === 0" class="text-center py-20 text-slate-400">暂无文章。</div>
    <div v-else class="space-y-5">
      <div v-for="a in items" :key="a.id" class="border-b border-gray-100 pb-5">
        <RouterLink :to="`/insight/articles/${a.lang}/${a.slug}`" class="block group">
          <h3 class="text-lg font-semibold text-slate-900 group-hover:text-blue-700">{{ a.title }}</h3>
          <p v-if="a.summary" class="mt-1 text-sm text-slate-600 line-clamp-2">{{ a.summary }}</p>
        </RouterLink>
      </div>
    </div>
  </div>
</template>
