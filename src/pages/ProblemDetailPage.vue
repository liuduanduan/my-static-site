<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  AlertCircle, ArrowLeft, Eye, Lightbulb, MessageSquare, ArrowUp,
  Pencil, Trash2, Loader2, Bookmark, Flag,
} from '@lucide/vue'
import StatusBadge from '@/components/problems/StatusBadge.vue'
import SolutionList from '@/components/solutions/SolutionList.vue'
import ProblemComments from '@/components/problems/ProblemComments.vue'
import ReportDialog from '@/components/common/ReportDialog.vue'
import AiSummary from '@/components/ai/AiSummary.vue'
import { fetchProblem, removeProblem, updateProblem, type Problem, type ProblemStatus } from '@/api/problems'
import { toggleProblemBookmark } from '@/api/community'
import { useAuthStore } from '@/stores/auth'
import { useSeo } from '@/composables/useSeo'
import { ApiError } from '@/api/client'
import { formatDate } from '@/utils/date'
import { isDemoProblem } from '@/utils/demo'

const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const problem = ref<Problem | null>(null)
const loading = ref(true)
const errorKind = ref<'' | 'not_found' | 'error'>('')
const statusDraft = ref<ProblemStatus>('open')
const saving = ref(false)
const actionError = ref('')
const confirmDelete = ref(false)
const deleting = ref(false)
const bookmarked = ref(false)
const bookmarking = ref(false)
const reportOpen = ref(false)

const id = computed(() => String(route.params.id ?? ''))

useSeo(() => ({
  title: problem.value?.title ?? t('problems.listTitle'),
  description: problem.value?.content.slice(0, 160) ?? t('app.description'),
  path: `/problems/${id.value}`,
  type: 'article',
  noindex: Boolean(problem.value?.deletedAt),
}))

function messageFor(error: unknown) {
  if (!(error instanceof ApiError)) return t('problems.errors.generic')
  switch (error.code) {
    case 'ACCEPTED_SOLUTION_REQUIRED':
    case 'ACCEPTED_SOLUTION_INVALID':
      return t('problems.errors.solvedRequiresAccepted')
    case 'VERIFICATION_REQUIRED':
      return t('problems.errors.verificationRequired')
    case 'INVALID_STATUS_TRANSITION':
      return t('problems.errors.invalidTransition')
    case 'VERSION_CONFLICT':
      return t('problems.errors.conflict')
    case 'FORBIDDEN':
      return t('problems.errors.forbidden')
    case 'PROBLEM_NOT_FOUND':
    case 'PROBLEM_DELETED':
      return t('problems.errors.notFound')
    default:
      return t('problems.errors.generic')
  }
}

async function load() {
  loading.value = true
  errorKind.value = ''
  try {
    const result = await fetchProblem(id.value)
    problem.value = result.problem
    statusDraft.value = result.problem.status
    bookmarked.value = result.problem.viewerBookmarked
  } catch (error) {
    errorKind.value = error instanceof ApiError && error.status === 404 ? 'not_found' : 'error'
  } finally {
    loading.value = false
  }
}

async function saveStatus() {
  if (!problem.value || saving.value || statusDraft.value === problem.value.status) return
  saving.value = true
  actionError.value = ''
  try {
    const result = await updateProblem(problem.value.id, {
      status: statusDraft.value,
      expected_updated_at: problem.value.updatedAt,
    })
    problem.value = result.problem
    statusDraft.value = result.problem.status
  } catch (error) {
    statusDraft.value = problem.value.status
    actionError.value = messageFor(error)
  } finally {
    saving.value = false
  }
}

async function handleDelete() {  if (!problem.value || deleting.value) return
  deleting.value = true
  actionError.value = ''
  try {
    await removeProblem(problem.value.id)
    router.push({ name: 'problems' })
  } catch (error) {
    actionError.value = messageFor(error)
    confirmDelete.value = false
  } finally {
    deleting.value = false
  }
}

async function toggleBookmark() {
  if (!problem.value || bookmarking.value) return
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  bookmarking.value = true
  actionError.value = ''
  try {
    const result = await toggleProblemBookmark(problem.value.id)
    bookmarked.value = result.bookmarked
    problem.value.stats.bookmarks = result.count
  } catch (error) {
    actionError.value = messageFor(error)
  } finally {
    bookmarking.value = false
  }
}

function openReport() {
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  reportOpen.value = true
}

watch(id, load, { immediate: true })
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <RouterLink
        to="/problems"
        class="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] mb-6"
      >
        <ArrowLeft :size="16" />
        {{ t('problems.backToList') }}
      </RouterLink>

      <div v-if="loading" class="space-y-4" aria-busy="true">
        <div class="h-10 w-2/3 bg-white border border-[var(--color-border-soft)] rounded-lg animate-pulse"></div>
        <div class="h-64 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
      </div>

      <div
        v-else-if="errorKind"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-12 text-center"
      >
        <AlertCircle :size="28" class="mx-auto text-[var(--color-text-soft)] mb-3" />
        <p class="font-medium text-[var(--color-text)] mb-1">
          {{ errorKind === 'not_found' ? t('problems.notFoundTitle') : t('problems.loadFailed') }}
        </p>
        <p class="text-sm text-[var(--color-text-soft)] mb-5">
          {{ errorKind === 'not_found' ? t('problems.notFoundHint') : t('common.error') }}
        </p>
        <div class="flex items-center justify-center gap-3">
          <button
            v-if="errorKind === 'error'"
            type="button"
            class="px-4 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
            @click="load"
          >
            {{ t('common.retry') }}
          </button>
          <RouterLink
            to="/problems"
            class="px-4 py-2 text-sm text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)]"
          >
            {{ t('problems.backToList') }}
          </RouterLink>
        </div>
      </div>

      <template v-else-if="problem">
        <div
          v-if="problem.deletedAt"
          class="mb-4 px-4 py-3 text-sm text-amber-800 bg-amber-50 border border-amber-100 rounded-lg"
        >
          {{ t('problems.deletedNotice') }}
        </div>

        <div
          v-if="isDemoProblem(problem)"
          class="mb-4 px-4 py-3 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg"
        >
          {{ t('demo.problemNotice') }}
        </div>

        <header class="mb-6">
          <div class="flex items-center gap-3 mb-3">
            <span
              v-if="isDemoProblem(problem)"
              class="px-2 py-0.5 text-xs rounded-full border border-amber-200 bg-amber-50 text-amber-700"
            >
              {{ t('demo.problemBadge') }}
            </span>
            <StatusBadge :status="problem.status" />
            <span v-if="problem.category" class="text-xs text-[var(--color-text-soft)]">
              {{ problem.category.nameTranslations[locale] ?? problem.category.name }}
            </span>
          </div>
          <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)] leading-tight">
            {{ problem.title }}
          </h1>
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 text-sm text-[var(--color-text-soft)]">
            <RouterLink :to="`/users/${problem.author.username}`" class="hover:text-[var(--color-text)] hover:underline">
              {{ problem.author.displayName }}
            </RouterLink>
            <span>{{ t('problems.createdAt', { date: formatDate(problem.createdAt, locale) }) }}</span>
            <span v-if="problem.updatedAt !== problem.createdAt">
              {{ t('problems.updatedAt', { date: formatDate(problem.updatedAt, locale) }) }}
            </span>
            <span>{{ t('problems.views', { count: problem.viewsCount }) }}</span>
          </div>
        </header>

        <article class="bg-white border border-[var(--color-border-soft)] rounded-xl p-6 sm:p-8">
          <p class="text-[15px] leading-7 text-[var(--color-text)] whitespace-pre-line break-words">
            {{ problem.content }}
          </p>

          <div v-if="problem.tags.length" class="flex flex-wrap gap-2 mt-6 pt-6 border-t border-[var(--color-border-soft)]">
            <RouterLink
              v-for="tag in problem.tags"
              :key="tag.id"
              :to="{ name: 'problems', query: { tag: tag.id } }"
              class="px-2.5 py-1 text-xs rounded-full border border-[var(--color-border-soft)] text-[var(--color-text-soft)] hover:border-[var(--color-border)] hover:text-[var(--color-text)]"
            >
              #{{ tag.name }}
            </RouterLink>
          </div>
        </article>

        <div class="flex flex-wrap items-center gap-5 mt-4 px-1 text-sm text-[var(--color-text-soft)]">
          <span class="inline-flex items-center gap-1.5"><Eye :size="15" />{{ problem.viewsCount }}</span>
          <span class="inline-flex items-center gap-1.5"><Lightbulb :size="15" />{{ t('problems.solutionCount', { count: problem.stats.solutions }) }}</span>
          <span class="inline-flex items-center gap-1.5"><MessageSquare :size="15" />{{ t('problems.commentCount', { count: problem.stats.comments }) }}</span>
          <span class="inline-flex items-center gap-1.5"><ArrowUp :size="15" />{{ t('problems.voteCount', { count: problem.stats.votes }) }}</span>
          <div class="ml-auto flex items-center gap-2">
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border rounded-md disabled:opacity-50"
              :class="bookmarked ? 'border-[var(--color-primary-200)] text-[var(--color-primary-700)] bg-[var(--color-primary-50)]' : 'border-[var(--color-border-soft)] hover:bg-white'"
              :disabled="bookmarking"
              @click="toggleBookmark"
            >
              <Bookmark :size="13" :fill="bookmarked ? 'currentColor' : 'none'" />
              {{ bookmarked ? t('problems.bookmarked') : t('problems.bookmark') }}
            </button>
            <button
              type="button"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border border-[var(--color-border-soft)] rounded-md hover:bg-white"
              @click="openReport"
            >
              <Flag :size="13" /> {{ t('problems.report') }}
            </button>
          </div>
        </div>

        <div class="mt-6">
          <AiSummary :problem-id="problem.id" :original-language="problem.originalLanguage" />
        </div>

        <p v-if="actionError" class="mt-5 px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
          {{ actionError }}
        </p>

        <SolutionList :problem="problem" @changed="load" />

        <div class="mt-6">
          <ProblemComments v-if="!problem.deletedAt" :problem-id="problem.id" />
        </div>

        <section
          v-if="problem.canManage && !problem.deletedAt"
          class="mt-8 bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6"
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="text-sm font-semibold text-[var(--color-text)]">{{ t('problems.statusSection') }}</h2>
            <div class="flex items-center gap-2">
              <RouterLink
                :to="{ name: 'problem-edit', params: { id: problem.id } }"
                class="inline-flex items-center gap-1.5 px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
              >
                <Pencil :size="15" />
                {{ t('problems.edit') }}
              </RouterLink>
              <button
                v-if="!confirmDelete"
                type="button"
                class="inline-flex items-center gap-1.5 px-3 py-2 text-sm text-red-600 border border-red-100 rounded-lg hover:bg-red-50"
                @click="confirmDelete = true"
              >
                <Trash2 :size="15" />
                {{ t('problems.delete') }}
              </button>
            </div>
          </div>

          <div v-if="confirmDelete" class="mt-4 px-4 py-3 bg-red-50 border border-red-100 rounded-lg">
            <p class="text-sm text-red-700 mb-3">{{ t('problems.deleteConfirm') }}</p>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                :disabled="deleting"
                @click="handleDelete"
              >
                <Loader2 v-if="deleting" :size="15" class="animate-spin" />
                {{ deleting ? t('problems.deleting') : t('actions.confirm') }}
              </button>
              <button
                type="button"
                class="px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-white"
                :disabled="deleting"
                @click="confirmDelete = false"
              >
                {{ t('actions.cancel') }}
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-3 mt-4">
            <select
              v-model="statusDraft"
              class="px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none"
            >
              <option value="open">{{ t('problem.status.open') }}</option>
              <option value="in_progress">{{ t('problem.status.in_progress') }}</option>
              <option value="solved">{{ t('problem.status.solved') }}</option>
              <option value="unresolved">{{ t('problem.status.unresolved') }}</option>
            </select>
            <button
              type="button"
              class="px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50 disabled:cursor-not-allowed"
              :disabled="saving || statusDraft === problem.status"
              @click="saveStatus"
            >
              {{ saving ? t('common.loading') : t('problems.statusUpdate') }}
            </button>
          </div>
        </section>
      </template>
    </div>
    <ReportDialog
      v-if="problem"
      :open="reportOpen"
      target-type="problem"
      :target-id="problem.id"
      @close="reportOpen = false"
    />
  </div>
</template>
