<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink } from '@lucide/vue'
import type { ContentType, PublicDiscoveryContent } from '@/api/discovery'

const props = defineProps<{ content: PublicDiscoveryContent }>()
const { t } = useI18n()

const contentTypeColorClass: Record<ContentType, string> = {
  raw_external: 'bg-slate-100 text-slate-600',
  imported_external: 'bg-emerald-100 text-emerald-700',
  solvedited: 'bg-violet-100 text-violet-700',
  solveoriginal: 'bg-blue-100 text-blue-700',
}

const contentTypeLabel: Record<ContentType, string> = {
  raw_external: t('discover.contentType.rawExternal', '原始外部内容'),
  imported_external: t('discover.contentType.importedExternal', '已导入'),
  solvedited: t('discover.contentType.solvedEdited', 'SOLVE ONE 编辑'),
  solveoriginal: t('discover.contentType.solveOriginal', '原创'),
}

const excerpt = computed(() => {
  const raw = props.content.metaDescription
    ?? props.content.editedBody
    ?? props.content.body
    ?? props.content.originalBody
    ?? ''
  const plain = raw.replace(/[#>*_`~\-\[\]()]/g, '').replace(/\s+/g, ' ').trim()
  return plain.length > 120 ? plain.slice(0, 120) + '…' : plain
})

const contentTypeBadgeClass = computed(() => contentTypeColorClass[props.content.contentType])
</script>

<template>
  <article
    class="group bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6 hover:border-[var(--color-border)] hover:shadow-sm transition-all"
  >
    <div class="flex items-center gap-2 text-[11px] text-[var(--color-text-soft)] mb-3 flex-wrap">
      <span
        v-if="content.source?.sourceName"
        class="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100"
      >
        {{ content.source.sourceName }}
      </span>
      <span
        class="px-2 py-0.5 rounded-md"
        :class="contentTypeBadgeClass"
      >
        {{ contentTypeLabel[content.contentType] }}
      </span>
      <span v-if="content.language" class="px-2 py-0.5 rounded-md bg-[var(--color-bg-soft)] text-[var(--color-text-soft)]">
        {{ content.language }}
      </span>
    </div>

    <RouterLink :to="`/discover/problems/${content.slug}`" class="block">
      <h3 class="font-semibold text-base sm:text-lg text-[var(--color-text)] leading-snug group-hover:text-[var(--color-primary-700)] transition-colors">
        {{ content.title }}
      </h3>
    </RouterLink>

    <p class="text-sm text-[var(--color-text-soft)] leading-relaxed line-clamp-2 mt-3">
      {{ excerpt }}
    </p>

    <div class="flex items-center justify-between mt-4 pt-3 border-t border-[var(--color-border-soft)] text-xs text-[var(--color-text-soft)]">
      <div class="flex items-center gap-3">
        <span>🔥 {{ content.sourceScore ?? 0 }}</span>
        <span>⬆️ {{ content.sourceAnswerCount ?? 0 }}</span>
        <span v-if="content.bookmarkCount">⭐ {{ content.bookmarkCount }}</span>
      </div>
      <a
        v-if="content.sourceUrl"
        :href="content.sourceUrl"
        target="_blank"
        rel="nofollow noopener noreferrer"
        class="inline-flex items-center gap-1 text-blue-600 hover:underline"
      >
        <ExternalLink :size="13" />
        {{ t('discover.card.original', '原站') }}
      </a>
    </div>
  </article>
</template>

<style scoped>
.line-clamp-2 {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
</style>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoveryCard] types OK')
</script>
