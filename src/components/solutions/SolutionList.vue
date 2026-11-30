<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Lightbulb, Loader2, Plus, X } from '@lucide/vue'
import SolutionCard from './SolutionCard.vue'
import SolutionForm from './SolutionForm.vue'
import { useAuthStore } from '@/stores/auth'
import {
  acceptSolution, createSolution, fetchProblemSolutions, voteSolution,
  type Solution, type SolutionSort,
} from '@/api/solutions'
import type { Problem, ProblemLanguage } from '@/api/problems'
import { solutionErrorKey } from '@/utils/solutionErrors'

const props = defineProps<{ problem: Problem }>()
const emit = defineEmits<{ (event: 'changed'): void }>()

const { t } = useI18n()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const items = ref<Solution[]>([])
const pagination = ref({ page: 1, limit: 10, total: 0, totalPages: 1 })
const page = ref(1)
const sort = ref<SolutionSort>('latest')
const loading = ref(true)
const error = ref('')

const formOpen = ref(false)
const submitting = ref(false)
const formError = ref('')

const actionError = ref('')
const votingId = ref('')
const acceptingId = ref('')
const confirmAcceptId = ref('')

const total = computed(() => pagination.value.total)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchProblemSolutions(props.problem.id, {
      page: page.value, limit: 10, sort: sort.value,
    })
    items.value = result.items
    pagination.value = result.pagination
  } catch (err) {
    error.value = t(solutionErrorKey(err))
  } finally {
    loading.value = false
  }
}

function openForm() {
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  formError.value = ''
  formOpen.value = true
}

async function submit(payload: {
  title: string
  content: string
  steps: string[]
  language: ProblemLanguage
}) {
  submitting.value = true
  formError.value = ''
  try {
    await createSolution(props.problem.id, payload)
    formOpen.value = false
    page.value = 1
    await load()
    emit('changed')
  } catch (err) {
    formError.value = t(solutionErrorKey(err))
  } finally {
    submitting.value = false
  }
}

async function vote(solution: Solution, value: 1 | -1 | 0) {
  if (votingId.value) return
  votingId.value = solution.id
  actionError.value = ''
  try {
    const result = await voteSolution(solution.id, value)
    items.value = items.value.map((item) => (item.id === solution.id
      ? { ...item, stats: { ...item.stats, votes: result.score }, viewerVote: result.myVote }
      : item))
  } catch (err) {
    actionError.value = t(solutionErrorKey(err))
  } finally {
    votingId.value = ''
  }
}

async function accept(solution: Solution) {
  acceptingId.value = solution.id
  actionError.value = ''
  try {
    await acceptSolution(solution.id)
    confirmAcceptId.value = ''
    await load()
    emit('changed')
  } catch (err) {
    actionError.value = t(solutionErrorKey(err))
  } finally {
    acceptingId.value = ''
  }
}

function requestAccept(solution: Solution) {
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  confirmAcceptId.value = solution.id
}

function changeSort(next: SolutionSort) {
  if (sort.value === next) return
  sort.value = next
  page.value = 1
}

onMounted(load)
watch(() => props.problem.id, () => { page.value = 1; load() })
watch([page, sort], load)
</script>

<template>
  <section class="mt-8">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div class="flex items-center gap-2">
        <Lightbulb :size="18" class="text-[var(--color-text-soft)]" />
        <h2 class="text-lg font-semibold text-[var(--color-text)]">
          {{ t('solutions.sectionTitle') }}
          <span class="text-sm font-normal text-[var(--color-text-soft)]">({{ total }})</span>
        </h2>
      </div>
      <div class="flex items-center gap-2">
        <div class="inline-flex rounded-lg border border-[var(--color-border-soft)] p-0.5">
          <button
            type="button"
            class="px-3 py-1.5 text-xs rounded-md transition-colors"
            :class="sort === 'latest' ? 'bg-[var(--color-text)] text-white' : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'"
            @click="changeSort('latest')"
          >
            {{ t('solutions.sortLatest') }}
          </button>
          <button
            type="button"
            class="px-3 py-1.5 text-xs rounded-md transition-colors"
            :class="sort === 'votes' ? 'bg-[var(--color-text)] text-white' : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'"
            @click="changeSort('votes')"
          >
            {{ t('solutions.sortVotes') }}
          </button>
        </div>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)]"
          @click="openForm"
        >
          <Plus :size="15" />
          {{ t('solutions.submit') }}
        </button>
      </div>
    </div>

    <p v-if="actionError" class="mb-4 px-4 py-3 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
      {{ actionError }}
    </p>

    <div v-if="confirmAcceptId" class="mb-4 px-4 py-3 bg-emerald-50 border border-emerald-100 rounded-lg">
      <p class="text-sm text-emerald-800 mb-3">{{ t('solutions.acceptConfirm') }}</p>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
          :disabled="Boolean(acceptingId)"
          @click="accept(items.find((item) => item.id === confirmAcceptId)!)"
        >
          <Loader2 v-if="acceptingId" :size="15" class="animate-spin" />
          {{ acceptingId ? t('solutions.accepting') : t('actions.confirm') }}
        </button>
        <button
          type="button"
          class="px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-white"
          :disabled="Boolean(acceptingId)"
          @click="confirmAcceptId = ''"
        >
          {{ t('actions.cancel') }}
        </button>
      </div>
    </div>

    <div v-if="loading" class="space-y-3" aria-busy="true">
      <div v-for="index in 2" :key="index" class="h-40 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse"></div>
    </div>

    <div v-else-if="error" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-8 text-center">
      <p class="text-sm text-[var(--color-text-soft)] mb-3">{{ error }}</p>
      <button type="button" class="px-4 py-2 text-sm border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]" @click="load">
        {{ t('common.retry') }}
      </button>
    </div>

    <div v-else-if="!items.length" class="bg-white border border-dashed border-[var(--color-border)] rounded-xl p-10 text-center">
      <Lightbulb :size="26" class="mx-auto text-[var(--color-text-soft)] mb-3" />
      <p class="font-medium text-[var(--color-text)] mb-1">{{ t('solutions.empty') }}</p>
      <p class="text-sm text-[var(--color-text-soft)] mb-5">{{ t('solutions.emptyHint') }}</p>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)]"
        @click="openForm"
      >
        <Plus :size="15" />
        {{ t('solutions.submit') }}
      </button>
    </div>

    <div v-else class="space-y-3">
      <SolutionCard
        v-for="solution in items"
        :key="solution.id"
        :solution="solution"
        @vote="(value) => vote(solution, value)"
        @accept="requestAccept(solution)"
      />
    </div>

    <div v-if="pagination.totalPages > 1" class="flex items-center justify-between mt-5 text-sm text-[var(--color-text-soft)]">
      <span>{{ t('problems.pageInfo', { page: pagination.page, total: pagination.totalPages }) }}</span>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="px-3 py-1.5 border border-[var(--color-border-soft)] rounded-lg hover:border-[var(--color-border)] disabled:opacity-40"
          :disabled="page <= 1"
          @click="page -= 1"
        >
          {{ t('problems.previous') }}
        </button>
        <button
          type="button"
          class="px-3 py-1.5 border border-[var(--color-border-soft)] rounded-lg hover:border-[var(--color-border)] disabled:opacity-40"
          :disabled="page >= pagination.totalPages"
          @click="page += 1"
        >
          {{ t('problems.next') }}
        </button>
      </div>
    </div>

    <div
      v-if="formOpen"
      class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/30 px-4 py-8 sm:py-14"
      role="dialog"
      aria-modal="true"
      @click.self="formOpen = false"
    >
      <div class="w-full max-w-2xl">
        <div class="flex justify-end mb-2">
          <button
            type="button"
            class="p-2 rounded-full bg-white/90 text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
            :aria-label="t('actions.cancel')"
            @click="formOpen = false"
          >
            <X :size="18" />
          </button>
        </div>
        <SolutionForm
          mode="create"
          :submitting="submitting"
          :server-error="formError"
          @submit="submit"
          @cancel="formOpen = false"
        />
      </div>
    </div>
  </section>
</template>
