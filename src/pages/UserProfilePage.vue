<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  MapPin, Calendar, Award, FileText, Lightbulb, BadgeCheck, Pencil, Loader2,
} from '@lucide/vue'
import StatusBadge from '@/components/problems/StatusBadge.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { fetchUserProfile, type PublicProfile } from '@/api/users'
import { useAuthStore } from '@/stores/auth'
import { useSeo } from '@/composables/useSeo'
import { formatDate } from '@/utils/date'
import { ApiError } from '@/api/client'

const { t, locale } = useI18n()
const route = useRoute()
const auth = useAuthStore()

const profile = ref<PublicProfile | null>(null)
const loading = ref(true)
const error = ref('')
const username = computed(() => String(route.params.username ?? ''))

const isSelf = computed(() => auth.user?.username === profile.value?.username)

const maxTrend = computed(() => Math.max(1, ...(profile.value?.trend.map((item) => item.count) ?? [0])))

useSeo(() => ({
  title: profile.value ? `${profile.value.displayName} (@${profile.value.username})` : t('profile.loadingProfile'),
  description: profile.value?.bio ?? t('app.description'),
  path: `/users/${username.value}`,
  noindex: Boolean(profile.value && profile.value.status === 'suspended'),
}))

async function load() {
  loading.value = true
  error.value = ''
  try {
    profile.value = (await fetchUserProfile(username.value)).profile
  } catch (caught) {
    error.value = caught instanceof ApiError && caught.status === 404
      ? t('profile.notFound')
      : t('common.error')
  } finally {
    loading.value = false
  }
}

function levelKey(level: string | null | undefined) {
  return level ? `contributions.levels.${level}` : ''
}

watch(username, load, { immediate: true })
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div v-if="loading" class="space-y-4" aria-busy="true">
        <div class="h-40 bg-white border border-[var(--color-border-soft)] rounded-2xl animate-pulse"></div>
        <div class="h-56 bg-white border border-[var(--color-border-soft)] rounded-2xl animate-pulse"></div>
      </div>

      <div v-else-if="error" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-10 text-center">
        <p class="font-medium text-[var(--color-text)]">{{ error }}</p>
        <RouterLink to="/contributors" class="inline-block mt-4 text-sm text-[var(--color-primary-600)] hover:underline">
          {{ t('contributions.title') }}
        </RouterLink>
      </div>

      <template v-else-if="profile">
        <header class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 sm:p-8">
          <div class="flex flex-col sm:flex-row sm:items-start gap-5">
            <UserAvatar
              :src="profile.avatarUrl"
              :name="profile.displayName"
              rounded="rounded-2xl"
              class="w-20 h-20 text-2xl flex-shrink-0"
            />
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h1 class="text-2xl font-bold tracking-tight text-[var(--color-text)]">{{ profile.displayName }}</h1>
                <span class="px-2 py-0.5 text-[11px] font-medium rounded-full bg-[var(--color-bg-soft)] text-[var(--color-text-soft)]">
                  {{ t(`profile.role.${profile.role}`) }}
                </span>
                <span v-if="profile.status === 'suspended'" class="px-2 py-0.5 text-[11px] font-medium rounded-full bg-red-50 text-red-600">
                  {{ t('profile.status.suspended') }}
                </span>
              </div>
              <p class="mt-0.5 text-sm text-[var(--color-text-soft)]">@{{ profile.username }}</p>
              <p v-if="profile.bio" class="mt-3 text-sm text-[var(--color-text)] whitespace-pre-line">{{ profile.bio }}</p>
              <div class="mt-3 flex flex-wrap items-center gap-4 text-xs text-[var(--color-text-soft)]">
                <span class="inline-flex items-center gap-1"><MapPin :size="13" />{{ profile.location || t('profile.noLocation') }}</span>
                <span class="inline-flex items-center gap-1"><Calendar :size="13" />{{ formatDate(profile.createdAt, locale) }}</span>
                <span v-if="profile.reputation !== null" class="inline-flex items-center gap-1"><Award :size="13" />{{ profile.reputation }} {{ t('profile.reputation') }}</span>
              </div>
            </div>
            <RouterLink
              v-if="isSelf"
              to="/settings"
              class="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-sm font-medium text-[var(--color-text)] border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
            >
              <Pencil :size="14" /> {{ t('profile.editProfile') }}
            </RouterLink>
          </div>

          <dl v-if="profile.stats" class="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="rounded-xl bg-[var(--color-bg-soft)] p-3">
              <dt class="text-xs text-[var(--color-text-soft)]">{{ t('profile.problems') }}</dt>
              <dd class="text-xl font-semibold text-[var(--color-text)]">{{ profile.stats.problems }}</dd>
            </div>
            <div class="rounded-xl bg-[var(--color-bg-soft)] p-3">
              <dt class="text-xs text-[var(--color-text-soft)]">{{ t('profile.solutions') }}</dt>
              <dd class="text-xl font-semibold text-[var(--color-text)]">{{ profile.stats.solutions }}</dd>
            </div>
            <div class="rounded-xl bg-[var(--color-bg-soft)] p-3">
              <dt class="text-xs text-[var(--color-text-soft)]">{{ t('profile.verifiedSolutions') }}</dt>
              <dd class="text-xl font-semibold text-[var(--color-text)]">{{ profile.stats.verified }}</dd>
            </div>
            <div class="rounded-xl bg-[var(--color-bg-soft)] p-3">
              <dt class="text-xs text-[var(--color-text-soft)]">{{ t('profile.verifications') }}</dt>
              <dd class="text-xl font-semibold text-[var(--color-text)]">{{ profile.stats.verificationsSubmitted }}</dd>
            </div>
          </dl>
        </header>

        <div class="grid lg:grid-cols-3 gap-6 mt-6">
          <section class="lg:col-span-1 bg-white border border-[var(--color-border-soft)] rounded-2xl p-6">
            <h2 class="text-sm font-semibold text-[var(--color-text)] mb-3">{{ t('profile.contributions') }}</h2>
            <p v-if="!profile.contributions" class="text-sm text-[var(--color-text-soft)]">{{ t('profile.privateSection') }}</p>
            <template v-else>
              <p class="text-2xl font-bold text-[var(--color-text)]">{{ profile.contributions.total }}</p>
              <p class="text-xs text-[var(--color-text-soft)] mt-0.5">{{ t(levelKey(profile.level) || 'contributions.levels.newcomer') }}</p>
              <div class="mt-4 flex items-end gap-1 h-16" :aria-label="t('profile.contributionTrend')">
                <div
                  v-for="point in profile.trend"
                  :key="point.date"
                  class="flex-1 bg-[var(--color-primary-100)] rounded-sm"
                  :style="{ height: `${Math.max(4, (point.count / maxTrend) * 100)}%` }"
                  :title="`${point.date}: ${point.count}`"
                ></div>
              </div>
              <div v-if="profile.badges.length" class="mt-4 flex flex-wrap gap-1.5">
                <span
                  v-for="badge in profile.badges"
                  :key="badge"
                  class="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded-full bg-[var(--color-primary-50)] text-[var(--color-primary-700)]"
                >
                  <BadgeCheck :size="11" />{{ t(`contributions.badges.${badge}`) }}
                </span>
              </div>
            </template>
          </section>

          <section class="lg:col-span-2 bg-white border border-[var(--color-border-soft)] rounded-2xl p-6">
            <h2 class="text-sm font-semibold text-[var(--color-text)] mb-3 inline-flex items-center gap-1.5">
              <FileText :size="15" /> {{ t('profile.problems') }}
            </h2>
            <p v-if="!profile.problems.length" class="text-sm text-[var(--color-text-soft)]">{{ t('profile.noProblems') }}</p>
            <ul v-else class="divide-y divide-[var(--color-border-soft)]">
              <li v-for="problem in profile.problems" :key="problem.id" class="py-2.5 flex items-center gap-3">
                <RouterLink :to="`/problems/${problem.id}`" class="text-sm text-[var(--color-text)] hover:text-[var(--color-primary-600)] line-clamp-1 flex-1">
                  {{ problem.title }}
                </RouterLink>
                <StatusBadge :status="problem.status" />
              </li>
            </ul>
          </section>

          <section class="lg:col-span-3 bg-white border border-[var(--color-border-soft)] rounded-2xl p-6">
            <h2 class="text-sm font-semibold text-[var(--color-text)] mb-3 inline-flex items-center gap-1.5">
              <Lightbulb :size="15" /> {{ t('profile.solutions') }}
            </h2>
            <p v-if="!profile.solutions.length" class="text-sm text-[var(--color-text-soft)]">{{ t('profile.noSolutions') }}</p>
            <ul v-else class="grid sm:grid-cols-2 gap-3">
              <li v-for="solution in profile.solutions" :key="solution.id" class="rounded-xl border border-[var(--color-border-soft)] p-4">
                <RouterLink :to="`/solutions/${solution.id}`" class="text-sm font-medium text-[var(--color-text)] hover:text-[var(--color-primary-600)]">
                  {{ solution.title || t('solutions.untitled') }}
                </RouterLink>
                <p class="text-xs text-[var(--color-text-soft)] mt-1 line-clamp-2">{{ solution.body }}</p>
                <div class="mt-2 flex items-center gap-2 text-[11px] text-[var(--color-text-soft)]">
                  <span class="px-2 py-0.5 rounded-full bg-[var(--color-bg-soft)]">{{ t(`solution.status.${solution.status}`) }}</span>
                  <RouterLink :to="`/problems/${solution.problemId}`" class="hover:underline line-clamp-1">
                    {{ solution.problemTitle }}
                  </RouterLink>
                </div>
              </li>
            </ul>
          </section>
        </div>

        <p v-if="profile.contributions === null" class="mt-4 text-sm text-[var(--color-text-soft)] inline-flex items-center gap-1.5">
          <Loader2 :size="13" /> {{ t('profile.contributionsPrivate') }}
        </p>
      </template>
    </div>
  </div>
</template>
