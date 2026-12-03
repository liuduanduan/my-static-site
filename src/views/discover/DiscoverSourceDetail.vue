<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, ExternalLink, AlertCircle, SearchX, Globe } from '@lucide/vue'
import DiscoveryCard from '@/components/discovery/DiscoveryCard.vue'
import { fetchDiscoverSource, type DiscoverListResponse } from '@/api/discovery'
import { ApiError } from '@/api/client'
import { useSeo } from '@/composables/useSeo'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const id = computed(() => String(route.params.id ?? ''))

const source = ref<{
  id: string
  sourceName: string
  sourceType: string
  websiteUrl: string
  permissionStatus: string
  contentLicensePolicy: string | null
  commercialUseAllowed: number
  counts?: { discovered: number; approved: number; published: number; takedown: number }
} | null>(null)

const items = ref<DiscoverListResponse['items']>([])
const pagination = ref({ page: 1, limit: 12, total: 0 })
const loading = ref(true)
const error = ref('')

const page = computed(() => {
  const value = Number(route.query.page)
  return Number.isInteger(value) && value > 0 ? value : 1
})

const totalPages = computed(() => Math.max(1, Math.ceil(pagination.value.total / pagination.value.limit)))

useSeo(() => ({
  title: source.value?.sourceName ?? t('discover.sourceDetailDefaultTitle', '来源详情'),
  description: source.value
    ? `${source.value.sourceName} · ${source.value.sourceType} · ${t('discover.sourceDetailMeta', 'SOLVE ONE Discovery 来源详情')}`
    : t('discover.sourceDetailMeta', 'SOLVE ONE Discovery 来源详情'),
  path: `/discover/sources/${id.value}`,
  type: 'website',
}))

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchDiscoverSource(id.value)
    source.value = result.source
    items.value = result.contents.items
    pagination.value = { page: result.contents.page, limit: result.contents.limit, total: result.contents.total }
  } catch (caught) {
    error.value = caught instanceof ApiError ? caught.message : t('common.error')
  } finally {
    loading.value = false
  }
}

function goPage(target: number) {
  if (target < 1 || target > totalPages.value) return
  router.push({
    name: 'discover-source-detail',
    params: { id: id.value },
    query: target > 1 ? { page: String(target) } : {},
  })
}

watch(() => route.params.id, load, { immediate: true })
watch(() => route.query, load)
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <RouterLink
        to="/discover/sources"
        class="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] mb-6"
      >
        <ArrowLeft :size="16" />
        {{ t('discover.sourceDetailBack', '返回来源列表') }}
      </RouterLink>

      <!-- 加载骨架 -->
      <div v-if="loading" class="space-y-4" aria-busy="true">
        <div class="h-36 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
        <div v-for="i in 4" :key="i" class="h-40 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <!-- 错误 -->
      <div
        v-else-if="error || !source"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center"
      >
        <AlertCircle :size="28" class="mx-auto text-red-500 mb-3" />
        <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ error || t('discover.sourceNotFound', '未找到该来源') }}</p>
        <button
          type="button"
          class="px-4 py-2 text-sm font-medium border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
          @click="load"
        >{{ t('common.retry') }}</button>
      </div>

      <template v-else-if="source">
        <!-- 来源头部 -->
        <header class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6 mb-6">
          <div class="flex items-start justify-between gap-4 flex-wrap">
            <div class="min-w-0">
              <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)]">
                {{ source.sourceName }}
              </h1>
              <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-[var(--color-text-soft)]">
                <span class="inline-flex items-center gap-1">
                  <Globe :size="13" /> {{ source.sourceType }}
                </span>
                <a
                  v-if="source.websiteUrl"
                  :href="source.websiteUrl"
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  class="inline-flex items-center gap-1 hover:underline"
                >
                  <ExternalLink :size="13" /> {{ source.websiteUrl }}
                </a>
                <span
                  class="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded-md border"
                  :class="{
                    'bg-emerald-50 text-emerald-700 border-emerald-200': source.permissionStatus === 'approved',
                    'bg-red-50 text-red-700 border-red-200': source.permissionStatus === 'rejected' || source.permissionStatus === 'takedown',
                    'bg-amber-50 text-amber-700 border-amber-200': source.permissionStatus === 'permission_pending',
                    'bg-slate-50 text-slate-600 border-slate-200': !['approved', 'rejected', 'takedown', 'permission_pending'].includes(source.permissionStatus),
                  }"
                >{{ source.permissionStatus }}</span>
              </div>
              <p v-if="source.contentLicensePolicy" class="mt-3 text-sm text-[var(--color-text-soft)] leading-relaxed">
                {{ t('discover.sourceDetailLicensePolicy', '许可政策') }}：{{ source.contentLicensePolicy }}
              </p>
            </div>
            <div v-if="source.counts" class="grid grid-cols-2 gap-3 text-right shrink-0">
              <div class="bg-[var(--color-bg-soft)] rounded-lg px-3 py-2">
                <div class="text-xl font-semibold text-[var(--color-text)]">{{ source.counts.published }}</div>
                <div class="text-[11px] text-[var(--color-text-soft)]">{{ t('discover.sourceDetailPublished', '已发布') }}</div>
              </div>
              <div class="bg-[var(--color-bg-soft)] rounded-lg px-3 py-2">
                <div class="text-xl font-semibold text-[var(--color-text)]">{{ source.counts.approved }}</div>
                <div class="text-[11px] text-[var(--color-text-soft)]">{{ t('discover.sourceDetailApproved', '已许可') }}</div>
              </div>
            </div>
          </div>
        </header>

        <!-- 列表 -->
        <h2 class="text-lg font-semibold text-[var(--color-text)] mb-4">
          {{ t('discover.sourceDetailContents', '该来源的问题内容') }}
        </h2>
        <div v-if="items.length === 0" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center">
          <SearchX :size="28" class="mx-auto text-[var(--color-text-soft)] mb-3" />
          <p class="text-sm text-[var(--color-text-soft)]">{{ t('discover.sourceNoContents', '该来源暂无可展示的发布内容') }}</p>
        </div>
        <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DiscoveryCard v-for="item in items" :key="item.id" :content="item" />
        </div>

        <!-- 分页 -->
        <nav
          v-if="totalPages > 1"
          class="flex items-center justify-center gap-3 mt-10"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1 px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 hover:bg-[var(--color-bg-soft)]"
            :disabled="page <= 1"
            @click="goPage(page - 1)"
          >{{ t('common.previous', '上一页') }}</button>
          <span class="text-sm text-[var(--color-text-soft)]">{{ page }} / {{ totalPages }}</span>
          <button
            type="button"
            class="inline-flex items-center gap-1 px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 hover:bg-[var(--color-bg-soft)]"
            :disabled="page >= totalPages"
            @click="goPage(page + 1)"
          >{{ t('common.next', '下一页') }}</button>
        </nav>
      </template>
    </div>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoverSourceDetail] types OK')
</script>
