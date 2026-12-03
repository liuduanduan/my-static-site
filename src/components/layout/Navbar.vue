<script setup lang="ts">
import { ref } from 'vue'
import { Search, Menu, X, LogOut, Bell, ShieldCheck } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import LanguageSwitcher from '@/components/common/LanguageSwitcher.vue'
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
  router.push({ name: 'insight-search', query: { q: query } })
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
      <!-- Logo → 根路径就是 AI INSIGHT 首页 -->
      <RouterLink to="/" class="flex items-center gap-2.5 flex-shrink-0">
        <div class="w-7 h-7 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-md flex items-center justify-center text-white font-bold text-xs tracking-tighter">
          AI
        </div>
        <span class="font-bold text-[var(--color-text)] tracking-tight hidden sm:inline">
          AI INSIGHT
        </span>
      </RouterLink>

      <!-- Desktop nav links（AI INSIGHT 栏目） -->
      <div class="hidden md:flex items-center gap-1 ml-2">
        <RouterLink
          to="/"
          class="px-3 py-1.5 text-sm font-medium text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('insight.nav.home') }}
        </RouterLink>
        <RouterLink
          to="/insight/categories/ai-news/zh-CN"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('insight.nav.news') }}
        </RouterLink>
        <RouterLink
          to="/insight/categories/models/zh-CN"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('insight.nav.models') }}
        </RouterLink>
        <RouterLink
          to="/insight/categories/industry/zh-CN"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('insight.nav.industry') }}
        </RouterLink>
        <RouterLink
          to="/insight/categories/deep-dive/zh-CN"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('insight.nav.deepDive') }}
        </RouterLink>
        <RouterLink
          to="/insight/topics"
          class="px-3 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)] transition-colors"
        >
          {{ t('insight.nav.topics') }}
        </RouterLink>
      </div>

      <!-- Search（center） -->
      <form @submit.prevent="handleSearch" class="flex-1 max-w-xl hidden sm:block">
        <div class="relative">
          <Search
            :size="16"
            class="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-soft)]"
          />
          <input
            v-model="searchQuery"
            type="search"
            :placeholder="t('insight.nav.searchPlaceholder')"
            class="w-full pl-9 pr-3 py-1.5 text-sm bg-[var(--color-bg-soft)] border border-transparent rounded-md focus:bg-white focus:border-[var(--color-primary-600)] focus:outline-none transition-all"
          />
        </div>
      </form>

      <!-- Right actions -->
      <div class="flex items-center gap-2 ml-auto">
        <LanguageSwitcher />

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
            v-if="auth.user?.role === 'admin' || auth.user?.role === 'moderator'"
            to="/admin/insight"
            class="hidden sm:inline-flex p-1.5 text-[var(--color-text-soft)] hover:text-[var(--color-text)] rounded-md hover:bg-[var(--color-bg-soft)]"
            :aria-label="t('nav.admin')"
          >
            <ShieldCheck :size="17" />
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

    <!-- Mobile menu（AI INSIGHT 专用） -->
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
          <RouterLink to="/" class="block px-3 py-2 text-sm font-medium rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('insight.nav.home') }}
          </RouterLink>
          <RouterLink to="/insight/categories/ai-news/zh-CN" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('insight.nav.news') }}
          </RouterLink>
          <RouterLink to="/insight/categories/models/zh-CN" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('insight.nav.models') }}
          </RouterLink>
          <RouterLink to="/insight/categories/industry/zh-CN" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('insight.nav.industry') }}
          </RouterLink>
          <RouterLink to="/insight/categories/deep-dive/zh-CN" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('insight.nav.deepDive') }}
          </RouterLink>
          <RouterLink to="/insight/topics" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('insight.nav.topics') }}
          </RouterLink>
          <RouterLink to="/insight/about" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('insight.nav.about') }}
          </RouterLink>
          <RouterLink to="/insight/search" class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]">
            {{ t('insight.nav.search') }}
          </RouterLink>

          <div class="border-t border-gray-100 my-2"></div>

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
            v-if="auth.user?.role === 'admin' || auth.user?.role === 'moderator'"
            to="/admin/insight"
            class="block px-3 py-2 text-sm rounded-md hover:bg-[var(--color-bg-soft)]"
          >
            {{ t('insight.nav.admin') }}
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
        </div>
      </div>
    </Transition>
  </header>
</template>
