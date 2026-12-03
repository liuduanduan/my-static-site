<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink, Copyright } from '@lucide/vue'
import type { PublicDiscoveryContent } from '@/api/discovery'

const props = defineProps<{ content: PublicDiscoveryContent }>()
const { t } = useI18n()

const sourceName = computed(() => props.content.source?.sourceName)
const sourceWebsite = computed(() => props.content.source?.websiteUrl)

const licenseShort = computed(() => props.content.contentLicense ?? null)
const licenseFull = computed(() => {
  const v = props.content.licenseVersion
  if (!licenseShort.value) return null
  return v ? `${licenseShort.value} ${v}` : licenseShort.value
})

const attributionText = computed(() => props.content.attributionText)
const sourceAuthor = computed(() => props.content.sourceAuthor)
const sourceAuthorUrl = computed(() => props.content.sourceAuthorUrl)
const sourceUrl = computed(() => props.content.sourceUrl)

const hasSource = computed(() => Boolean(sourceName.value || sourceWebsite.value))
const hasLicense = computed(() => Boolean(licenseShort.value))
const hasAttribution = computed(() => Boolean(attributionText.value))
</script>

<template>
  <div
    v-if="hasSource || hasLicense || hasAttribution || sourceAuthor || sourceUrl"
    class="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 text-sm"
    role="note"
    :aria-label="t('discover.licenseBanner.aria', '外部来源与许可信息')"
  >
    <div class="flex flex-wrap items-start gap-x-6 gap-y-3 text-slate-600">
      <!-- 来源 -->
      <span v-if="sourceName" class="inline-flex items-center gap-1.5">
        <ExternalLink :size="14" class="text-slate-400" />
        <span class="text-slate-500">{{ t('discover.licenseBanner.source', '来源') }}：</span>
        <a
          v-if="sourceWebsite"
          :href="sourceWebsite"
          target="_blank"
          rel="noopener noreferrer nofollow"
          class="font-medium text-blue-600 hover:underline"
        >{{ sourceName }}</a>
        <span v-else class="font-medium text-slate-700">{{ sourceName }}</span>
      </span>

      <!-- 许可 -->
      <span v-if="hasLicense" class="inline-flex items-center gap-1.5">
        <Copyright :size="14" class="text-slate-400" />
        <span class="text-slate-500">{{ t('discover.licenseBanner.license', '许可') }}：</span>
        <a
          v-if="content.licenseUrl"
          :href="content.licenseUrl"
          target="_blank"
          rel="noopener noreferrer nofollow"
          class="font-medium text-blue-600 hover:underline"
        >{{ licenseFull }}</a>
        <span v-else class="font-medium text-slate-700">{{ licenseFull }}</span>
      </span>
    </div>

    <!-- 原作者 -->
    <div
      v-if="sourceAuthor || sourceUrl"
      class="flex flex-wrap items-start gap-x-6 gap-y-3 text-slate-600 mt-2"
    >
      <span v-if="sourceAuthor" class="inline-flex items-center gap-1.5">
        <span class="text-slate-500">{{ t('discover.licenseBanner.author', '原作者') }}：</span>
        <a
          v-if="sourceAuthorUrl"
          :href="sourceAuthorUrl"
          target="_blank"
          rel="noopener noreferrer nofollow"
          class="font-medium text-blue-600 hover:underline"
        >{{ sourceAuthor }}</a>
        <span v-else class="font-medium text-slate-700">{{ sourceAuthor }}</span>
      </span>

      <a
        v-if="sourceUrl"
        :href="sourceUrl"
        target="_blank"
        rel="noopener noreferrer nofollow"
        class="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-slate-700 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
      >
        <ExternalLink :size="12" />
        {{ t('discover.licenseBanner.openOriginal', '前往原站') }}
      </a>
    </div>

    <!-- 署名 -->
    <p
      v-if="hasAttribution"
      class="mt-3 text-xs text-slate-500 leading-relaxed border-t border-slate-200 pt-3"
    >
      {{ t('discover.licenseBanner.attribution', '署名') }}：{{ attributionText }}
    </p>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoveryLicenseBanner] types OK')
</script>
