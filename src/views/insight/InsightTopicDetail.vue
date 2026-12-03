<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useSeo } from '@/composables/useSeo'
import { fetchInsightTopic, fetchInsightTopics, type InsightArticle, type InsightTopic } from '@/api/insight'
import InsightArticleCard from '@/components/insight/InsightArticleCard.vue'

const route = useRoute()
const slug = computed(() => String(route.params.slug))

const topic = ref<InsightTopic | null>(null)
const items = ref<InsightArticle[]>([])
const loading = ref(true)

useSeo(() => ({
  title: topic.value?.titleZh || topic.value?.titleEn || 'Topic',
  path: route.fullPath,
  type: 'website',
}))

onMounted(async () => {
  loading.value = true
  try {
    try {
      const res = await fetchInsightTopic(slug.value)
      topic.value = res.topic
      items.value = res.articles
    } catch {
      // fallback: 从列表里找
      const res = await fetchInsightTopics()
      topic.value = res.topics.find((t) => t.slug === slug.value) || null
    }
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <RouterLink to="/insight/topics" class="text-sm text-blue-600 hover:underline mb-4 inline-block">← 全部专题</RouterLink>
    <header v-if="topic" class="mb-10">
      <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">{{ topic.titleZh || topic.titleEn }}</h1>
      <p v-if="topic.summaryZh || topic.summaryEn" class="mt-3 text-slate-600 leading-relaxed">
        {{ topic.summaryZh || topic.summaryEn }}
      </p>
    </header>
    <div v-else-if="!loading" class="text-center py-20 text-slate-400">专题不存在。</div>

    <div v-if="topic">
      <div v-if="loading" class="text-center py-20 text-slate-400">Loading...</div>
      <div v-else-if="items.length === 0" class="text-center py-20 text-slate-400">专题暂无文章。</div>
      <div v-else class="space-y-5">
        <InsightArticleCard v-for="a in items" :key="a.id" :article="a" variant="list" />
      </div>
    </div>
  </div>
</template>
