<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  Search,
  Plus,
  TrendingUp,
  CircleDot,
  Lightbulb,
  Users,
  ArrowRight,
  CheckCircle2,
  Clock,
} from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { fetchHomeOverview, type HomeOverview } from '@/api/home'
import UserAvatar from '@/components/common/UserAvatar.vue'

const { t, locale } = useI18n()
const router = useRouter()
const searchQuery = ref('')
const overview = ref<HomeOverview | null>(null)

function handleSearch() {
  const query = searchQuery.value.trim()
  if (!query) return
  router.push({ path: '/problems', query: { q: query } })
}

function formatNumber(value: number) {
  return new Intl.NumberFormat(locale.value).format(value)
}

onMounted(async () => {
  try {
    overview.value = await fetchHomeOverview()
  } catch {
    // 首页数据加载失败时保持空状态，不影响页面其他部分。
    overview.value = null
  }
})

const stats = computed(() => [
  { labelKey: 'home.stats.problems', value: formatNumber(overview.value?.stats.solvedProblems ?? 0) },
  { labelKey: 'home.stats.contributors', value: formatNumber(overview.value?.stats.contributors ?? 0) },
  { labelKey: 'home.stats.solutions', value: formatNumber(overview.value?.stats.verifiedSolutions ?? 0) },
  { labelKey: 'home.stats.countries', value: formatNumber(overview.value?.stats.countries ?? 0) },
])

const trendingProblems = computed(() => overview.value?.trending ?? [])
const unresolvedProblems = computed(() => overview.value?.unresolved ?? [])
const latestSolutions = computed(() => overview.value?.latestSolutions ?? [])
const topContributors = computed(() => overview.value?.topContributors ?? [])
</script>

<template>
  <div class="home-page">
    <!-- ============== Hero ============== -->
    <section class="bg-white border-b border-[var(--color-border-soft)]">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div class="max-w-3xl mx-auto text-center">
          <!-- Badge -->
          <div class="inline-flex items-center gap-2 px-3 py-1 bg-[var(--color-primary-50)] text-[var(--color-primary-700)] text-xs font-medium rounded-full mb-6">
            <span class="w-1.5 h-1.5 bg-[var(--color-primary-600)] rounded-full"></span>
            {{ t('home.heroBadge') }}
          </div>

          <!-- Title -->
          <h1 class="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-[var(--color-text)] mb-6 leading-tight">
            {{ t('home.heroTitle') }}
          </h1>

          <!-- Subtitle -->
          <p class="text-lg text-[var(--color-text-soft)] mb-8 max-w-2xl mx-auto">
            {{ t('home.heroSubtitle') }}
          </p>

          <!-- Search -->
          <form @submit.prevent="handleSearch" class="mb-6 max-w-xl mx-auto">
            <div class="relative">
              <Search :size="18" class="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-text-soft)]" />
              <input
                v-model="searchQuery"
                type="text"
                :placeholder="t('actions.searchPlaceholder')"
                class="w-full pl-11 pr-3 py-3 bg-[var(--color-bg-soft)] border border-[var(--color-border-soft)] rounded-lg focus:bg-white focus:border-[var(--color-primary-600)] focus:outline-none transition-all"
              />
            </div>
          </form>

          <!-- CTA -->
          <div class="flex flex-col sm:flex-row gap-3 justify-center">
            <RouterLink
              to="/ask"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[var(--color-primary-600)] text-white font-medium rounded-lg hover:bg-[var(--color-primary-700)] transition-colors"
            >
              <Plus :size="18" />
              {{ t('home.heroCtaPrimary') }}
            </RouterLink>
            <RouterLink
              to="/problems"
              class="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white text-[var(--color-text)] font-medium border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)] transition-colors"
            >
              {{ t('home.heroCtaSecondary') }}
              <ArrowRight :size="16" />
            </RouterLink>
          </div>
        </div>
      </div>
    </section>

    <!-- ============== Stats ============== -->
    <section class="bg-[var(--color-bg-soft)] border-b border-[var(--color-border-soft)]">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div class="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div v-for="s in stats" :key="s.labelKey" class="text-center">
            <div class="text-2xl sm:text-3xl font-bold text-[var(--color-text)] mb-1">{{ s.value }}</div>
            <div class="text-sm text-[var(--color-text-soft)]">{{ t(s.labelKey) }}</div>
          </div>
        </div>
      </div>
    </section>

    <!-- ============== How It Works ============== -->
    <section class="bg-white">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <h2 class="text-2xl sm:text-3xl font-bold text-center text-[var(--color-text)] mb-12">
          {{ t('home.howItWorks.title') }}
        </h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <div
            v-for="i in [1, 2, 3, 4]"
            :key="i"
            class="relative p-6 rounded-lg border border-[var(--color-border-soft)] hover:border-[var(--color-primary-300)] transition-colors"
          >
            <div class="w-10 h-10 bg-[var(--color-primary-50)] text-[var(--color-primary-700)] font-semibold rounded-lg flex items-center justify-center mb-4">
              {{ i }}
            </div>
            <h3 class="font-semibold text-[var(--color-text)] mb-2">{{ t(`home.howItWorks.steps.${i}.title`) }}</h3>
            <p class="text-sm text-[var(--color-text-soft)]">{{ t(`home.howItWorks.steps.${i}.desc`) }}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ============== Main content: 4 columns ============== -->
    <section class="bg-[var(--color-bg-soft)]">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <!-- Trending -->
          <div class="bg-white rounded-lg border border-[var(--color-border-soft)] p-6">
            <div class="flex items-center justify-between mb-4">
              <div class="flex items-center gap-2">
                <TrendingUp :size="20" class="text-[var(--color-primary-600)]" />
                <h3 class="font-semibold text-[var(--color-text)]">{{ t('home.sections.trending.title') }}</h3>
              </div>
              <RouterLink to="/problems" class="text-sm text-[var(--color-primary-600)] hover:underline">{{ t('actions.viewAll') }}</RouterLink>
            </div>
            <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ t('home.sections.trending.subtitle') }}</p>
            <div v-if="trendingProblems.length" class="space-y-3">
              <RouterLink
                v-for="p in trendingProblems"
                :key="p.id"
                :to="`/problems/${p.id}`"
                class="block p-3 rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
              >
                <div class="flex items-start gap-2">
                  <CheckCircle2 v-if="p.status === 'solved'" :size="16" class="text-green-500 mt-0.5 flex-shrink-0" />
                  <CircleDot v-else :size="16" class="text-orange-500 mt-0.5 flex-shrink-0" />
                  <div class="flex-1 min-w-0">
                    <h4 class="text-sm font-medium text-[var(--color-text)] line-clamp-2">{{ p.title }}</h4>
                    <div class="flex items-center gap-3 mt-1.5 text-xs text-[var(--color-text-soft)]">
                      <span class="px-1.5 py-0.5 bg-[var(--color-bg-soft)] rounded">{{ p.category ?? '—' }}</span>
                      <span>{{ t('problems.voteCount', { count: p.votes }) }}</span>
                      <span>{{ t('problems.solutionCount', { count: p.solutions }) }}</span>
                    </div>
                  </div>
                </div>
              </RouterLink>
            </div>
            <p v-else class="text-sm text-[var(--color-text-soft)]">{{ t('home.sections.trending.empty') }}</p>
          </div>

          <!-- Unresolved -->
          <div class="bg-white rounded-lg border border-[var(--color-border-soft)] p-6">
            <div class="flex items-center justify-between mb-4">
              <div class="flex items-center gap-2">
                <Clock :size="20" class="text-orange-500" />
                <h3 class="font-semibold text-[var(--color-text)]">{{ t('home.sections.unresolved.title') }}</h3>
              </div>
              <RouterLink to="/problems?status=open" class="text-sm text-[var(--color-primary-600)] hover:underline">{{ t('actions.viewAll') }}</RouterLink>
            </div>
            <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ t('home.sections.unresolved.subtitle') }}</p>
            <div v-if="unresolvedProblems.length" class="space-y-3">
              <RouterLink
                v-for="p in unresolvedProblems"
                :key="p.id"
                :to="`/problems/${p.id}`"
                class="block p-3 rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
              >
                <h4 class="text-sm font-medium text-[var(--color-text)] line-clamp-2">{{ p.title }}</h4>
                <div class="flex items-center gap-3 mt-1.5 text-xs text-[var(--color-text-soft)]">
                  <span class="px-1.5 py-0.5 bg-[var(--color-bg-soft)] rounded">{{ p.category ?? '—' }}</span>
                  <span>{{ t('problems.voteCount', { count: p.votes }) }}</span>
                  <span>{{ t('problems.solutionCount', { count: p.solutions }) }}</span>
                </div>
              </RouterLink>
            </div>
            <p v-else class="text-sm text-[var(--color-text-soft)]">{{ t('home.sections.unresolved.empty') }}</p>
          </div>

          <!-- Latest solutions -->
          <div class="bg-white rounded-lg border border-[var(--color-border-soft)] p-6">
            <div class="flex items-center justify-between mb-4">
              <div class="flex items-center gap-2">
                <Lightbulb :size="20" class="text-amber-500" />
                <h3 class="font-semibold text-[var(--color-text)]">{{ t('home.sections.latestSolutions.title') }}</h3>
              </div>
              <RouterLink to="/problems" class="text-sm text-[var(--color-primary-600)] hover:underline">{{ t('actions.viewAll') }}</RouterLink>
            </div>
            <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ t('home.sections.latestSolutions.subtitle') }}</p>
            <div v-if="latestSolutions.length" class="space-y-3">
              <RouterLink
                v-for="s in latestSolutions"
                :key="s.id"
                :to="`/solutions/${s.id}`"
                class="block p-3 rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
              >
                <h4 class="text-sm font-medium text-[var(--color-text)] line-clamp-2">{{ s.problemTitle }}</h4>
                <div class="flex items-center gap-2 mt-1.5 text-xs text-[var(--color-text-soft)]">
                  <span>@{{ s.authorUsername }}</span>
                  <span v-if="s.status === 'verified'" class="inline-flex items-center gap-1 text-green-600">
                    <CheckCircle2 :size="12" /> {{ t('solutions.status.verified') }}
                  </span>
                  <span v-else>{{ t('solutions.status.proposed') }}</span>
                </div>
              </RouterLink>
            </div>
            <p v-else class="text-sm text-[var(--color-text-soft)]">{{ t('home.sections.latestSolutions.empty') }}</p>
          </div>

          <!-- Top contributors -->
          <div class="bg-white rounded-lg border border-[var(--color-border-soft)] p-6">
            <div class="flex items-center justify-between mb-4">
              <div class="flex items-center gap-2">
                <Users :size="20" class="text-[var(--color-primary-600)]" />
                <h3 class="font-semibold text-[var(--color-text)]">{{ t('home.sections.topContributors.title') }}</h3>
              </div>
              <RouterLink to="/contributors" class="text-sm text-[var(--color-primary-600)] hover:underline">{{ t('actions.viewAll') }}</RouterLink>
            </div>
            <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ t('home.sections.topContributors.subtitle') }}</p>
            <div v-if="topContributors.length" class="space-y-3">
              <RouterLink
                v-for="c in topContributors"
                :key="c.username"
                :to="`/users/${c.username}`"
                class="flex items-center gap-3 p-2 rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
              >
                <UserAvatar :src="c.avatarUrl" :name="c.displayName" class="w-9 h-9 text-sm" />
                <div class="flex-1 min-w-0">
                  <div class="text-sm font-medium text-[var(--color-text)] truncate">{{ c.displayName }}</div>
                  <div class="text-xs text-[var(--color-text-soft)]">@{{ c.username }} · {{ t('contributions.eventsCount', { count: c.total }) }}</div>
                </div>
              </RouterLink>
            </div>
            <p v-else class="text-sm text-[var(--color-text-soft)]">{{ t('home.sections.topContributors.empty') }}</p>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>
