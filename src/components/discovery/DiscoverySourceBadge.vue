<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ShieldCheck, ShieldAlert, AlertTriangle, Globe } from '@lucide/vue'
import type { PublicDiscoveryContent } from '@/api/discovery'

const props = defineProps<{ content: PublicDiscoveryContent }>()
const { t } = useI18n()

const sourceName = computed(() => props.content.source?.sourceName)
const sourceWebsite = computed(() => props.content.source?.websiteUrl)

const statusIcon = computed(() => {
  switch (props.content.permissionStatus) {
    case 'approved':
      return ShieldCheck
    case 'rejected':
    case 'takedown':
      return ShieldAlert
    case 'permission_pending':
      return AlertTriangle
    default:
      return Globe
  }
})

const statusLabelKey = computed(() => {
  switch (props.content.permissionStatus) {
    case 'approved':
      return 'discover.source.status.approved'
    case 'rejected':
      return 'discover.source.status.rejected'
    case 'takedown':
      return 'discover.source.status.takedown'
    case 'permission_pending':
      return 'discover.source.status.pending'
    default:
      return 'discover.source.status.unknown'
  }
})

const statusClass = computed(() => {
  switch (props.content.permissionStatus) {
    case 'approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'rejected':
    case 'takedown':
      return 'bg-red-50 text-red-700 border-red-200'
    case 'permission_pending':
      return 'bg-amber-50 text-amber-700 border-amber-200'
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200'
  }
})

const copyrightFull = computed(() => {
  const lic = props.content.contentLicense
  if (!lic) return null
  const ver = props.content.licenseVersion
  const short = ver ? `${lic} ${ver}` : lic
  // 常见许可长文本展开
  const expanded: Record<string, string> = {
    'CC BY': '署名（Attribution）',
    'CC BY-SA': '署名-相同方式共享（Attribution-ShareAlike）',
    'CC BY-NC': '署名-非商业性（Attribution-NonCommercial）',
    'CC BY-NC-SA': '署名-非商业性-相同方式共享（Attribution-NonCommercial-ShareAlike）',
    'CC BY-ND': '署名-禁止演绎（Attribution-NoDerivatives）',
    'CC0': '公共领域（Public Domain）',
    'MIT': 'MIT 许可',
    'Apache-2.0': 'Apache License 2.0',
  }
  return expanded[short] ?? expanded[lic] ?? short
})
</script>

<template>
  <div
    class="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs"
    :class="statusClass"
    :aria-label="t('discover.sourceBadge.aria', '来源标识')"
  >
    <component :is="statusIcon" :size="14" />
    <RouterLink
      v-if="content.source"
      :to="`/discover/sources/${content.source.id}`"
      class="font-medium hover:underline"
    >
      {{ sourceName }}
    </RouterLink>
    <span v-else class="font-medium">{{ sourceName }}</span>
    <span v-if="content.permissionStatus">· {{ t(statusLabelKey) }}</span>
    <a
      v-if="sourceWebsite"
      :href="sourceWebsite"
      target="_blank"
      rel="nofollow noopener noreferrer"
      class="opacity-60 hover:opacity-100"
    >↗</a>
  </div>

  <div
    v-if="copyrightFull"
    class="mt-2 text-[11px] text-[var(--color-text-soft)] leading-relaxed"
  >
    {{ t('discover.sourceBadge.copyright', '许可') }}：
    <a
      v-if="content.licenseUrl"
      :href="content.licenseUrl"
      target="_blank"
      rel="nofollow noopener noreferrer"
      class="hover:underline"
    >{{ copyrightFull }}</a>
    <span v-else>{{ copyrightFull }}</span>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoverySourceBadge] types OK')
</script>
