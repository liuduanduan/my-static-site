<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  html?: string
}>()

const safeHtml = computed(() => props.html || '')
</script>

<template>
  <div
    v-if="safeHtml"
    class="insight-body prose-custom max-w-none text-[17px] leading-8 text-slate-800"
    v-html="safeHtml"
  />
  <div v-else class="text-slate-400 italic">Content loading…</div>
</template>

<style scoped>
/* 专业科技媒体的正文排版 */
.insight-body :deep(h1),
.insight-body :deep(h2),
.insight-body :deep(h3),
.insight-body :deep(h4) {
  font-weight: 700;
  color: #0f172a;
  margin-top: 2em;
  margin-bottom: 0.6em;
  line-height: 1.3;
  letter-spacing: -0.01em;
}
.insight-body :deep(h1) { font-size: 1.875rem; }
.insight-body :deep(h2) { font-size: 1.5rem; border-bottom: 1px solid #e2e8f0; padding-bottom: 0.3em; }
.insight-body :deep(h3) { font-size: 1.25rem; }
.insight-body :deep(h4) { font-size: 1.05rem; }

.insight-body :deep(p) {
  margin: 1em 0;
}

.insight-body :deep(a) {
  color: #2563eb;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.insight-body :deep(a:hover) { color: #1d4ed8; }

.insight-body :deep(ul), .insight-body :deep(ol) {
  padding-left: 1.5em;
  margin: 1em 0;
}
.insight-body :deep(li) { margin: 0.4em 0; }

.insight-body :deep(blockquote) {
  border-left: 4px solid #3b82f6;
  background: #f8fafc;
  padding: 0.8em 1em;
  margin: 1.5em 0;
  color: #334155;
  font-style: italic;
  border-radius: 0 6px 6px 0;
}

.insight-body :deep(img) {
  max-width: 100%;
  height: auto;
  border-radius: 8px;
  margin: 1.5em auto;
  display: block;
}
.insight-body :deep(figure) {
  margin: 1.5em 0;
}
.insight-body :deep(figcaption) {
  text-align: center;
  font-size: 0.875rem;
  color: #64748b;
  margin-top: 0.5em;
}

.insight-body :deep(pre) {
  background: #0f172a;
  color: #e2e8f0;
  padding: 1em 1.2em;
  border-radius: 8px;
  overflow-x: auto;
  font-size: 0.875rem;
  line-height: 1.6;
  margin: 1.2em 0;
}
.insight-body :deep(code) {
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
}
.insight-body :deep(:not(pre) > code) {
  background: #f1f5f9;
  color: #be185d;
  padding: 0.15em 0.4em;
  border-radius: 4px;
  font-size: 0.9em;
}

.insight-body :deep(table) {
  width: 100%;
  border-collapse: collapse;
  margin: 1.5em 0;
  font-size: 0.95em;
}
.insight-body :deep(th), .insight-body :deep(td) {
  border: 1px solid #e2e8f0;
  padding: 0.6em 0.8em;
  text-align: left;
}
.insight-body :deep(th) {
  background: #f8fafc;
  font-weight: 600;
}

.insight-body :deep(hr) {
  border: none;
  border-top: 1px solid #e2e8f0;
  margin: 2em 0;
}
</style>
