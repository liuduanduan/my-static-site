<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useSeo } from '@/composables/useSeo'
import {
  fetchInsightArticle,
  fetchInsightAdSlots,
  type InsightAdSlot as InsightAdSlotType,
  type InsightArticle,
} from '@/api/insight'
import InsightBreadcrumb from '@/components/insight/InsightBreadcrumb.vue'
import InsightArticleBody from '@/components/insight/InsightArticleBody.vue'
import InsightAuthorCard from '@/components/insight/InsightAuthorCard.vue'
import InsightArticleCard from '@/components/insight/InsightArticleCard.vue'
import InsightLanguageSwitcher from '@/components/insight/InsightLanguageSwitcher.vue'
import InsightAdSlot from '@/components/insight/InsightAdSlot.vue'

const route = useRoute()

const article = ref<InsightArticle | null>(null)
const related = ref<InsightArticle[]>([])
const hreflang = ref<{ zhCN?: string; en?: string }>({})
const breadcrumbs = ref<Array<{ name: string; url?: string }>>([])
const adSlots = ref<InsightAdSlotType[]>([])
const loading = ref(true)
const error = ref<string | null>(null)
const activeTab = ref<'body' | 'ai' | 'translate' | 'sources'>('body')

const lang = computed(() => String(route.params.lang || 'zh-CN'))
const slug = computed(() => String(route.params.slug || ''))

useSeo(() => ({
  title: article.value?.seoTitle || article.value?.title || 'Article',
  description: article.value?.seoDescription || article.value?.summary || '',
  path: route.fullPath,
  type: 'article',
  noindex: article.value?.noindex === 1,
  image: article.value?.coverImage || null,
}))

async function load() {
  loading.value = true
  error.value = null
  try {
    const data = await fetchInsightArticle(lang.value as any, slug.value)
    article.value = data.article
    related.value = data.related
    hreflang.value = data.hreflang
    breadcrumbs.value = [
      { name: 'Home', url: '/insight' },
      ...(data.breadcrumbs.length > 0
        ? data.breadcrumbs.slice(0, -1).map((b) => ({ name: b.name, url: b.url }))
        : []),
      { name: data.article.title },
    ]
    try {
      const ads = await fetchInsightAdSlots('article')
      adSlots.value = ads.slots
    } catch {}
  } catch (e: any) {
    error.value = e?.message || 'Failed to load article'
  } finally {
    loading.value = false
  }
}

watch(
  () => [route.params.lang, route.params.slug],
  () => load(),
)
onMounted(load)

const catUrl = computed(() => {
  if (!article.value?.category) return '#'
  return `/insight/categories/${article.value.category.id}/${article.value.lang}`
})
</script>

<template>
  <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
    <template v-if="loading">
      <div class="animate-pulse space-y-4">
        <div class="h-4 bg-gray-200 rounded w-1/3" />
        <div class="h-10 bg-gray-200 rounded w-5/6" />
        <div class="h-6 bg-gray-100 rounded w-2/3" />
      </div>
    </template>

    <template v-else-if="error">
      <div class="py-20 text-center">
        <p class="text-red-600 mb-4">{{ error }}</p>
        <RouterLink to="/insight" class="text-blue-600 hover:underline">← Back to AI INSIGHT home</RouterLink>
      </div>
    </template>

    <template v-else-if="article">
      <!-- Breadcrumb -->
      <div class="mb-6">
        <InsightBreadcrumb :items="breadcrumbs" />
      </div>

      <!-- Header card / copyright card -->
      <header class="mb-8 pb-6 border-b border-gray-200">
        <div class="flex items-center gap-3 mb-3">
          <RouterLink
            :to="catUrl"
            class="inline-flex items-center px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 rounded"
          >
            {{ article.category?.nameZh || article.category?.nameEn || 'Article' }}
          </RouterLink>
          <span v-if="article.isBreaking" class="text-[11px] font-bold uppercase tracking-wider bg-red-600 text-white px-2 py-1 rounded">
            Breaking
          </span>
          <InsightLanguageSwitcher
            :zh-href="hreflang.zhCN"
            :en-href="hreflang.en"
          />
        </div>
        <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 leading-tight tracking-tight">
          {{ article.title }}
        </h1>
        <p v-if="article.summary" class="mt-3 text-lg text-slate-600 leading-relaxed">
          {{ article.summary }}
        </p>
        <div class="mt-4 flex items-center gap-4 text-sm text-slate-500 flex-wrap">
          <RouterLink
            v-if="article.author"
            :to="`/insight/authors/${article.author.slug}`"
            class="flex items-center gap-2 hover:text-blue-600"
          >
            <div class="w-7 h-7 rounded-full bg-slate-200 overflow-hidden flex items-center justify-center text-xs font-semibold text-slate-500">
              <img v-if="article.author.avatarUrl" :src="article.author.avatarUrl" class="w-full h-full object-cover" />
              <span v-else>{{ (article.author.displayNameZh || article.author.displayNameEn).charAt(0) }}</span>
            </div>
            <span>{{ article.author.displayNameZh || article.author.displayNameEn }}</span>
          </RouterLink>
          <span v-if="article.publishedAt">Published {{ new Date(article.publishedAt).toLocaleDateString() }}</span>
          <span v-if="article.readingTimeMin">· {{ article.readingTimeMin }} min read</span>
          <span v-if="article.wordCount">· {{ article.wordCount }} words</span>
        </div>
      </header>

      <!-- Cover -->
      <figure v-if="article.coverImage" class="mb-8">
        <img :src="article.coverImage" :alt="article.title" class="w-full rounded-lg object-cover max-h-[480px]" />
        <figcaption v-if="article.coverCaption" class="mt-2 text-sm text-slate-500 text-center">
          {{ article.coverCaption }}
        </figcaption>
      </figure>

      <div class="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-10">
        <!-- Main column -->
        <div>
          <!-- Tabs -->
          <div class="border-b border-gray-200 mb-6">
            <nav class="flex gap-6 -mb-px text-sm">
              <button
                type="button"
                class="py-2 font-medium transition-colors"
                :class="activeTab === 'body' ? 'border-b-2 border-blue-600 text-blue-700' : 'text-slate-500 hover:text-slate-800'"
                @click="activeTab = 'body'"
              >全文</button>
              <button
                type="button"
                class="py-2 font-medium transition-colors"
                :class="activeTab === 'ai' ? 'border-b-2 border-blue-600 text-blue-700' : 'text-slate-500 hover:text-slate-800'"
                @click="activeTab = 'ai'"
              >AI Insight</button>
              <button
                v-if="hreflang.zhCN || hreflang.en"
                type="button"
                class="py-2 font-medium transition-colors"
                :class="activeTab === 'translate' ? 'border-b-2 border-blue-600 text-blue-700' : 'text-slate-500 hover:text-slate-800'"
                @click="activeTab = 'translate'"
              >翻译</button>
              <button
                type="button"
                class="py-2 font-medium transition-colors"
                :class="activeTab === 'sources' ? 'border-b-2 border-blue-600 text-blue-700' : 'text-slate-500 hover:text-slate-800'"
                @click="activeTab = 'sources'"
              >来源</button>
            </nav>
          </div>

          <!-- Tab content -->
          <div v-if="activeTab === 'body'">
            <InsightArticleBody :html="article.bodyHtml" />
          </div>
          <div v-else-if="activeTab === 'ai'" class="bg-gradient-to-br from-blue-50 to-slate-50 border border-blue-100 rounded-xl p-6">
            <div class="flex items-center gap-2 mb-4">
              <div class="w-8 h-8 bg-blue-600 rounded-md flex items-center justify-center text-white font-bold text-xs">AI</div>
              <h3 class="text-lg font-bold text-slate-900">AI Insight · 深度解读</h3>
            </div>
            <InsightArticleBody v-if="article.bodyHtml" :html="article.bodyHtml" />
            <p v-else class="text-sm text-slate-500">AI 深度解读内容生成中…</p>
            <p class="mt-6 text-xs text-slate-400 italic">
              本栏内容由 AI INSIGHT 编辑团队联合行业研究生成，仅供参考。
            </p>
          </div>
          <div v-else-if="activeTab === 'translate'" class="py-4">
            <p class="text-sm text-slate-600 mb-3">本文有其他语言版本：</p>
            <div class="flex gap-3">
              <RouterLink
                v-if="hreflang.zhCN"
                :to="hreflang.zhCN"
                class="px-4 py-2 text-sm rounded-md border border-gray-300 hover:border-blue-500 hover:text-blue-600 transition"
              >阅读中文版 →</RouterLink>
              <RouterLink
                v-if="hreflang.en"
                :to="hreflang.en"
                class="px-4 py-2 text-sm rounded-md border border-gray-300 hover:border-blue-500 hover:text-blue-600 transition"
              >Read English version →</RouterLink>
            </div>
          </div>
          <div v-else-if="activeTab === 'sources'" class="py-4">
            <h4 class="font-semibold mb-2">主要来源</h4>
            <p class="text-sm text-slate-500">后端 sources 信息待接入。</p>
          </div>

          <!-- Ad slot inline -->
          <InsightAdSlot
            v-if="adSlots.find((s) => s.position === 'article_inline')?.content"
            :content="adSlots.find((s) => s.position === 'article_inline')!.content"
            :sponsor-name="adSlots.find((s) => s.position === 'article_inline')!.sponsorName"
          />

          <!-- Bottom nav -->
          <nav class="mt-12 pt-6 border-t border-gray-200 flex justify-between text-sm">
            <RouterLink v-if="breadcrumbs.length > 1" :to="breadcrumbs[breadcrumbs.length - 2]!.url!" class="text-blue-600 hover:underline">
              ← Back
            </RouterLink>
            <span v-else />
            <RouterLink v-if="related[0]" :to="`/insight/articles/${related[0].lang}/${related[0].slug}`" class="text-blue-600 hover:underline ml-auto">
              Next: {{ related[0].title }} →
            </RouterLink>
          </nav>

          <!-- Related -->
          <section v-if="related.length > 0" class="mt-12">
            <h3 class="text-lg font-bold text-slate-900 mb-4">相关推荐</h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <InsightArticleCard
                v-for="a in related"
                :key="a.id"
                :article="a"
                variant="list"
              />
            </div>
          </section>
        </div>

        <!-- Sidebar -->
        <aside class="space-y-6">
          <!-- Author card -->
          <InsightAuthorCard v-if="article.author" :author="article.author" />

          <!-- Sidebar ad -->
          <InsightAdSlot
            v-if="adSlots.find((s) => s.position === 'sidebar')?.content"
            :content="adSlots.find((s) => s.position === 'sidebar')!.content"
            :sponsor-name="adSlots.find((s) => s.position === 'sidebar')!.sponsorName"
          />

          <!-- Latest -->
          <div>
            <h4 class="text-sm font-bold text-slate-900 uppercase tracking-wider border-b border-gray-200 pb-2 mb-3">
              Latest
            </h4>
            <div class="space-y-3">
              <InsightArticleCard
                v-for="a in related.slice(0, 4)"
                :key="a.id"
                :article="a"
                variant="compact"
              />
            </div>
          </div>
        </aside>
      </div>
    </template>
  </div>
</template>
