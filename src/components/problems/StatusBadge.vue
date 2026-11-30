<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ProblemStatus } from '@/api/problems'

const props = defineProps<{ status: ProblemStatus }>()
const { t } = useI18n()

const styles: Record<ProblemStatus, string> = {
  open: 'bg-[var(--color-primary-50)] text-[var(--color-primary-700)]',
  in_progress: 'bg-amber-50 text-amber-700',
  solved: 'bg-emerald-50 text-emerald-700',
  unresolved: 'bg-[var(--color-bg-soft)] text-[var(--color-text-soft)]',
}

const dotStyles: Record<ProblemStatus, string> = {
  open: 'bg-[var(--color-primary-500)]',
  in_progress: 'bg-amber-500',
  solved: 'bg-emerald-500',
  unresolved: 'bg-gray-400',
}

const className = computed(() => styles[props.status])
const dotClass = computed(() => dotStyles[props.status])
</script>

<template>
  <span
    class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap"
    :class="className"
  >
    <span class="w-1.5 h-1.5 rounded-full" :class="dotClass"></span>
    {{ t(`problem.status.${status}`) }}
  </span>
</template>
