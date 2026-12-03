<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Globe, ExternalLink, ShieldCheck, ShieldAlert, XCircle } from '@lucide/vue'
import { fetchDiscoverSources, type PublicDiscoverSourcesListItem } from '@/api/discovery'
import { ApiError } from '@/api/client'
import { useSeo } from '@/composables/useSeo'

const { t } = useI18n()

const sources = ref<PublicDiscoverSourcesListItem[]>([])
const loading = ref(true)
const error = ref('')

const enabledSources = computed(() => sources.value.filter((s) => s.permissionStatus !== 'rejected' && s.permissionStatus !== 'takedown'))
const rejectedSources = computed(() => sources.value.filter((s) => s.permissionStatus === 'rejected' || s.permissionStatus === 'takedown'))

function statusClass(status: string) {
  switch (status) {
    case 'approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'takedown':
    case 'rejected':
      return 'bg-red-50 text-red-700 border-red-200'
    case 'permission_pending':
      return 'bg-amber-50 text-amber-700 border-amber-200'
    default:
      return 'bg-slate-50 text-slate-600 border-slate-200'
  }
}

function statusIcon(status: string) {
  switch (status) {
    case 'approved':
      return ShieldCheck
    case 'takedown':
    case 'rejected':
      return ShieldAlert
    default:
      return Globe
  }
}

function policyLabel(s: PublicDiscoverSourcesListItem) {
  if (s.permissionStatus === 'approved') {
    return t('discover.sourcePolicy.allowed', '允许：严格遵守原始许可与署名要求')
  }
  if (s.permissionStatus === 'takedown') {
    return t('discover.sourcePolicy.takedown', '下架：权利人已请求移除，我们已停止访问该来源的新内容')
  }
  if (s.permissionStatus === 'rejected') {
    return t('discover.sourcePolicy.rejected', '拒绝：来源条款不允许二次分发，我们不会导入或索引其内容')
  }
  return t('discover.sourcePolicy.pending', '待审核：来源条款仍在复核中')
}

useSeo(() => ({
  title: t('discover.sourcesTitle', '来源与政策'),
  description: t('discover.sourcesDescription', 'SOLVE ONE Discovery 所索引的来源、各自的许可政策和访问规则。'),
  path: '/discover/sources',
  type: 'website',
}))

onMounted(async () => {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchDiscoverSources()
    sources.value = result.sources
  } catch (caught) {
    error.value = caught instanceof ApiError ? caught.message : t('common.error')
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="mb-8">
        <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)]">
          {{ t('discover.sourcesTitle', '来源与政策') }}
        </h1>
        <p class="mt-3 text-[var(--color-text-soft)] leading-relaxed max-w-2xl">
          {{ t('discover.sourcesSubtitle', 'Discovery 1.0 采用严格许可合规原则，我们只导入原始条款允许的内容，并完整展示署名、许可与原文链接。以下是当前所有接入来源及其政策状态。') }}
        </p>
      </header>

      <!-- 政策声明 -->
      <section class="bg-amber-50 border border-amber-200 rounded-xl p-5 sm:p-6 mb-8">
        <div class="flex items-start gap-3">
          <XCircle :size="20" class="text-amber-600 shrink-0 mt-0.5" />
          <div class="text-sm text-amber-900 leading-relaxed">
            <p class="font-semibold mb-2">{{ t('discover.policy.noGeneralCrawlTitle', '不得实现通用无差别爬虫') }}</p>
            <p>{{ t('discover.policy.noGeneralCrawlBody', 'SOLVE ONE Discovery 只接入已明确授权或条款允许的来源，我们不会对公开互联网执行通用、无差别、全量的网页爬虫。所有导入内容必须同时具备：原始来源许可允许、可识别的原始作者、稳定的原始链接、完整的 Attribution 文本。') }}</p>
          </div>
        </div>
      </section>

      <!-- 加载 -->
      <div v-if="loading" class="space-y-3" aria-busy="true">
        <div v-for="i in 4" :key="i" class="h-36 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <!-- 错误 -->
      <div v-else-if="error" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center">
        <p class="text-sm text-[var(--color-text-soft)]">{{ error }}</p>
      </div>

      <template v-else>
        <!-- 允许的来源 -->
        <section v-if="enabledSources.length" class="mb-10">
          <h2 class="text-lg font-semibold text-[var(--color-text)] mb-4">
            {{ t('discover.sourcesAllowed', '已允许的来源') }}
          </h2>
          <div class="space-y-3">
            <article
              v-for="s in enabledSources"
              :key="s.id"
              class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 hover:border-[var(--color-border)] transition-colors"
            >
              <div class="flex items-start justify-between gap-4 flex-wrap">
                <div class="min-w-0">
                  <div class="flex items-center gap-2 mb-1">
                    <RouterLink
                      :to="`/discover/sources/${s.id}`"
                      class="text-base sm:text-lg font-semibold text-[var(--color-text)] hover:text-[var(--color-primary-700)]"
                    >
                      {{ s.sourceName }}
                    </RouterLink>
                    <span
                      class="px-2 py-0.5 text-[11px] rounded-md border"
                      :class="statusClass(s.permissionStatus)"
                    >
                      <component :is="statusIcon(s.permissionStatus)" :size="11" class="inline -mt-0.5 mr-0.5" />
                      {{ t('discover.source.status.' + s.permissionStatus, s.permissionStatus) }}
                    </span>
                    <span class="text-[11px] text-[var(--color-text-soft)] px-2 py-0.5 bg-[var(--color-bg-soft)] rounded-md">
                      {{ s.sourceType }}
                    </span>
                  </div>
                  <div class="text-sm text-[var(--color-text-soft)] mb-2">
                    <a
                      v-if="s.websiteUrl"
                      :href="s.websiteUrl"
                      target="_blank"
                      rel="nofollow noopener noreferrer"
                      class="inline-flex items-center gap-1 hover:underline"
                    >
                      <ExternalLink :size="12" /> {{ s.websiteUrl }}
                    </a>
                  </div>
                  <div v-if="s.contentLicensePolicy" class="text-xs text-[var(--color-text-soft)]">
                    {{ t('discover.sourcePolicy.licensePolicy', '许可政策') }}：{{ s.contentLicensePolicy }}
                    <span v-if="s.commercialUseAllowed" class="ml-1 text-emerald-600">· {{ t('discover.sourcePolicy.commercialAllowed', '商业使用允许') }}</span>
                  </div>
                  <p class="text-xs text-[var(--color-text-soft)] mt-2 leading-relaxed">
                    {{ policyLabel(s) }}
                  </p>
                </div>
                <div class="text-right text-xs text-[var(--color-text-soft)] shrink-0">
                  <div v-if="s.counts?.published" class="font-medium text-[var(--color-text)]">
                    {{ s.counts.published }}
                    <span class="font-normal">{{ t('discover.sourcesPublished', '已发布') }}</span>
                  </div>
                  <div v-if="s.counts?.approved" class="mt-0.5">
                    {{ s.counts.approved }} {{ t('discover.sourcesApproved', '已许可') }}
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>

        <!-- 被拒绝/下架的来源 -->
        <section v-if="rejectedSources.length">
          <h2 class="text-lg font-semibold text-[var(--color-text)] mb-4">
            {{ t('discover.sourcesRejectedTitle', '已拒绝或下架') }}
          </h2>
          <div class="space-y-3 opacity-90">
            <article
              v-for="s in rejectedSources"
              :key="s.id"
              class="bg-white border border-red-200 rounded-xl p-5"
            >
              <div class="flex items-center gap-2 mb-1">
                <span class="text-base font-semibold text-[var(--color-text)]">{{ s.sourceName }}</span>
                <span
                  class="px-2 py-0.5 text-[11px] rounded-md border"
                  :class="statusClass(s.permissionStatus)"
                >{{ s.permissionStatus }}</span>
              </div>
              <p class="text-xs text-[var(--color-text-soft)] mt-1 leading-relaxed">{{ policyLabel(s) }}</p>
            </article>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoverSources] types OK')
</script>
