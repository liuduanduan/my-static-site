<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useSeo } from '@/composables/useSeo'
import { searchInsight, type InsightArticle } from '@/api/insight'
import InsightArticleCard from '@/components/insight/InsightArticleCard.vue'

const route = useRoute()
const router = useRouter()
const q = computed(() => String(route.query.q || ''))

const items = ref<InsightArticle[]>([])
const total = ref(0)
const loading = ref(false)
const input = ref(q.value)

useSeo(() => ({ title: `搜索 · ${q.value || 'AI INSIGHT'}`, path: route.fullPath, type: 'website' }))

watch(() => q.value, async (newQ) => {
  input.value = newQ
  if (!newQ.trim()) { items.value = []; total.value = 0; return }
  loading.value = true
  try {
    const res = await searchInsight({ q: newQ, limit: 30 })
    items.value = res.items
    total.value = res.total
  } finally {
    loading.value = false
  }
}, { immediate: true })

function submit() {
  router.replace({ name: 'insight-search', query: { q: input.value } })
}
</script>

<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
    <div class="mb-8">
      <div class="flex gap-2">
        <input
          v-model="input"
          type="search"
          placeholder="搜索 AI 新闻、模型、公司..."
          class="flex-1 px-4 py-3 rounded-lg border border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none text-base"
          @keyup.enter="submit"
        />
        <button @click="submit" class="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">搜索</button>
      </div>
    </div>

    <div v-if="loading" class="text-center py-16 text-slate-400">搜索中...</div>
    <div v-else-if="q && items.length === 0" class="text-center py-20 text-slate-500">
      <p class="text-lg">未找到 "{{ q }}" 的相关结果。</p>
      <p class="mt-2 text-sm text-slate-400">尝试其他关键词。</p>
    </div>
    <div v-else-if="q" class="space-y-4">
      <p class="text-sm text-slate-500 mb-6">找到 {{ total }} 条结果</p>
      <InsightArticleCard v-for="a in items" :key="a.id" :article="a" variant="list" />
    </div>
  </div>
</template>
