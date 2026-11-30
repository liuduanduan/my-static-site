<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, X } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import { createReport, type ReportReason, type ReportTargetType } from '@/api/community'
import { ApiError } from '@/api/client'

const props = defineProps<{
  open: boolean
  targetType: ReportTargetType
  targetId: string
}>()
const emit = defineEmits<{ close: [] }>()

const { t } = useI18n()
const auth = useAuthStore()
const reason = ref<ReportReason>('spam')
const details = ref('')
const submitting = ref(false)
const error = ref('')
const success = ref(false)

const reasons: ReportReason[] = ['spam', 'abuse', 'misinformation', 'off_topic', 'other']

watch(() => props.open, (open) => {
  if (open) {
    reason.value = 'spam'
    details.value = ''
    error.value = ''
    success.value = false
  }
})

async function submit() {
  if (submitting.value) return
  submitting.value = true
  error.value = ''
  try {
    await createReport({
      target_type: props.targetType,
      target_id: props.targetId,
      reason: reason.value,
      details: details.value.trim() || undefined,
    })
    success.value = true
  } catch (caught) {
    if (caught instanceof ApiError && caught.code === 'REPORT_EXISTS') {
      error.value = t('reports.alreadyReported')
    } else {
      error.value = t('reports.error')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
    role="dialog"
    aria-modal="true"
    :aria-label="t('reports.title')"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-md bg-white rounded-2xl p-6 shadow-xl">
      <div class="flex items-start justify-between gap-4 mb-4">
        <div>
          <h2 class="text-lg font-semibold text-[var(--color-text)]">{{ t('reports.title') }}</h2>
          <p class="mt-1 text-sm text-[var(--color-text-soft)]">{{ t('reports.subtitle') }}</p>
        </div>
        <button type="button" class="p-1.5 rounded-md hover:bg-[var(--color-bg-soft)]" :aria-label="t('common.close')" @click="emit('close')">
          <X :size="18" />
        </button>
      </div>

      <p v-if="!auth.isAuthenticated" class="text-sm text-[var(--color-text-soft)]">
        {{ t('reports.loginRequired') }}
      </p>

      <template v-else>
        <div v-if="success" class="space-y-4">
          <p class="text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
            {{ t('reports.success') }}
          </p>
          <button type="button" class="w-full px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg" @click="emit('close')">
            {{ t('common.close') }}
          </button>
        </div>

        <form v-else class="space-y-4" @submit.prevent="submit">
          <div>
            <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="report-reason">
              {{ t('reports.reason') }}
            </label>
            <select id="report-reason" v-model="reason" class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg">
              <option v-for="item in reasons" :key="item" :value="item">{{ t(`reports.reasons.${item}`) }}</option>
            </select>
          </div>
          <div>
            <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="report-details">
              {{ t('reports.details') }}
            </label>
            <textarea
              id="report-details"
              v-model="details"
              rows="3"
              maxlength="2000"
              :placeholder="t('reports.detailsPlaceholder')"
              class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none"
            ></textarea>
          </div>
          <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
          <div class="flex justify-end gap-2">
            <button type="button" class="px-4 py-2 text-sm text-[var(--color-text-soft)] rounded-lg hover:bg-[var(--color-bg-soft)]" @click="emit('close')">
              {{ t('common.cancel') }}
            </button>
            <button
              type="submit"
              :disabled="submitting"
              class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg disabled:opacity-60"
            >
              <Loader2 v-if="submitting" :size="14" class="animate-spin" />
              {{ submitting ? t('reports.submitting') : t('reports.submit') }}
            </button>
          </div>
        </form>
      </template>
    </div>
  </div>
</template>
