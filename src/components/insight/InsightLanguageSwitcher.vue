<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useLocaleStore } from '@/stores/locale'

const props = defineProps<{
  zhHref?: string
  enHref?: string
}>()

const router = useRouter()
const localeStore = useLocaleStore()

const currentIsZh = computed(() => localeStore.currentLocale === 'zh-CN')

function switchLang() {
  const target = currentIsZh.value ? props.enHref : props.zhHref
  if (target) router.push(target)
  localeStore.setLocale(currentIsZh.value ? 'en' : 'zh-CN')
}
</script>

<template>
  <div class="inline-flex items-center gap-1 text-xs font-medium">
    <span class="text-slate-500 mr-1">Version:</span>
    <button
      type="button"
      class="px-2.5 py-1 rounded border transition"
      :class="currentIsZh
        ? 'bg-slate-900 text-white border-slate-900'
        : 'bg-white text-slate-700 border-gray-300 hover:border-slate-400'"
      :disabled="!zhHref"
      @click="zhHref && (currentIsZh ? null : switchLang())"
    >
      中文
    </button>
    <button
      type="button"
      class="px-2.5 py-1 rounded border transition"
      :class="!currentIsZh
        ? 'bg-slate-900 text-white border-slate-900'
        : 'bg-white text-slate-700 border-gray-300 hover:border-slate-400'"
      :disabled="!enHref"
      @click="enHref && (currentIsZh ? switchLang() : null)"
    >
      EN
    </button>
  </div>
</template>
