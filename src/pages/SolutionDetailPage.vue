<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  AlertCircle, ArrowDown, ArrowLeft, ArrowUp, Check, ListChecks, Loader2, Pencil, Trash2, X,
  Bookmark, Flag,
} from '@lucide/vue'
import SolutionForm from '@/components/solutions/SolutionForm.vue'
import SolutionComments from '@/components/solutions/SolutionComments.vue'
import VerificationSection from '@/components/solutions/VerificationSection.vue'
import ReportDialog from '@/components/common/ReportDialog.vue'
import SolutionAi from '@/components/ai/SolutionAi.vue'
import {
  acceptSolution, fetchSolution, removeSolution, updateSolution, voteSolution,
  type Solution, type SolutionProblemSummary,
} from '@/api/solutions'
import type { ProblemLanguage } from '@/api/problems'
import { toggleSolutionBookmark } from '@/api/community'
import { useAuthStore } from '@/stores/auth'
import { useSeo } from '@/composables/useSeo'
import { solutionErrorKey } from '@/utils/solutionErrors'
import { isDemoSolution } from '@/utils/demo'
import { formatDate } from '@/utils/date'

const { t, locale } = useI18n()
const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const solution = ref<Solution | null>(null)
const problem = ref<SolutionProblemSummary | null>(null)
const loading = ref(true)
const errorKind = ref<'' | 'not_found' | 'error'>('')
const actionError = ref('')
const busy = ref(false)
const editing = ref(false)
const submitError = ref('')
const saving = ref(false)
const confirmDelete = ref(false)
const bookmarked = ref(false)
const bookmarking = ref(false)
const reportOpen = ref(false)

const id = computed(() => String(route.params.id ?? ''))
const title = computed(() => solution.value?.title ?? solution.value?.body.slice(0, 60) ?? '')

useSeo(() => ({
  title: title.value || t('solutions.sectionTitle'),
  description: solution.value?.body.slice(0, 160) ?? t('app.description'),
  path: `/solutions/${id.value}`,
  type: 'article',
  noindex: Boolean(solution.value?.deletedAt),
}))

function requireLogin(): boolean {
  if (auth.isAuthenticated) return false
  router.push({ name: 'login', query: { redirect: route.fullPath } })
  return true
}

async function load() {
  loading.value = true
  errorKind.value = ''
  try {
    const result = await fetchSolution(id.value)
    solution.value = result.solution
    problem.value = result.problem
    bookmarked.value = result.solution.viewerBookmarked
  } catch (error) {
    errorKind.value = (error as { status?: number }).status === 404 ? 'not_found' : 'error'
  } finally {
    loading.value = false
  }
}

async function toggleBookmark() {
  if (!solution.value || bookmarking.value || requireLogin()) return
  bookmarking.value = true
  actionError.value = ''
  try {
    bookmarked.value = (await toggleSolutionBookmark(solution.value.id)).bookmarked
  } catch (error) {
    actionError.value = t(solutionErrorKey(error))
  } finally {
    bookmarking.value = false
  }
}

function openReport() {
  if (requireLogin()) return
  reportOpen.value = true
}

async function vote(value: 1 | -1 | 0) {
  if (!solution.value || requireLogin() || !solution.value.canVote || busy.value) return
  const next = solution.value.viewerVote === value ? 0 : value
  busy.value = true
  actionError.value = ''
  try {
    const result = await voteSolution(solution.value.id, next)
    solution.value = {
      ...solution.value,
      stats: { ...solution.value.stats, votes: result.score },
      viewerVote: result.myVote,
    }
  } catch (error) {
    actionError.value = t(solutionErrorKey(error))
  } finally {
    busy.value = false
  }
}

async function accept() {
  if (!solution.value || requireLogin() || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    const result = await acceptSolution(solution.value.id)
    solution.value = result.solution
    if (problem.value) problem.value.acceptedSolutionId = result.solution.id
  } catch (error) {
    actionError.value = t(solutionErrorKey(error))
  } finally {
    busy.value = false
  }
}

function openEdit() {
  submitError.value = ''
  editing.value = true
}

async function saveEdit(payload: {
  title: string
  content: string
  steps: string[]
  language: ProblemLanguage
}) {
  if (!solution.value || saving.value) return
  saving.value = true
  submitError.value = ''
  try {
    const result = await updateSolution(solution.value.id, {
      ...payload,
      expected_updated_at: solution.value.updatedAt,
    })
    solution.value = result.solution
    editing.value = false
  } catch (error) {
    submitError.value = t(solutionErrorKey(error))
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!solution.value || busy.value) return
  busy.value = true
  actionError.value = ''
  try {
    await removeSolution(solution.value.id)
    router.push({ name: 'problem-detail', params: { id: solution.value.problemId } })
  } catch (error) {
    actionError.value = t(solutionErrorKey(error))
    confirmDelete.value = false
  } finally {
    busy.value = false
  }
}

watch(id, load, { immediate: true })
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <RouterLink
        v-if="problem"
        :to="{ name: 'problem-detail', params: { id: problem.id } }"
        class="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] mb-6"
      >
        <ArrowLeft :size="16" />
        {{ t('solutions.backToProblem') }}
      </RouterLink>

      <div v-if="loading" class="space-y-4" aria-busy="true">
        <div class="h-10 w-2/3 bg-white border border-[var(--color-border-soft)] rounded-lg animate-pulse"></div>
        <div class="h-64 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <div v-else-if="errorKind" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-12 text-center">
        <AlertCircle :size="28" class="mx-auto text-[var(--color-text-soft)] mb-3" />
        <p class="font-medium text-[var(--color-text)] mb-1">
          {{ errorKind === 'not_found' ? t('solutions.notFoundTitle') : t('common.error') }}
        </p>
        <p class="text-sm text-[var(--color-text-soft)] mb-5">
          {{ errorKind === 'not_found' ? t('solutions.notFoundHint') : t('solutions.errors.generic') }}
        </p>
        <button
          v-if="errorKind === 'error'"
          type="button"
          class="px-4 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
          @click="load"
        >
          {{ t('common.retry') }}
        </button>
      </div>

      <template v-else-if="solution && problem">
        <header class="mb-6">
          <div class="flex flex-wrap items-center gap-2 mb-3">
            <span
              class="px-2 py-0.5 text-xs rounded-full"
              :class="{
                'bg-amber-50 text-amber-700': solution.status === 'proposed',
                'bg-blue-50 text-blue-700': solution.status === 'testing',
                'bg-emerald-50 text-emerald-700': solution.status === 'verified',
                'bg-red-50 text-red-700': solution.status === 'failed',
              }"
            >
              {{ t(`solution.status.${solution.status}`) }}
            </span>
            <span v-if="solution.accepted" class="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-emerald-600 text-white">
              <Check :size="12" />
              {{ t('solutions.accepted') }}
            </span>
            <span
              v-if="isDemoSolution(solution)"
              class="px-2 py-0.5 text-xs rounded-full border border-slate-200 bg-slate-50 text-slate-600"
            >
              {{ t('demo.solutionBadge') }}
            </span>
            <RouterLink
              :to="{ name: 'problem-detail', params: { id: problem.id } }"
              class="text-xs text-[var(--color-text-soft)] hover:text-[var(--color-text)] line-clamp-1"
            >
              {{ problem.title }}
            </RouterLink>
          </div>
          <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)] leading-tight break-words">
            {{ title }}
          </h1>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 text-sm text-[var(--color-text-soft)]">
            <RouterLink :to="`/users/${solution.author.username}`" class="hover:text-[var(--color-text)] hover:underline">
              {{ solution.author.displayName }}
            </RouterLink>
            <span>{{ t('solutions.createdAt', { date: formatDate(solution.createdAt, locale) }) }}</span>
            <span v-if="solution.updatedAt !== solution.createdAt">
              {{ t('solutions.updatedAt', { date: formatDate(solution.updatedAt, locale) }) }}
            </span>
          </div>
        </header>

        <div
          v-if="isDemoSolution(solution)"
          class="mb-4 px-4 py-3 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg"
        >
          {{ t('demo.solutionNotice') }}
        </div>

        <article class="bg-white border border-[var(--color-border-soft)] rounded-xl p-6 sm:p-8">
          <p class="text-[15px] leading-7 text-[var(--color-text)] whitespace-pre-line break-words">
            {{ solution.body }}
          </p>

          <div v-if="solution.steps.length" class="mt-6 pt-5 border-t border-[var(--color-border-soft)]">
            <h2 class="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-text)] mb-3">
              <ListChecks :size="15" />
              {{ t('solutions.stepsTitle') }}
            </h2>
            <ol class="space-y-2 list-decimal list-inside">
              <li v-for="(step, index) in solution.steps" :key="index" class="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words">
                {{ step }}
              </li>
            </ol>
          </div>
        </article>

        <div class="flex flex-wrap items-center justify-between gap-3 mt-4 px-1">
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border rounded-lg transition-colors"
              :class="solution.viewerVote === 1
                ? 'border-[var(--color-primary-600)] text-[var(--color-primary-700)] bg-white'
                : 'border-[var(--color-border-soft)] bg-white text-[var(--color-text-soft)] hover:border-[var(--color-border)]'"
              :disabled="!solution.canVote || busy"
              @click="vote(1)"
            >
              <ArrowUp :size="15" />
              {{ t('solutions.voteUp') }}
            </button>
            <span class="text-sm font-semibold tabular-nums">{{ solution.stats.votes }}</span>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border rounded-lg transition-colors"
              :class="solution.viewerVote === -1
                ? 'border-red-300 text-red-600 bg-white'
                : 'border-[var(--color-border-soft)] bg-white text-[var(--color-text-soft)] hover:border-[var(--color-border)]'"
              :disabled="!solution.canVote || busy"
              @click="vote(-1)"
            >
              <ArrowDown :size="15" />
              {{ t('solutions.voteDown') }}
            </button>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border rounded-lg disabled:opacity-50"
              :class="bookmarked ? 'border-[var(--color-primary-200)] text-[var(--color-primary-700)] bg-[var(--color-primary-50)]' : 'border-[var(--color-border-soft)] bg-white text-[var(--color-text-soft)]'"
              :disabled="bookmarking"
              @click="toggleBookmark"
            >
              <Bookmark :size="13" :fill="bookmarked ? 'currentColor' : 'none'" />
              {{ bookmarked ? t('solutions.bookmarked') : t('solutions.bookmark') }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-[var(--color-border-soft)] bg-white rounded-lg text-[var(--color-text-soft)]"
              @click="openReport"
            >
              <Flag :size="13" /> {{ t('solutions.report') }}
            </button>
          </div>

          <div class="flex items-center gap-2">
            <button
              v-if="solution.canAccept"
              type="button"
              class="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
              :disabled="busy"
              @click="accept"
            >
              <Check :size="15" />
              {{ t('solutions.accept') }}
            </button>
            <template v-if="solution.canManage">
              <button
                v-if="!solution.accepted && solution.status !== 'verified'"
                type="button"
                class="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-white"
                @click="openEdit"
              >
                <Pencil :size="15" />
                {{ t('solutions.edit') }}
              </button>
              <button
                v-if="!solution.accepted"
                type="button"
                class="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-red-600 border border-red-100 rounded-lg hover:bg-red-50"
                @click="confirmDelete = true"
              >
                <Trash2 :size="15" />
                {{ t('solutions.delete') }}
              </button>
            </template>
          </div>
        </div>

        <p v-if="actionError" class="mt-4 px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
          {{ actionError }}
        </p>

        <div v-if="confirmDelete" class="mt-4 px-4 py-3 bg-red-50 border border-red-100 rounded-lg">
          <p class="text-sm text-red-700 mb-3">{{ t('solutions.deleteConfirm') }}</p>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
              :disabled="busy"
              @click="remove"
            >
              <Loader2 v-if="busy" :size="15" class="animate-spin" />
              {{ busy ? t('solutions.deleting') : t('actions.confirm') }}
            </button>
            <button
              type="button"
              class="px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-white"
              :disabled="busy"
              @click="confirmDelete = false"
            >
              {{ t('actions.cancel') }}
            </button>
          </div>
        </div>

        <div class="mt-6 space-y-4">
          <SolutionAi :solution-id="solution.id" :original-language="solution.originalLanguage" />
          <VerificationSection :solution="solution" @submitted="load" />
          <SolutionComments :solution-id="solution.id" />
        </div>

        <div
          v-if="editing"
          class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 px-4 py-8 sm:py-14"
          role="dialog"
          aria-modal="true"
          @click.self="editing = false"
        >
          <div class="w-full max-w-2xl">
            <div class="flex justify-end mb-2">
              <button
                type="button"
                class="p-2 rounded-full bg-white/90 text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
                :aria-label="t('actions.cancel')"
                @click="editing = false"
              >
                <X :size="18" />
              </button>
            </div>
            <SolutionForm
              mode="edit"
              :initial="solution"
              :submitting="saving"
              :server-error="submitError"
              @submit="saveEdit"
              @cancel="editing = false"
            />
          </div>
        </div>
      </template>
    </div>
    <ReportDialog
      v-if="solution"
      :open="reportOpen"
      target-type="solution"
      :target-id="solution.id"
      @close="reportOpen = false"
    />
  </div>
</template>
