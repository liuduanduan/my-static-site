import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import {
  fetchNotifications, fetchUnreadCount, markAllNotificationsRead,
  markNotificationRead, type AppNotification,
} from '@/api/community'
import { ApiError } from '@/api/client'
import { useAuthStore } from './auth'

export const useNotificationsStore = defineStore('notifications', () => {
  const items = ref<AppNotification[]>([])
  const unread = ref(0)
  const loading = ref(false)
  const loaded = ref(false)
  const page = ref(1)
  const totalPages = ref(0)
  const unreadOnly = ref(false)

  const hasUnread = computed(() => unread.value > 0)

  async function refreshCount() {
    const auth = useAuthStore()
    if (!auth.isAuthenticated) {
      unread.value = 0
      return
    }
    try {
      unread.value = (await fetchUnreadCount()).unread
    } catch (error) {
      if (!(error instanceof ApiError)) return
    }
  }

  async function load(options: { page?: number; unreadOnly?: boolean } = {}) {
    const auth = useAuthStore()
    if (!auth.isAuthenticated) return
    loading.value = true
    unreadOnly.value = options.unreadOnly ?? unreadOnly.value
    page.value = options.page ?? page.value
    try {
      const result = await fetchNotifications({
        page: page.value,
        limit: 20,
        unread: unreadOnly.value,
      })
      items.value = result.items
      totalPages.value = result.pagination.totalPages
      loaded.value = true
    } finally {
      loading.value = false
    }
    await refreshCount()
  }

  async function markRead(id: string) {
    const item = items.value.find((entry) => entry.id === id)
    if (!item || !item.unread) return
    await markNotificationRead(id)
    item.unread = false
    item.readAt = new Date().toISOString()
    unread.value = Math.max(0, unread.value - 1)
  }

  async function markAllRead() {
    if (!items.value.some((item) => item.unread)) return
    await markAllNotificationsRead()
    for (const item of items.value) {
      item.unread = false
      if (!item.readAt) item.readAt = new Date().toISOString()
    }
    unread.value = 0
  }

  function reset() {
    items.value = []
    unread.value = 0
    loaded.value = false
    page.value = 1
    totalPages.value = 0
  }

  return {
    items, unread, loading, loaded, page, totalPages, unreadOnly,
    hasUnread, refreshCount, load, markRead, markAllRead, reset,
  }
})
