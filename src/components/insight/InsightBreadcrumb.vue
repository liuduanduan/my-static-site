<script setup lang="ts">
import { RouterLink } from 'vue-router'

interface Crumb {
  name: string
  url?: string
}

defineProps<{ items: Crumb[] }>()
</script>

<template>
  <nav aria-label="Breadcrumb" class="text-sm text-slate-500">
    <ol class="flex flex-wrap items-center gap-x-2 gap-y-1">
      <li v-for="(item, i) in items" :key="i" class="flex items-center gap-2">
        <RouterLink
          v-if="item.url && i < items.length - 1"
          :to="item.url"
          class="hover:text-blue-600 transition-colors"
        >
          {{ item.name }}
        </RouterLink>
        <span v-else class="text-slate-800 font-medium">{{ item.name }}</span>
        <span v-if="i < items.length - 1" class="text-slate-300">/</span>
      </li>
    </ol>
  </nav>
</template>
