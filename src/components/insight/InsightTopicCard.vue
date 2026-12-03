<script setup lang="ts">
import type { InsightTopic } from '@/api/insight'
import { computed } from 'vue'
import { useLocaleStore } from '@/stores/locale'

const props = defineProps<{ topic: InsightTopic }>()
const localeStore = useLocaleStore()

const title = computed(() =>
  localeStore.currentLocale === 'en'
    ? (props.topic.titleEn || props.topic.titleZh)
    : (props.topic.titleZh || props.topic.titleEn),
)
const summary = computed(() =>
  localeStore.currentLocale === 'en'
    ? (props.topic.summaryEn || props.topic.summaryZh || '')
    : (props.topic.summaryZh || props.topic.summaryEn || ''),
)
</script>

<template>
  <RouterLink
    :to="`/insight/topics/${topic.slug}/${localeStore.currentLocale}`"
    class="group relative block rounded-xl overflow-hidden"
  >
    <div class="relative aspect-[16/10] bg-slate-800">
      <img
        v-if="topic.coverImage"
        :src="topic.coverImage"
        :alt="title"
        loading="lazy"
        class="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
      />
      <div class="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/60 to-transparent" />
    </div>
    <div class="absolute inset-0 flex flex-col justify-end p-4">
      <div class="flex items-center gap-2 mb-1">
        <span
          class="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded"
          :class="topic.status === 'active' ? 'bg-emerald-500 text-white' : 'bg-slate-600 text-white'"
        >
          {{ topic.status === 'active' ? 'Ongoing' : (topic.status === 'ended' ? 'Ended' : topic.status) }}
        </span>
        <span class="text-[11px] text-slate-300">{{ topic.articleCount }} articles</span>
      </div>
      <h3 class="font-bold text-white text-lg leading-tight line-clamp-2">
        {{ title }}
      </h3>
      <p v-if="summary" class="text-xs text-slate-300 mt-1 line-clamp-2">
        {{ summary }}
      </p>
    </div>
  </RouterLink>
</template>
