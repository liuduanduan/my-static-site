<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { AlertCircle, ArrowLeft, ShieldAlert } from '@lucide/vue'
import ProblemForm from '@/components/problems/ProblemForm.vue'
import {
  fetchProblem, fetchProblemMetadata, updateProblem,
  type Problem, type ProblemCategory, type ProblemLanguage, type ProblemStatus, type ProblemTag,
} from '@/api/problems'
import { ApiError } from '@/api/client'
import { errorKeyFor } from '@/utils/problemErrors'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const problem = ref<Problem | null>(null)
const categories = ref<ProblemCategory[]>([])
const tags = ref<ProblemTag[]>([])
const loading = ref(true)
const errorKind = ref<'' | 'not_found' | 'forbidden' | 'error'>('')
const submitting = ref(false)
const serverError = ref('')

const id = computed(() => String(route.params.id ?? ''))

async function load() {
  loading.value = true
  errorKind.value = ''
  try {
    const [detail, metadata] = await Promise.all([fetchProblem(id.value), fetchProblemMetadata()])
    problem.value = detail.problem
    categories.value = metadata.categories
    tags.value = metadata.tags
    if (!detail.problem.canManage) errorKind.value = 'forbidden'
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) errorKind.value = 'not_found'
    else if (error instanceof ApiError && error.status === 403) errorKind.value = 'forbidden'
    else errorKind.value = 'error'
  } finally {
    loading.value = false
  }
}

async function handleSubmit(payload: {
  title: string
  content: string
  category_id: string
  tags: string[]
  language: ProblemLanguage
  image_url?: string
  status?: ProblemStatus
}) {
  if (!problem.value || submitting.value) return
  submitting.value = true
  serverError.value = ''
  try {
    const result = await updateProblem(problem.value.id, {
      ...payload,
      expected_updated_at: problem.value.updatedAt,
    })
    router.push({ name: 'problem-detail', params: { id: result.problem.id } })
  } catch (error) {
    serverError.value = t(errorKeyFor(error))
  } finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <RouterLink
        :to="problem ? { name: 'problem-detail', params: { id: problem.id } } : { name: 'problems' }"
        class="inline-flex items-center gap-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] mb-6"
      >
        <ArrowLeft :size="16" />
        {{ t('actions.back') }}
      </RouterLink>

      <header class="mb-8">
        <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)]">
          {{ t('problems.editTitle') }}
        </h1>
        <p class="mt-2 text-[var(--color-text-soft)]">{{ t('problems.editSubtitle') }}</p>
      </header>

      <div v-if="loading" class="h-96 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse" aria-busy="true"></div>

      <div
        v-else-if="errorKind"
        class="bg-white border border-[var(--color-border-soft)] rounded-xl p-10 text-center"
      >
        <ShieldAlert v-if="errorKind === 'forbidden'" :size="28" class="mx-auto text-amber-500 mb-3" />
        <AlertCircle v-else :size="28" class="mx-auto text-[var(--color-text-soft)] mb-3" />
        <p class="font-medium text-[var(--color-text)] mb-1">
          {{ errorKind === 'forbidden' ? t('problems.forbiddenTitle')
            : errorKind === 'not_found' ? t('problems.notFoundTitle') : t('problems.loadFailed') }}
        </p>
        <p class="text-sm text-[var(--color-text-soft)] mb-5">
          {{ errorKind === 'forbidden' ? t('problems.forbiddenHint')
            : errorKind === 'not_found' ? t('problems.notFoundHint') : t('common.error') }}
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

      <div v-else-if="problem" class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-8">
        <ProblemForm
          mode="edit"
          :initial="problem"
          :categories="categories"
          :tags="tags"
          :submitting="submitting"
          :server-error="serverError"
          @submit="handleSubmit"
          @cancel="router.push({ name: 'problem-detail', params: { id: problem.id } })"
        />
      </div>
    </div>
  </div>
</template>
