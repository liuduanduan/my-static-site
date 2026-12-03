<script setup lang="ts">
/**
 * DiscoveryBanner — 问题详情页顶部的"外部来源"横幅
 */
import { computed } from 'vue'

interface Props {
  sourceName?: string | null
  sourceUrl?: string | null
  sourceAuthor?: string | null
  sourceAuthorUrl?: string | null
  sourceLicense?: string | null
  sourceAttribution?: string | null
  originalCreatedAt?: string | null
  sourceScore?: number | null
  importMode?: string | null // link_only / full / translated
}

const props = defineProps<Props>()

const isLinkOnly = computed(() => props.importMode === 'link_only')

const formattedDate = computed(() => {
  if (!props.originalCreatedAt) return null
  try { return new Date(props.originalCreatedAt).toLocaleDateString() } catch { return null }
})
</script>

<template>
  <div
    class="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm"
    role="note"
    aria-label="外部来源信息"
  >
    <div class="flex flex-wrap items-start gap-x-6 gap-y-2 text-slate-600">
      <!-- 来源平台 -->
      <span v-if="sourceName" class="inline-flex items-center gap-1.5">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-4 h-4 text-slate-400">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/>
          <line x1="10" y1="14" x2="21" y2="3"/>
        </svg>
        <span class="text-slate-500">来源：</span>
        <span class="font-medium text-slate-700">{{ sourceName }}</span>
      </span>

      <!-- 原作者 -->
      <span v-if="sourceAuthor" class="inline-flex items-center gap-1.5">
        <span class="text-slate-500">原作者：</span>
        <a
          v-if="sourceAuthorUrl"
          :href="sourceAuthorUrl"
          target="_blank"
          rel="noopener noreferrer nofollow"
          class="font-medium text-blue-600 hover:underline"
        >{{ sourceAuthor }}</a>
        <span v-else class="font-medium text-slate-700">{{ sourceAuthor }}</span>
      </span>

      <!-- 原始发布时间 -->
      <span v-if="formattedDate" class="inline-flex items-center gap-1.5">
        <span class="text-slate-500">发布于：</span>
        <span class="font-medium text-slate-700">{{ formattedDate }}</span>
      </span>

      <!-- 许可 -->
      <span v-if="sourceLicense" class="inline-flex items-center gap-1.5">
        <span class="text-slate-500">许可：</span>
        <span class="font-medium text-slate-700">{{ sourceLicense }}</span>
      </span>
    </div>

    <!-- link_only 模式提示 -->
    <div v-if="isLinkOnly && sourceUrl" class="mt-3 rounded border border-amber-200 bg-amber-50 px-3 py-2">
      <p class="text-amber-700 text-sm">
        此内容为外部链接索引，请前往原站查看完整问题与解决方案。
      </p>
    </div>

    <!-- 原始链接按钮 -->
    <div v-if="sourceUrl" class="mt-3">
      <a
        :href="sourceUrl"
        target="_blank"
        rel="noopener noreferrer nofollow"
        class="inline-flex items-center gap-1.5 rounded-md bg-slate-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors"
      >
        前往原站
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="w-3 h-3">
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
          <polyline points="15 3 21 3 21 9"/>
          <line x1="10" y1="14" x2="21" y2="3"/>
        </svg>
      </a>
    </div>

    <!-- 署名快照 -->
    <p v-if="sourceAttribution" class="mt-2 text-xs text-slate-400 leading-relaxed">
      Attribution: {{ sourceAttribution }}
    </p>
  </div>
</template>
