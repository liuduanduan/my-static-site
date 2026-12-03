<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useSeo } from '@/composables/useSeo'
import { fetchInsightHome, fetchInsightAdSlots, type InsightAdSlot as InsightAdSlotType, type InsightArticle, type InsightTopic } from '@/api/insight'
import { useLocaleStore } from '@/stores/locale'
import InsightFeaturedCard from '@/components/insight/InsightFeaturedCard.vue'
import InsightArticleCard from '@/components/insight/InsightArticleCard.vue'
import InsightTopicCard from '@/components/insight/InsightTopicCard.vue'
import InsightAdSlot from '@/components/insight/InsightAdSlot.vue'

const localeStore = useLocaleStore()

const featured = ref<InsightArticle | null>(null)
const news = ref<InsightArticle[]>([])
const modelDynamics = ref<InsightArticle[]>([])
const industry = ref<InsightArticle[]>([])
const deepDive = ref<InsightArticle[]>([])
const topics = ref<InsightTopic[]>([])
const adSlots = ref<InsightAdSlotType[]>([])
const loading = ref(true)

useSeo(() => ({
  title: 'AI INSIGHT — 专业 AI 科技媒体',
  description: '面向全球 AI 从业者的专业科技媒体：模型动态、行业洞察、深度解读。',
  path: '/insight',
  type: 'website',
}))

async function load() {
  loading.value = true
  try {
    const lang = localeStore.currentLocale === 'zh-CN' ? 'zh-CN' : 'en'
    const home = await fetchInsightHome(lang)
    featured.value = home.featured
    news.value = home.latest.slice(0, 3)
    deepDive.value = home.deepDive.slice(0, 4)
    modelDynamics.value = home.modelDynamics.slice(0, 3)
    industry.value = home.industry.slice(0, 3)
    topics.value = home.topics.slice(0, 3)
    try {
      const ads = await fetchInsightAdSlots('home')
      adSlots.value = ads.slots
    } catch {}
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <!-- Hero -->
    <section aria-label="Featured article" class="mb-10">
      <InsightFeaturedCard :article="featured" />
    </section>

    <!-- 3 Columns -->
    <section class="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
      <!-- News -->
      <div>
        <div class="flex items-baseline justify-between mb-4">
          <h2 class="text-lg font-bold text-slate-900 border-l-4 border-blue-600 pl-3">AI NEWS</h2>
          <RouterLink to="/insight/categories/news/zh-CN" class="text-xs text-blue-600 hover:underline">View all →</RouterLink>
        </div>
        <div class="space-y-5">
          <InsightArticleCard
            v-for="a in news"
            :key="a.id"
            :article="a"
            variant="list"
          />
          <div v-if="!loading && news.length === 0" class="text-sm text-slate-400 py-4">
            No news yet.
          </div>
        </div>
      </div>

      <!-- Model Dynamics -->
      <div>
        <div class="flex items-baseline justify-between mb-4">
          <h2 class="text-lg font-bold text-slate-900 border-l-4 border-emerald-600 pl-3">MODEL DYNAMICS</h2>
          <RouterLink to="/insight/categories/model-dynamics/zh-CN" class="text-xs text-blue-600 hover:underline">View all →</RouterLink>
        </div>
        <div class="space-y-2">
          <InsightArticleCard
            v-for="a in modelDynamics"
            :key="a.id"
            :article="a"
            variant="compact"
          />
          <div v-if="!loading && modelDynamics.length === 0" class="text-sm text-slate-400 py-4">
            No model news.
          </div>
        </div>
      </div>

      <!-- Industry -->
      <div>
        <div class="flex items-baseline justify-between mb-4">
          <h2 class="text-lg font-bold text-slate-900 border-l-4 border-amber-600 pl-3">INDUSTRY</h2>
          <RouterLink to="/insight/categories/industry/zh-CN" class="text-xs text-blue-600 hover:underline">View all →</RouterLink>
        </div>
        <div class="space-y-2">
          <InsightArticleCard
            v-for="a in industry"
            :key="a.id"
            :article="a"
            variant="compact"
          />
          <div v-if="!loading && industry.length === 0" class="text-sm text-slate-400 py-4">
            No industry news.
          </div>
        </div>
      </div>
    </section>

    <!-- Ad slot 1 -->
    <InsightAdSlot
      v-if="adSlots[0]?.content"
      :content="adSlots[0].content"
      :sponsor-name="adSlots[0].sponsorName"
    />

    <!-- Deep Dive -->
    <section class="mb-12">
      <div class="flex items-baseline justify-between mb-5">
        <h2 class="text-xl font-bold text-slate-900">DEEP DIVE</h2>
        <RouterLink to="/insight/categories/deep-dive/zh-CN" class="text-sm text-blue-600 hover:underline">All deep dives →</RouterLink>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <RouterLink
          v-for="a in deepDive"
          :key="a.id"
          :to="`/insight/articles/${a.lang}/${a.slug}`"
          class="group block bg-white rounded-lg border border-gray-200 hover:border-blue-400 hover:shadow-md transition-all p-5"
        >
          <span class="text-[10px] font-bold uppercase tracking-wider text-blue-600 border-l-2 border-blue-600 pl-2">
            Deep Dive
          </span>
          <h3 class="mt-2 text-base font-semibold text-slate-900 group-hover:text-blue-700 leading-snug line-clamp-3">
            {{ a.title }}
          </h3>
          <p v-if="a.summary" class="mt-2 text-sm text-slate-600 line-clamp-3 leading-relaxed">
            {{ a.summary }}
          </p>
          <div class="mt-3 text-xs text-slate-500">
            {{ a.readingTimeMin ?? 0 }} min read
          </div>
        </RouterLink>
      </div>
    </section>

    <!-- Topics -->
    <section class="mb-10">
      <div class="flex items-baseline justify-between mb-5">
        <h2 class="text-xl font-bold text-slate-900">TOPICS</h2>
        <RouterLink to="/insight/topics" class="text-sm text-blue-600 hover:underline">All topics →</RouterLink>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <InsightTopicCard v-for="t in topics" :key="t.id" :topic="t" />
      </div>
    </section>
  </div>
</template>
