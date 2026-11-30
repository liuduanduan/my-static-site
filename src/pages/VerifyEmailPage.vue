<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Loader2, MailCheck, MailWarning } from '@lucide/vue'
import { resendVerification, verifyEmail } from '@/api/auth'
import { useSeo } from '@/composables/useSeo'
import { turnstileToken } from '@/utils/turnstile'

const { t } = useI18n()
const route = useRoute()
const state = ref<'loading' | 'success' | 'failed' | 'manual'>('loading')
const email = ref('')
const resending = ref(false)
const resent = ref(false)
const error = ref('')

useSeo(() => ({ title: t('auth.verifyTitle'), noindex: true }))

onMounted(async () => {
  const token = typeof route.query.token === 'string' ? route.query.token : ''
  if (!token) {
    state.value = 'manual'
    return
  }
  try {
    await verifyEmail(token)
    state.value = 'success'
  } catch {
    state.value = 'failed'
  }
})

async function resend() {
  if (resending.value) return
  resending.value = true
  error.value = ''
  try {
    await resendVerification(email.value.trim(), turnstileToken())
    resent.value = true
  } catch {
    error.value = t('errors.generic')
  } finally {
    resending.value = false
  }
}

const inputClass = 'w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none'
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-md mx-auto px-4 py-12 sm:py-20">
      <div class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 sm:p-8 text-center">
        <Loader2 v-if="state === 'loading'" :size="26" class="animate-spin mx-auto text-[var(--color-primary-600)] mb-3" />
        <MailCheck v-else-if="state === 'success'" :size="26" class="mx-auto text-green-600 mb-3" />
        <MailWarning v-else :size="26" class="mx-auto text-amber-600 mb-3" />

        <h1 class="text-xl font-bold text-[var(--color-text)]">
          {{ state === 'success' ? t('auth.verifySuccess') : state === 'failed' ? t('auth.verifyFailed') : t('auth.verifyTitle') }}
        </h1>
        <p class="mt-2 text-sm text-[var(--color-text-soft)]">{{ t('auth.verifySubtitle') }}</p>

        <template v-if="state === 'failed' || state === 'manual'">
          <div class="mt-5 space-y-3 text-left">
            <p v-if="resent" class="text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">{{ t('auth.resendSuccess') }}</p>
            <template v-else>
              <input v-model="email" type="email" :placeholder="t('auth.email')" :class="inputClass" />
              <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
              <button type="button" :disabled="resending" class="w-full px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg disabled:opacity-60" @click="resend">
                {{ resending ? t('common.loading') : t('auth.resendSubmit') }}
              </button>
            </template>
          </div>
        </template>

        <RouterLink to="/login" class="mt-5 inline-block text-sm text-[var(--color-primary-600)] hover:underline">
          {{ t('auth.backToLogin') }}
        </RouterLink>
      </div>
    </div>
  </div>
</template>
