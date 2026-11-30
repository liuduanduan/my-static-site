<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Lock } from '@lucide/vue'
import ProblemForm from '@/components/problems/ProblemForm.vue'
import AiAssistant from '@/components/ai/AiAssistant.vue'
import {
  createProblem, fetchProblemMetadata,
  type ProblemCategory, type ProblemLanguage, type ProblemTag,
} from '@/api/problems'
import { useAuthStore } from '@/stores/auth'
import { errorKeyFor } from '@/utils/problemErrors'

const { t } = useI18n()
const router = useRouter()
const auth = useAuthStore()

const categories = ref<ProblemCategory[]>([])
const tags = ref<ProblemTag[]>([])
const submitting = ref(false)
const serverError = ref('')
const ready = ref(false)
const draft = ref<{ title: string; content: string; language: ProblemLanguage }>({
  title: '',
  content: '',
  language: 'zh-CN',
})

onMounted(async () => {
  await auth.ensureLoaded()
  ready.value = true
  if (!auth.isAuthenticated) return
  try {
    const metadata = await fetchProblemMetadata()
    categories.value = metadata.categories
    tags.value = metadata.tags
  } catch {
    serverError.value = t('problems.errors.generic')
  }
})

async function handleSubmit(payload: {
  title: string
  content: string
  category_id: string
  tags: string[]
  language: ProblemLanguage
  image_url?: string
}) {
  if (submitting.value) return
  submitting.value = true
  serverError.value = ''
  try {
    const result = await createProblem(payload)
    router.push({ name: 'problem-detail', params: { id: result.problem.id } })
  } catch (error) {
    serverError.value = t(errorKeyFor(error))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="mb-8">
        <h1 class="text-3xl sm:text-4xl font-bold tracking-tight text-[var(--color-text)]">
          {{ t('problems.createTitle') }}
        </h1>
        <p class="mt-2 text-[var(--color-text-soft)]">{{ t('problems.createSubtitle') }}</p>
      </header>

      <div v-if="!ready" class="h-96 bg-white border border-[var(--color-border-soft)] rounded-xl animate-pulse" aria-busy="true"></div>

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

      <div v-else class="grid lg:grid-cols-3 gap-6 items-start">
        <div class="lg:col-span-2 bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-8">
          <ProblemForm
            mode="create"
            :categories="categories"
            :tags="tags"
            :submitting="submitting"
            :server-error="serverError"
            @submit="handleSubmit"
            @cancel="router.push({ name: 'problems' })"
            @draft-change="draft = $event"
          />
        </div>
        <AiAssistant
          :title="draft.title"
          :content="draft.content"
          :language="draft.language"
          class="lg:sticky lg:top-20"
        />
      </div>
    </div>
  </div>
</template>
