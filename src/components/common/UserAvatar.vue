<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  src?: string | null
  name: string
  rounded?: string
}>(), {
  src: null,
  rounded: 'rounded-full',
})

const failed = ref(false)
watch(() => props.src, () => { failed.value = false })

const initial = computed(() => props.name.trim().slice(0, 1).toUpperCase() || '?')
// 默认头像使用项目本地静态资源，不依赖任何外部或付费存储。
const resolvedSrc = computed(() => props.src || '/default-avatar.svg')
</script>

<template>
  <span
    class="bg-[var(--color-primary-100)] text-[var(--color-primary-700)] flex items-center justify-center font-semibold overflow-hidden select-none"
    :class="rounded"
  >
    <img
      v-if="!failed"
      :src="resolvedSrc"
      :alt="name"
      class="w-full h-full object-cover"
      loading="lazy"
      @error="failed = true"
    />
    <span v-else>{{ initial }}</span>
  </span>
</template>
