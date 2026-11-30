<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Trophy, Loader2 } from '@lucide/vue'
import { fetchLeaderboard, type LeaderboardEntry } from '@/api/users'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useSeo } from '@/composables/useSeo'

const { t } = useI18n()
const items = ref<LeaderboardEntry[]>([])
const loading = ref(true)
const error = ref('')
const period = ref<'all' | '30d'>('all')
const pointsEnabled = ref(false)

useSeo(() => ({ title: t('contributions.title'), description: t('contributions.subtitle'), path: '/contributors' }))

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchLeaderboard({ period: period.value, limit: 30 })
    items.value = result.items
    pointsEnabled.value = result.pointsEnabled
  } catch {
    error.value = t('common.error')
  } finally {
    loading.value = false
  }
}

function setPeriod(next: 'all' | '30d') {
  period.value = next
  load()
}

onMounted(load)
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="mb-6">
        <h1 class="text-3xl font-bold tracking-tight text-[var(--color-text)] inline-flex items-center gap-2">
          <Trophy :size="24" class="text-[var(--color-primary-600)]" /> {{ t('contributions.title') }}
        </h1>
        <p class="mt-1.5 text-sm text-[var(--color-text-soft)]">{{ t('contributions.subtitle') }}</p>
        <p v-if="!pointsEnabled" class="mt-2 text-xs text-[var(--color-text-soft)]">{{ t('contributions.pointsDisabled') }}</p>
      </header>

      <div class="flex gap-1 mb-4">
        <button
          v-for="option in (['all', '30d'] as const)"
          :key="option"
          type="button"
          class="px-3 py-1.5 text-sm rounded-lg"
          :class="period === option ? 'bg-white border border-[var(--color-border-soft)] text-[var(--color-text)]' : 'text-[var(--color-text-soft)]'"
          @click="setPeriod(option)"
        >
          {{ t(`contributions.period.${option}`) }}
        </button>
      </div>

      <div class="bg-white border border-[var(--color-border-soft)] rounded-2xl overflow-hidden">
        <div v-if="loading" class="p-10 text-center text-sm text-[var(--color-text-soft)]">
          <Loader2 :size="18" class="animate-spin mx-auto mb-2" />{{ t('common.loading') }}
        </div>
        <p v-else-if="error" class="p-8 text-center text-sm text-red-600">{{ error }}</p>
        <p v-else-if="!items.length" class="p-10 text-center text-sm text-[var(--color-text-soft)]">{{ t('contributions.empty') }}</p>
        <ol v-else class="divide-y divide-[var(--color-border-soft)]">
          <li v-for="entry in items" :key="entry.user.id" class="flex items-center gap-4 px-5 py-3.5">
            <span class="w-7 text-center text-sm font-semibold" :class="entry.rank <= 3 ? 'text-[var(--color-primary-600)]' : 'text-[var(--color-text-soft)]'">
              {{ entry.rank }}
            </span>
            <UserAvatar
              :src="entry.user.avatarUrl"
              :name="entry.user.displayName"
              class="w-9 h-9 text-sm"
            />
            <div class="min-w-0 flex-1">
              <RouterLink :to="`/users/${entry.user.username}`" class="text-sm font-medium text-[var(--color-text)] hover:text-[var(--color-primary-600)]">
                {{ entry.user.displayName }}
              </RouterLink>
              <p class="text-xs text-[var(--color-text-soft)]">@{{ entry.user.username }} · {{ t(`contributions.levels.${entry.level}`) }}</p>
            </div>
            <div class="text-right">
              <p class="text-sm font-semibold text-[var(--color-text)]">{{ entry.total }}</p>
              <p class="text-[11px] text-[var(--color-text-soft)]">{{ t('contributions.eventsCount') }}</p>
            </div>
          </li>
        </ol>
      </div>
    </div>
  </div>
</template>
