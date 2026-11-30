<script setup lang="ts">
import { ref } from 'vue'
import { Search, Plus, Menu, X, LogOut, Bell, Settings, ShieldCheck } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import LanguageSwitcher from '@/components/common/LanguageSwitcher.vue'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { useAuthStore } from '@/stores/auth'
import { useNotificationsStore } from '@/stores/notifications'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()
const notifications = useNotificationsStore()
const mobileOpen = ref(false)
const searchQuery = ref('')

function handleSearch() {
  const query = searchQuery.value.trim()
  if (!query) return
  router.push({ name: 'problems', query: { q: query } })
  mobileOpen.value = false
}

async function handleSignOut() {
  await auth.signOut()
  notifications.reset()
  mobileOpen.value = false
  router.push({ name: 'home' })
}
</script>

<template>
  <header class="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-[var(--color-border-soft)]">
    <nav class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center gap-4">
      <!-- Logo -->
      <RouterLink to="/" class="flex items-center gap-2.5 flex-shrink-0">
        <div class="w-7 h-7 bg-[var(--color-primary-600)] rounded-md flex items-center justify-center text-white font-bold text-sm">
          S
        </div>
        <span class="font-semibold text-[var(--color-text)] tracking-tight hidden sm:inline">
          {{ t('app.name') }}
        </span>
      </RouterLink>

      <!-- Desktop nav links -->
      <div class="hidden md:flex items-center gap-1 ml-2">
        <RouterLink
          to="/"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('nav.home') }}
        </RouterLink>
        <RouterLink
          to="/discover"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('nav.discover') }}
        </RouterLink>
        <RouterLink
          to="/problems"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('nav.problems') }}
        </RouterLink>
        <RouterLink
          to="/contributors"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('nav.contributors') }}
        </RouterLink>
        <RouterLink
          v-if="auth.isAuthenticated"
          to="/my/problems"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('nav.myProblems') }}
        </RouterLink>
      </div>

      <!-- Search (center, grows) -->
      <form @submit.prevent="handleSearch" class="flex-1 max-w-xl hidden sm:block">
        <div class="relative">
          <Search
            :size="16"
            class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-soft)]"
          />
          <input
            v-model="searchQuery"
            type="text"
            :placeholder="t('actions.searchPlaceholder')"
            class="w-full pl-9 pr-3 py-1.5 text-sm bg-[var(--color-bg-soft)] border border-transparent rounded-md focus:bg-white focus:border-[var(--color-primary-600)] focus:outline-none transition-all"
          />
        </div>
      </form>

      <!-- Right actions -->
      <div class="flex items-center gap-2 ml-auto">
        <LanguageSwitcher />

        <RouterLink
          to="/ask"
          class="hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--color-primary-600)] text-white text-sm font-medium rounded-md hover:bg-[var(--color-primary-700)] transition-colors"
        >
          <Plus :size="16" />
          <span>{{ t('actions.askQuestion') }}</span>
        </RouterLink>

        <template v-if="auth.isAuthenticated">
          <RouterLink
            to="/notifications"
            class="relative hidden sm:inline-flex p-1.5 text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)]"
            :aria-label="t('nav.notifications')"
          >
            <Bell :size="17" />
            <span
              v-if="notifications.unread > 0"
              class="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] leading-4 text-center"
            >
              {{ notifications.unread > 99 ? '99+' : notifications.unread }}
            </span>
          </RouterLink>
          <RouterLink
            :to="`/users/${auth.user?.username}`"
            class="hidden sm:flex items-center gap-1.5 px-2 py-1.5 text-sm text-[var(--color-text)] hover:bg-[var(--color-bg-soft)] rounded-md transition-colors"
          >
            <UserAvatar
              :src="auth.user?.avatarUrl"
              :name="auth.user?.displayName ?? ''"
              class="w-6 h-6 text-xs"
            />
            <span class="max-w-[8rem] truncate">{{ auth.user?.displayName }}</span>
          </RouterLink>
          <RouterLink
            v-if="auth.user?.role === 'admin' || auth.user?.role === 'moderator'"
            to="/admin"
            class="hidden sm:inline-flex p-1.5 text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)]"
            :aria-label="t('nav.admin')"
          >
            <ShieldCheck :size="17" />
          </RouterLink>
          <RouterLink
            to="/settings"
            class="hidden sm:inline-flex p-1.5 text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)]"
            :aria-label="t('nav.settings')"
          >
            <Settings :size="17" />
          </RouterLink>
          <button
            type="button"
            class="hidden sm:inline-flex p-1.5 text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)]"
            :aria-label="t('nav.signOut')"
            @click="handleSignOut"
          >
            <LogOut :size="16" />
          </button>
        </template>
        <RouterLink
          v-else
          to="/login"
          class="hidden sm:block px-3 py-1.5 text-sm text-[var(--color-text)] hover:bg-[var(--color-bg-soft)] rounded-md transition-colors"
        >
          {{ t('nav.signIn') }}
        </RouterLink>

        <!-- Mobile menu button -->
        <button
          type="button"
          @click="mobileOpen = !mobileOpen"
          class="md:hidden p-1.5 rounded-md hover:bg-[var(--color-bg-soft)]"
          :aria-label="mobileOpen ? 'Close' : 'Menu'"
        >
          <X v-if="mobileOpen" :size="20" />
          <Menu v-else :size="20" />
        </button>
      </div>
    </nav>

    <!-- Mobile menu -->
    <Transition
      enter-active-class="transition-all duration-200"
      enter-from-class="max-h-0 opacity-0"
      enter-to-class="max-h-screen opacity-100"
      leave-active-class="transition-all duration-200"
      leave-from-class="max-h-screen opacity-100"
      leave-to-class="max-h-0 opacity-0"
    >
      <div v-if="mobileOpen" class="md:hidden border-t border-[var(--color-border-soft)] bg-white overflow-hidden">
        <div class="px-4 py-3 space-y-1">
          <RouterLink to="/" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('nav.home') }}
          </RouterLink>
          <RouterLink to="/discover" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('nav.discover') }}
          </RouterLink>
          <RouterLink to="/problems" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('nav.problems') }}
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/my/problems"
            class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]"
          >
            {{ t('nav.myProblems') }}
          </RouterLink>
          <RouterLink to="/contributors" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('nav.contributors') }}
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/notifications"
            class="flex items-center justify-between px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]"
          >
            <span>{{ t('nav.notifications') }}</span>
            <span v-if="notifications.unread > 0" class="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] leading-[18px] text-center">
              {{ notifications.unread > 99 ? '99+' : notifications.unread }}
            </span>
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/bookmarks"
            class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]"
          >
            {{ t('nav.bookmarks') }}
          </RouterLink>
          <RouterLink
            v-if="auth.isAuthenticated"
            to="/settings"
            class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]"
          >
            {{ t('nav.settings') }}
          </RouterLink>
          <RouterLink
            v-if="auth.user?.role === 'admin' || auth.user?.role === 'moderator'"
            to="/admin"
            class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]"
          >
            {{ t('nav.admin') }}
          </RouterLink>
          <RouterLink
            v-if="!auth.isAuthenticated"
            to="/login"
            class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]"
          >
            {{ t('nav.signIn') }}
          </RouterLink>
          <button
            v-else
            type="button"
            class="w-full text-left px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]"
            @click="handleSignOut"
          >
            {{ t('nav.signOut') }}
          </button>
          <RouterLink
            to="/ask"
            class="flex items-center justify-center gap-2 mt-2 px-3 py-2 bg-[var(--color-primary-600)] text-white text-sm font-medium rounded-md"
          >
            <Plus :size="16" />
            {{ t('actions.askQuestion') }}
          </RouterLink>
        </div>
      </div>
    </Transition>
  </header>
</template>
