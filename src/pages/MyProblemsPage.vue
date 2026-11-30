<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { AlertCircle, ChevronLeft, ChevronRight, Lock, Pencil, Plus, Trash2 } from '@lucide/vue'
import ProblemCard from '@/components/problems/ProblemCard.vue'
import { fetchMyProblems, removeProblem, type Problem, type ProblemStatus } from '@/api/problems'
import { ApiError } from '@/api/client'
import { useAuthStore } from '@/stores/auth'
import { errorKeyFor } from '@/utils/problemErrors'

const { t } = useI18n()
const auth = useAuthStore()

const items = ref<Problem[]>([])
const pagination = ref({ page: 1, limit: 10, total: 0, totalPages: 0 })
const page = ref(1)
const statusFilter = ref<'' | ProblemStatus>('')
const loading = ref(false)
const ready = ref(false)
const error = ref('')
const actionError = ref('')
const pendingDeleteId = ref<string | null>(null)
const deletingId = ref<string | null>(null)

async function load() {
  if (!auth.isAuthenticated) return
  loading.value = true
  error.value = ''
  try {
    const result = await fetchMyProblems({
      page: page.value,
      limit: 10,
      status: statusFilter.value || undefined,
    })
    items.value = result.items
    pagination.value = result.pagination
  } catch (caught) {
    error.value = caught instanceof ApiError ? caught.message : t('problems.loadFailed')
  } finally {
    loading.value = false
  }
}

async function handleDelete(problem: Problem) {
  if (deletingId.value) return
  deletingId.value = problem.id
  actionError.value = ''
  try {
    await removeProblem(problem.id)
    pendingDeleteId.value = null
    await load()
  } catch (caught) {
    actionError.value = t(errorKeyFor(caught))
  } finally {
    deletingId.value = null
  }
}

function goPage(target: number) {
  if (target < 1 || target > pagination.value.totalPages) return
  page.value = target
  load()
}

watch(statusFilter, () => {
  page.value = 1
  load()
})

onMounted(async () => {
  await auth.ensureLoaded()
  ready.value = true
  await load()
})
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-8">
        <div>
          <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)]">
            {{ t('problems.myTitle') }}
          </h1>
          <p class="mt-2 text-[var(--color-text-soft)]">{{ t('problems.mySubtitle') }}</p>
        </div>
        <RouterLink
          to="/ask"
          class="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[var(--color-primary-600)] text-white text-sm font-medium rounded-lg hover:bg-[var(--color-primary-700)] self-start sm:self-auto"
        >
          <Plus :size="16" />
          {{ t('problems.ask') }}
        </RouterLink>
      </header>

      <div v-if="!ready" class="space-y-4" aria-busy="true">
        <div v-for="i in 2" :key="i" class="h-36 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <div
        v-else-if="!auth.isAuthenticated"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center"
      >
        <Lock :size="28" class="mx-auto text-[var(--color-text-soft)] mb-3" />
        <p class="font-medium text-[var(--color-text)] mb-1">{{ t('problems.loginRequired') }}</p>
        <p class="text-sm text-[var(--color-text-soft)] mb-5">{{ t('problems.loginRequiredHint') }}</p>
        <RouterLink
          to="/login"
          class="inline-flex px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)]"
        >
          {{ t('problems.goSignIn') }}
        </RouterLink>
      </div>

      <template v-else>
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <span class="text-sm text-[var(--color-text-soft)]">
            {{ t('problems.resultCount', { count: pagination.total }) }}
          </span>
          <select
            v-model="statusFilter"
            class="px-3 py-1.5 text-xs bg-white border border-[var(--color-border-soft)] rounded-md focus:border-[var(--color-primary-600)] focus:outline-none"
            :aria-label="t('problems.statusLabel')"
          >
            <option value="">{{ t('problems.allStatuses') }}</option>
            <option value="open">{{ t('problem.status.open') }}</option>
            <option value="in_progress">{{ t('problem.status.in_progress') }}</option>
            <option value="solved">{{ t('problem.status.solved') }}</option>
            <option value="unresolved">{{ t('problem.status.unresolved') }}</option>
          </select>
        </div>

        <p v-if="actionError" class="mb-4 px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
          {{ actionError }}
        </p>

        <div v-if="loading" class="space-y-4" aria-busy="true">
          <div v-for="i in 2" :key="i" class="h-36 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
        </div>

        <div v-else-if="error" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center">
          <AlertCircle :size="28" class="mx-auto text-red-500 mb-3" />
          <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ error }}</p>
          <button
            type="button"
            class="px-4 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
            @click="load"
          >
            {{ t('common.retry') }}
          </button>
        </div>

        <div v-else-if="items.length === 0" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-12 text-center">
          <p class="font-medium text-[var(--color-text)] mb-1">{{ t('problems.myEmpty') }}</p>
          <RouterLink
            to="/ask"
            class="inline-flex items-center gap-2 mt-4 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)]"
          >
            <Plus :size="16" />
            {{ t('problems.ask') }}
          </RouterLink>
        </div>

        <div v-else class="space-y-4">
          <ProblemCard v-for="problem in items" :key="problem.id" :problem="problem">
            <template #actions>
              <RouterLink
                :to="{ name: 'problem-edit', params: { id: problem.id } }"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[var(--color-border)] rounded-md hover:bg-[var(--color-bg-soft)]"
              >
                <Pencil :size="13" />
                {{ t('problems.edit') }}
              </RouterLink>

              <template v-if="pendingDeleteId === problem.id">
                <span class="text-xs text-[var(--color-text-soft)]">{{ t('problems.deleteConfirm') }}</span>
                <button
                  type="button"
                  class="px-3 py-1.5 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700 disabled:opacity-50"
                  :disabled="deletingId === problem.id"
                  @click="handleDelete(problem)"
                >
                  {{ deletingId === problem.id ? t('problems.deleting') : t('actions.confirm') }}
                </button>
                <button
                  type="button"
                  class="px-3 py-1.5 text-xs border border-[var(--color-border)] rounded-md hover:bg-white"
                  :disabled="deletingId === problem.id"
                  @click="pendingDeleteId = null"
                >
                  {{ t('actions.cancel') }}
                </button>
              </template>
              <button
                v-else
                type="button"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 border border-red-100 rounded-md hover:bg-red-50"
                @click="pendingDeleteId = problem.id"
              >
                <Trash2 :size="13" />
                {{ t('problems.delete') }}
              </button>
            </template>
          </ProblemCard>
        </div>

        <nav
          v-if="!loading && !error && pagination.totalPages > 1"
          class="flex items-center justify-center gap-3 mt-8"
        >
          <button
            type="button"
            class="inline-flex items-center gap-1 px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--color-bg-soft)]"
            :disabled="pagination.page <= 1"
            @click="goPage(pagination.page - 1)"
          >
            <ChevronLeft :size="16" />
            {{ t('problems.previous') }}
          </button>
          <span class="text-sm text-[var(--color-text-soft)]">
            {{ t('problems.pageInfo', { page: pagination.page, total: pagination.totalPages }) }}
          </span>
          <button
            type="button"
            class="inline-flex items-center gap-1 px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--color-bg-soft)]"
            :disabled="pagination.page >= pagination.totalPages"
            @click="goPage(pagination.page + 1)"
          >
            {{ t('problems.next') }}
            <ChevronRight :size="16" />
          </button>
        </nav>
      </template>
    </div>
  </div>
</template>
