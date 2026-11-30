<script setup lang="ts">
import { onMounted, onUnmounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'

const auth = useAuthStore()
const notifications = useNotificationsStore()
const router = useRouter()

auth.ensureLoaded()

function handleUnauthorized() {
  auth.clearUser()
  notifications.reset()
  const current = router.currentRoute.value
  if (current.meta.requiresAuth) {
    router.replace({ name: 'login', query: { redirect: current.fullPath } })
  }
}

let timer: ReturnType<typeof setInterval> | null = null

watch(
  () => auth.isAuthenticated,
  (authenticated) => {
    if (authenticated) {
      notifications.refreshCount()
    } else {
      notifications.reset()
    }
  },
  { immediate: true },
)

onMounted(() => {
  window.addEventListener('solve-one:unauthorized', handleUnauthorized)
  timer = setInterval(() => {
    if (auth.isAuthenticated) notifications.refreshCount()
  }, 60_000)
})

onUnmounted(() => {
  window.removeEventListener('solve-one:unauthorized', handleUnauthorized)
  if (timer) clearInterval(timer)
})
</script>

<template>
  <DefaultLayout>
    <RouterView />
  </DefaultLayout>
</template>
