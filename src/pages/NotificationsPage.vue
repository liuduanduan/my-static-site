<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Bell, CheckCheck } from '@lucide/vue'
import { useNotificationsStore } from '@/stores/notifications'
import { useSeo } from '@/composables/useSeo'
import { formatDate } from '@/utils/date'
import type { AppNotification } from '@/api/community'

const { t, locale } = useI18n()
const router = useRouter()
const store = useNotificationsStore()

useSeo(() => ({ title: t('notifications.title'), noindex: true }))

const pages = computed(() => Array.from({ length: store.totalPages }, (_, index) => index + 1))

function typeLabel(type: string) {
  return t(`notifications.types.${type.replaceAll('.', '_')}`)
}

function linkFor(item: AppNotification): string | null {
  const data = item.data as { problemId?: string; solutionId?: string }
  if (item.targetType === 'problem' && item.targetId) return `/problems/${item.targetId}`
  if (item.targetType === 'solution' && item.targetId) return `/solutions/${item.targetId}`
  if (item.targetType === 'comment') {
    if (data.solutionId) return `/solutions/${data.solutionId}`
    if (data.problemId) return `/problems/${data.problemId}`
  }
  return null
}

async function open(item: AppNotification) {
  if (item.unread) {
    try {
      await store.markRead(item.id)
    } catch {
      // 标记失败不阻断跳转
    }
  }
  const link = linkFor(item)
  if (link) router.push(link)
}

async function markAll() {
  try {
    await store.markAllRead()
  } catch {
    // 忽略瞬时错误，页面刷新后可重试
  }
}

function changeFilter(unreadOnly: boolean) {
  store.load({ page: 1, unreadOnly })
}

onMounted(() => store.load({ page: 1 }))
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <h1 class="text-3xl font-bold tracking-tight text-[var(--color-text)]">{{ t('notifications.title') }}</h1>
          <p class="mt-1.5 text-sm text-[var(--color-text-soft)]">{{ t('notifications.subtitle') }}</p>
        </div>
        <button
          type="button"
          :disabled="!store.hasUnread"
          class="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-[var(--color-text)] border border-[var(--color-border)] rounded-lg hover:bg-white disabled:opacity-50"
          @click="markAll"
        >
          <CheckCheck :size="14" /> {{ t('notifications.markAll') }}
        </button>
      </header>

      <div class="flex gap-1 mb-4">
        <button
          type="button"
          class="px-3 py-1.5 text-sm rounded-lg"
          :class="!store.unreadOnly ? 'bg-white border border-[var(--color-border-soft)] text-[var(--color-text)]' : 'text-[var(--color-text-soft)]'"
          @click="changeFilter(false)"
        >
          {{ t('notifications.all') }}
        </button>
        <button
          type="button"
          class="px-3 py-1.5 text-sm rounded-lg"
          :class="store.unreadOnly ? 'bg-white border border-[var(--color-border-soft)] text-[var(--color-text)]' : 'text-[var(--color-text-soft)]'"
          @click="changeFilter(true)"
        >
          {{ t('notifications.unreadOnly') }} ({{ store.unread }})
        </button>
      </div>

      <div class="bg-white border border-[var(--color-border-soft)] rounded-2xl overflow-hidden">
        <div v-if="store.loading" class="p-10 text-center text-sm text-[var(--color-text-soft)]" aria-busy="true">{{ t('common.loading') }}</div>
        <div v-else-if="!store.items.length" class="p-10 text-center">
          <Bell :size="26" class="mx-auto text-[var(--color-text-soft)] mb-2" />
          <p class="text-sm text-[var(--color-text-soft)]">{{ t('notifications.empty') }}</p>
        </div>
        <ul v-else class="divide-y divide-[var(--color-border-soft)]">
          <li v-for="item in store.items" :key="item.id">
            <button
              type="button"
              class="w-full text-left px-5 py-4 hover:bg-[var(--color-bg-soft)] transition-colors flex gap-3"
              @click="open(item)"
            >
              <span class="mt-1.5 w-2 h-2 rounded-full flex-shrink-0" :class="item.unread ? 'bg-[var(--color-primary-600)]' : 'bg-transparent'"></span>
              <span class="min-w-0 flex-1">
                <span class="flex flex-wrap items-center gap-2">
                  <span class="text-sm font-medium text-[var(--color-text)]">{{ typeLabel(item.type) }}</span>
                  <span v-if="item.actor" class="text-xs text-[var(--color-text-soft)]">@{{ item.actor.username }}</span>
                </span>
                <span class="block mt-0.5 text-xs text-[var(--color-text-soft)]">{{ formatDate(item.createdAt, locale) }}</span>
              </span>
            </button>
          </li>
        </ul>
      </div>

      <div v-if="store.totalPages > 1" class="flex items-center justify-center gap-2 mt-5">
        <button
          v-for="page in pages"
          :key="page"
          type="button"
          class="w-8 h-8 text-sm rounded-md"
          :class="page === store.page ? 'bg-[var(--color-primary-600)] text-white' : 'bg-white border border-[var(--color-border-soft)] text-[var(--color-text-soft)]'"
          @click="store.load({ page, unreadOnly: store.unreadOnly })"
        >
          {{ page }}
        </button>
      </div>
    </div>
  </div>
</template>
