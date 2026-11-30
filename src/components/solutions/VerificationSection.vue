<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Check, ExternalLink, Loader2, ShieldCheck, ShieldX } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import {
  createVerification, fetchVerifications, reviewVerification,
  type Solution, type VerificationRecord, type VerificationResult,
} from '@/api/solutions'
import { solutionErrorKey } from '@/utils/solutionErrors'
import { formatDate } from '@/utils/date'

const props = defineProps<{ solution: Solution }>()
const emit = defineEmits<{ (event: 'submitted'): void }>()

const { t, locale } = useI18n()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const items = ref<VerificationRecord[]>([])
const loading = ref(true)
const error = ref('')
const actionError = ref('')
const submitting = ref(false)
const reviewingId = ref('')

const form = reactive({
  result: 'passed' as VerificationResult,
  notes: '',
  process: '',
  environment: '',
  evidenceUrl: '',
})

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchVerifications(props.solution.id)
    items.value = result.items
  } catch (err) {
    error.value = t(solutionErrorKey(err))
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  if (submitting.value || form.notes.trim().length < 10) return
  submitting.value = true
  actionError.value = ''
  try {
    await createVerification(props.solution.id, {
      result: form.result,
      notes: form.notes.trim(),
      ...(form.process.trim() ? { process: form.process.trim() } : {}),
      ...(form.environment.trim() ? { environment: form.environment.trim() } : {}),
      ...(form.evidenceUrl.trim() ? { evidence_url: form.evidenceUrl.trim() } : {}),
    })
    form.result = 'passed'
    form.notes = ''
    form.process = ''
    form.environment = ''
    form.evidenceUrl = ''
    await load()
    emit('submitted')
  } catch (err) {
    actionError.value = t(solutionErrorKey(err))
  } finally {
    submitting.value = false
  }
}

async function review(record: VerificationRecord, action: 'confirm' | 'reject') {
  if (reviewingId.value) return
  reviewingId.value = record.id
  actionError.value = ''
  try {
    const result = await reviewVerification(record.id, action)
    items.value = items.value.map((item) => (item.id === record.id ? result.verification : item))
    emit('submitted')
  } catch (err) {
    actionError.value = t(solutionErrorKey(err))
  } finally {
    reviewingId.value = ''
  }
}

function resultClass(result: VerificationResult) {
  if (result === 'passed') return 'bg-emerald-50 text-emerald-700'
  if (result === 'failed') return 'bg-red-50 text-red-700'
  return 'bg-amber-50 text-amber-700'
}

function platformClass(status: VerificationRecord['platformStatus']) {
  if (status === 'confirmed') return 'bg-emerald-600 text-white'
  if (status === 'rejected') return 'bg-red-600 text-white'
  return 'bg-[var(--color-bg-soft)] text-[var(--color-text-soft)] border border-[var(--color-border-soft)]'
}

onMounted(load)
watch(() => props.solution.id, load)
</script>

<template>
  <section class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6">
    <div class="flex items-start justify-between gap-3 mb-1">
      <div class="flex items-center gap-2">
        <ShieldCheck :size="16" class="text-[var(--color-text-soft)]" />
        <h3 class="text-sm font-semibold text-[var(--color-text)]">
          {{ t('solutions.verificationTitle') }}
          <span class="font-normal text-[var(--color-text-soft)]">({{ items.length }})</span>
        </h3>
      </div>
    </div>
    <p class="text-xs text-[var(--color-text-soft)] mb-4">{{ t('solutions.verificationSubtitle') }}</p>

    <div v-if="loading" class="py-4 text-center text-sm text-[var(--color-text-soft)]">{{ t('common.loading') }}</div>
    <p v-else-if="error" class="py-3 text-sm text-red-600">{{ error }}</p>
    <p v-else-if="!items.length" class="py-3 text-sm text-[var(--color-text-soft)]">{{ t('solutions.verificationEmpty') }}</p>

    <ul v-else class="space-y-3 mb-5">
      <li v-for="record in items" :key="record.id" class="rounded-lg border border-[var(--color-border-soft)] p-3.5">
        <div class="flex flex-wrap items-center gap-2 mb-2">
          <span class="px-2 py-0.5 text-xs rounded-full font-medium" :class="resultClass(record.result)">
            {{ t(`solutions.result.${record.result}`) }}
          </span>
          <span class="px-2 py-0.5 text-xs rounded-full" :class="platformClass(record.platformStatus)">
            {{ t(`solutions.platformStatus.${record.platformStatus}`) }}
          </span>
          <span class="text-xs text-[var(--color-text-soft)]">
            {{ record.verifier.displayName }} · {{ formatDate(record.createdAt, locale) }}
          </span>
        </div>
        <p v-if="record.notes" class="text-sm text-[var(--color-text)] whitespace-pre-line break-words">{{ record.notes }}</p>
        <dl v-if="record.process || record.environment || record.evidenceUrl" class="mt-2 space-y-1 text-xs text-[var(--color-text-soft)]">
          <div v-if="record.process">
            <dt class="inline font-medium">{{ t('solutions.processLabel') }}：</dt>
            <dd class="inline whitespace-pre-line">{{ record.process }}</dd>
          </div>
          <div v-if="record.environment">
            <dt class="inline font-medium">{{ t('solutions.environmentLabel') }}：</dt>
            <dd class="inline">{{ record.environment }}</dd>
          </div>
          <div v-if="record.evidenceUrl">
            <dt class="inline font-medium">{{ t('solutions.evidenceLabel') }}：</dt>
            <dd class="inline">
              <a
                :href="record.evidenceUrl"
                target="_blank"
                rel="noopener noreferrer nofollow"
                class="inline-flex items-center gap-1 text-[var(--color-primary-700)] hover:underline break-all"
              >
                <ExternalLink :size="12" />
                {{ record.evidenceUrl }}
              </a>
            </dd>
          </div>
        </dl>
        <div v-if="record.canReview" class="flex items-center gap-2 mt-3">
          <button
            type="button"
            class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            :disabled="Boolean(reviewingId)"
            @click="review(record, 'confirm')"
          >
            <Check :size="13" />
            {{ t('solutions.confirm') }}
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-100 rounded-lg hover:bg-red-100 disabled:opacity-50"
            :disabled="Boolean(reviewingId)"
            @click="review(record, 'reject')"
          >
            <ShieldX :size="13" />
            {{ t('solutions.reject') }}
          </button>
        </div>
      </li>
    </ul>

    <p v-if="actionError" class="mb-4 px-3 py-2 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
      {{ actionError }}
    </p>

    <div v-if="!auth.isAuthenticated" class="pt-4 border-t border-[var(--color-border-soft)] text-sm text-[var(--color-text-soft)]">
      <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }" class="text-[var(--color-primary-700)] hover:underline">
        {{ t('solutions.goSignIn') }}
      </RouterLink>
      {{ t('solutions.verificationLoginHint') }}
    </div>
    <div v-else-if="props.solution.viewerVerificationId" class="pt-4 border-t border-[var(--color-border-soft)] text-sm text-[var(--color-text-soft)]">
      {{ t('solutions.verificationExists') }}
    </div>
    <div v-else-if="props.solution.canVerify" class="pt-4 border-t border-[var(--color-border-soft)]">
      <h4 class="text-sm font-semibold text-[var(--color-text)] mb-3">{{ t('solutions.verifyTitle') }}</h4>
      <div class="space-y-3">
        <div>
          <label class="block text-xs font-medium text-[var(--color-text)] mb-1">{{ t('solutions.resultLabel') }}</label>
          <select
            v-model="form.result"
            class="px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
          >
            <option value="passed">{{ t('solutions.result.passed') }}</option>
            <option value="failed">{{ t('solutions.result.failed') }}</option>
            <option value="partial">{{ t('solutions.result.partial') }}</option>
          </select>
        </div>
        <div>
          <label class="block text-xs font-medium text-[var(--color-text)] mb-1">{{ t('solutions.notesLabel') }}</label>
          <textarea
            v-model="form.notes"
            rows="3"
            maxlength="5000"
            class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
            :placeholder="t('solutions.notesPlaceholder')"
          ></textarea>
          <p class="text-xs text-[var(--color-text-soft)] mt-1">{{ t('solutions.notesHint') }}</p>
        </div>
        <div>
          <label class="block text-xs font-medium text-[var(--color-text)] mb-1">{{ t('solutions.processLabel') }}</label>
          <textarea
            v-model="form.process"
            rows="2"
            maxlength="5000"
            class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
            :placeholder="t('solutions.processPlaceholder')"
          ></textarea>
        </div>
        <div class="grid gap-3 sm:grid-cols-2">
          <div>
            <label class="block text-xs font-medium text-[var(--color-text)] mb-1">{{ t('solutions.environmentLabel') }}</label>
            <input
              v-model="form.environment"
              type="text"
              maxlength="1000"
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
              :placeholder="t('solutions.environmentPlaceholder')"
            />
          </div>
          <div>
            <label class="block text-xs font-medium text-[var(--color-text)] mb-1">{{ t('solutions.evidenceLabel') }}</label>
            <input
              v-model="form.evidenceUrl"
              type="url"
              maxlength="500"
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
              placeholder="https://"
            />
          </div>
        </div>
      </div>
      <div class="flex items-center justify-end mt-3">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50"
          :disabled="submitting || form.notes.trim().length < 10"
          @click="submit"
        >
          <Loader2 v-if="submitting" :size="15" class="animate-spin" />
          {{ submitting ? t('solutions.verificationSubmitting') : t('solutions.submitVerification') }}
        </button>
      </div>
    </div>
    <div v-else class="pt-4 border-t border-[var(--color-border-soft)] text-sm text-[var(--color-text-soft)]">
      {{ t('solutions.verificationIneligible') }}
    </div>
  </section>
</template>
