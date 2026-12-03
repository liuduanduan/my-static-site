<script setup lang="ts">
import type { InsightAuthor } from '@/api/insight'
import { computed } from 'vue'
import { useLocaleStore } from '@/stores/locale'

const props = defineProps<{ author: InsightAuthor; compact?: boolean }>()
const localeStore = useLocaleStore()

const displayName = computed(() =>
  localeStore.currentLocale === 'en'
    ? (props.author.displayNameEn || props.author.displayNameZh)
    : (props.author.displayNameZh || props.author.displayNameEn),
)
const bio = computed(() =>
  localeStore.currentLocale === 'en'
    ? (props.author.bioEn || props.author.bioZh || '')
    : (props.author.bioZh || props.author.bioEn || ''),
)
</script>

<template>
  <RouterLink
    v-if="!compact"
    :to="`/insight/authors/${author.slug}`"
    class="flex items-start gap-3 p-4 rounded-lg border border-gray-200 hover:border-blue-300 hover:bg-blue-50/30 transition-colors"
  >
    <div class="w-12 h-12 rounded-full bg-slate-200 overflow-hidden flex-shrink-0 flex items-center justify-center text-slate-500 font-semibold">
      <img
        v-if="author.avatarUrl"
        :src="author.avatarUrl"
        :alt="displayName"
        loading="lazy"
        class="w-full h-full object-cover"
      />
      <span v-else class="text-lg">{{ displayName.charAt(0).toUpperCase() }}</span>
    </div>
    <div class="flex-1 min-w-0">
      <div class="font-semibold text-slate-900 text-sm">{{ displayName }}</div>
      <div class="text-xs text-slate-500">{{ author.role }}</div>
      <p v-if="bio" class="text-xs text-slate-600 mt-1 line-clamp-2">{{ bio }}</p>
    </div>
  </RouterLink>

  <RouterLink
    v-else
    :to="`/insight/authors/${author.slug}`"
    class="flex items-center gap-2 hover:text-blue-600 transition-colors"
  >
    <div class="w-8 h-8 rounded-full bg-slate-200 overflow-hidden flex-shrink-0 flex items-center justify-center text-slate-500 font-semibold text-xs">
      <img
        v-if="author.avatarUrl"
        :src="author.avatarUrl"
        :alt="displayName"
        loading="lazy"
        class="w-full h-full object-cover"
      />
      <span v-else>{{ displayName.charAt(0).toUpperCase() }}</span>
    </div>
    <span class="text-sm text-slate-700">{{ displayName }}</span>
  </RouterLink>
</template>
