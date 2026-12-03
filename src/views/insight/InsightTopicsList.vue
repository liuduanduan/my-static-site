<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { fetchInsightTopics, type InsightTopic } from '@/api/insight'
import InsightTopicCard from '@/components/insight/InsightTopicCard.vue'
import { useSeo } from '@/composables/useSeo'

useSeo(() => ({ title: '专题追踪 · AI INSIGHT', path: '/insight/topics', type: 'website' }))

const topics = ref<InsightTopic[]>([])
const loading = ref(true)

onMounted(async () => {
  try {
    const res = await fetchInsightTopics()
    topics.value = res.topics
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <header class="mb-10 border-b border-gray-200 pb-6">
      <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight">专题追踪</h1>
      <p class="mt-2 text-slate-600">持续关注的 AI 核心方向与重要主题。</p>
    </header>

    <div v-if="loading" class="text-center py-20 text-slate-400">Loading...</div>
    <div v-else-if="topics.length === 0" class="text-center py-20 text-slate-400">暂无专题。</div>
    <div v-else class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      <InsightTopicCard v-for="t in topics" :key="t.id" :topic="t" />
    </div>
  </div>
</template>
