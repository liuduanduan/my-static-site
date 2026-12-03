<script setup lang="ts">
/**
 * DiscoveryBadge — 问题列表卡片上的"外部来源"徽章
 * 仅当 problem.isImported === true 且 source 存在时渲染
 */
import { computed } from 'vue'

interface Props {
  problem: {
    isImported?: number
    sourceId?: string | null
    originalUrl?: string | null
    sourceScore?: number | null
    sourceScoreUpdatedAt?: string | null
    sourceLicense?: string | null
    sourceAttribution?: string | null
    sourcePostId?: string | null
  }
}

const props = defineProps<Props>()

const sourceLabel = computed(() => {
  // sourceId → 需要关联 discovery_sources，这里简化用 isImported 判断
  return props.problem.isImported ? '外部来源' : null
})

const scoreDisplay = computed(() => {
  const s = props.problem.sourceScore
  return s !== null && s !== undefined ? `${s}` : null
})

const scoreDate = computed(() => {
  const d = props.problem.sourceScoreUpdatedAt
  if (!d) return null
  try { return new Date(d).toLocaleDateString() } catch { return null }
})

defineExpose({})
</script>

<template>
  <span v-if="problem.isImported" class="inline-flex items-center gap-1.5 text-xs text-slate-500">
    <!-- 外部来源 icon（Lucide ExternalLink 简化版） -->
    <span class="inline-flex items-center justify-center w-4 h-4 rounded bg-slate-100 text-slate-400">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-3 h-3">
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
        <polyline points="15 3 21 3 21 9"/>
        <line x1="10" y1="14" x2="21" y2="3"/>
      </svg>
    </span>
    <span class="text-slate-400">{{ sourceLabel }}</span>
    <span v-if="scoreDisplay" class="text-slate-400">
      · 来源 {{ scoreDisplay }}
    </span>
    <span v-if="scoreDate" class="text-slate-300 text-[10px]">· {{ scoreDate }}</span>
  </span>
</template>
