<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useSeo } from '@/composables/useSeo'
import { fetchInsightCategory, fetchInsightArticles, type InsightArticle, type InsightCategory } from '@/api/insight'
import InsightArticleCard from '@/components/insight/InsightArticleCard.vue'

const route = useRoute()
const slug = computed(() => String(route.params.slug))
const lang = computed(() => (String(route.params.lang || 'zh-CN')) as 'zh-CN' | 'en')

const category = ref<InsightCategory | null>(null)
const items = ref<InsightArticle[]>([])
const loading = ref(true)

useSeo(() => ({
  title: category.value?.nameZh || category.value?.nameEn || 'Category',
  description: category.value?.descriptionZh || category.value?.descriptionEn || '',
  path: route.fullPath,
  type: 'website',
}))

onMounted(async () => {
  loading.value = true
  try {
    try {
      const res = await fetchInsightCategory(slug.value)
      category.value = res.category
      items.value = res.articles.items
    } catch {
      const res = await fetchInsightArticles({ lang: lang.value, limit: 30 })
      items.value = res.items.filter((a: any) => a.categoryId === slug.value)
    }
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <header class="mb-10 border-b border-gray-200 pb-8">
      <div v-if="category" class="mb-2">
        <span class="text-xs font-bold uppercase tracking-widest text-blue-600">{{ category.nameZh || category.nameEn }}</span>
      </div>
      <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">
        {{ category?.nameZh || category?.nameEn || 'Category' }}
      </h1>
      <p v-if="category?.descriptionZh || category?.descriptionEn" class="mt-3 text-slate-600 max-w-2xl leading-relaxed">
        {{ category.descriptionZh || category.descriptionEn }}
      </p>
    </header>

    <div v-if="loading" class="text-center py-20 text-slate-400">Loading...</div>
    <div v-else-if="items.length === 0" class="text-center py-20">
      <p class="text-slate-400">暂无文章。</p>
      <RouterLink to="/insight" class="inline-block mt-4 text-blue-600 hover:underline">← 返回首页</RouterLink>
    </div>
    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      <InsightArticleCard v-for="a in items" :key="a.id" :article="a" variant="list" />
    </div>
  </div>
</template>
