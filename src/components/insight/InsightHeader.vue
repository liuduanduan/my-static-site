<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Search, Menu, X } from '@lucide/vue'
import { useLocaleStore } from '@/stores/locale'

const router = useRouter()
const localeStore = useLocaleStore()

const mobileOpen = ref(false)
const searchQuery = ref('')

const navItems = [
  { label: 'News', href: '/insight/categories/news/zh-CN' },
  { label: 'Models', href: '/insight/categories/model-dynamics/zh-CN' },
  { label: 'Industry', href: '/insight/categories/industry/zh-CN' },
  { label: 'Deep Dive', href: '/insight/categories/deep-dive/zh-CN' },
  { label: 'Topics', href: '/insight/topics' },
]

function goSearch() {
  const q = searchQuery.value.trim()
  if (!q) return
  router.push({ name: 'insight-search', query: { q } })
  mobileOpen.value = false
}

function toggleLang() {
  localeStore.setLocale(localeStore.currentLocale === 'zh-CN' ? 'en' : 'zh-CN')
}

const currentLangLabel = computed(() =>
  localeStore.currentLocale === 'zh-CN' ? '中文' : 'EN',
)
</script>

<template>
  <header class="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-gray-200">
    <nav class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center gap-4">
      <!-- Logo -->
      <RouterLink to="/insight" class="flex items-center gap-2 flex-shrink-0">
        <div class="w-8 h-8 bg-slate-900 rounded-md flex items-center justify-center text-white font-bold text-xs tracking-tighter">
          AI
        </div>
        <span class="font-bold text-slate-900 tracking-tight text-lg hidden sm:inline">
          INSIGHT
        </span>
      </RouterLink>

      <!-- Nav links -->
      <div class="hidden lg:flex items-center gap-1 ml-4">
        <RouterLink
          v-for="item in navItems"
          :key="item.href"
          :to="item.href"
          class="px-3 py-1.5 text-sm text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100 transition-colors"
        >
          {{ item.label }}
        </RouterLink>
      </div>

      <!-- Right: lang + search -->
      <div class="flex items-center gap-2 ml-auto">
        <button
          type="button"
          class="text-sm font-medium text-slate-700 hover:text-slate-900 px-2 py-1 rounded hover:bg-slate-100 transition"
          @click="toggleLang"
          aria-label="Toggle language"
        >
          {{ currentLangLabel }}
        </button>

        <form @submit.prevent="goSearch" class="hidden sm:block">
          <div class="relative">
            <Search :size="16" class="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              v-model="searchQuery"
              type="text"
              placeholder="Search AI Insight…"
              class="w-52 pl-8 pr-3 py-1.5 text-sm bg-slate-100 border border-transparent rounded focus:bg-white focus:border-slate-300 focus:outline-none transition-all"
            />
          </div>
        </form>

        <button
          type="button"
          class="lg:hidden p-1.5 rounded-md hover:bg-slate-100"
          @click="mobileOpen = !mobileOpen"
          :aria-label="mobileOpen ? 'Close menu' : 'Open menu'"
        >
          <X v-if="mobileOpen" :size="20" class="text-slate-700" />
          <Menu v-else :size="20" class="text-slate-700" />
        </button>
      </div>
    </nav>

    <!-- Mobile -->
    <div
      v-if="mobileOpen"
      class="lg:hidden border-t border-gray-200 bg-white overflow-hidden"
    >
      <div class="px-4 py-3 space-y-1">
        <RouterLink
          v-for="item in navItems"
          :key="item.href"
          :to="item.href"
          class="block px-3 py-2 text-sm rounded hover:bg-slate-100"
          @click="mobileOpen = false"
        >
          {{ item.label }}
        </RouterLink>
        <form @submit.prevent="goSearch" class="pt-2">
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Search…"
            class="w-full px-3 py-2 text-sm bg-slate-100 rounded focus:outline-none"
          />
        </form>
      </div>
    </div>
  </header>
</template>
