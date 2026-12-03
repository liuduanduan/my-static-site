<script setup lang="ts">
defineProps<{
  content?: string
  sponsorName?: string
}>()
</script>

<template>
  <aside
    v-if="content"
    class="mt-8 rounded-lg border border-amber-200 bg-amber-50/60 p-4 relative"
  >
    <div class="absolute -top-3 left-3 bg-amber-400 text-amber-950 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded">
      ⚠ Sponsored
    </div>
    <div
      class="insight-ad-body text-sm text-slate-700 [&_a]:text-blue-600 [&_a]:underline"
      v-html="content"
    />
    <p v-if="sponsorName" class="mt-2 text-[11px] text-slate-500 italic">
      Paid content · {{ sponsorName }}
    </p>
  </aside>
</template>
