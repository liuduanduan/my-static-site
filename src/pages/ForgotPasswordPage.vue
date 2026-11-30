<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, Mail } from '@lucide/vue'
import { forgotPassword } from '@/api/auth'
import { fetchRuntimeConfig } from '@/api/meta'
import { useSeo } from '@/composables/useSeo'
import { turnstileToken } from '@/utils/turnstile'

const { t } = useI18n()
const email = ref('')
const submitting = ref(false)
const sent = ref(false)
const error = ref('')
const emailConfigured = ref<boolean | null>(null)

useSeo(() => ({ title: t('auth.forgotTitle'), noindex: true }))

onMounted(async () => {
  try {
    emailConfigured.value = (await fetchRuntimeConfig()).features.email
  } catch {
    emailConfigured.value = null
  }
})

async function submit() {
  if (submitting.value) return
  submitting.value = true
  error.value = ''
  try {
    await forgotPassword(email.value.trim(), turnstileToken())
    sent.value = true
  } catch {
    error.value = t('errors.generic')
  } finally {
    submitting.value = false
  }
}

const inputClass = 'w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none'
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-md mx-auto px-4 py-12 sm:py-20">
      <div class="text-center mb-8">
        <Mail :size="26" class="mx-auto text-[var(--color-primary-600)] mb-3" />
        <h1 class="text-2xl font-bold text-[var(--color-text)]">{{ t('auth.forgotTitle') }}</h1>
        <p class="mt-2 text-sm text-[var(--color-text-soft)]">{{ t('auth.forgotSubtitle') }}</p>
      </div>

      <p v-if="emailConfigured === false" class="mb-4 text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
        {{ t('auth.emailNotConfigured') }}
      </p>

      <div class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 sm:p-8">
        <p v-if="sent" class="text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
          {{ t('auth.forgotSent') }}
        </p>
        <form v-else class="space-y-4" @submit.prevent="submit">
          <div>
            <label for="forgot-email" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">{{ t('auth.email') }}</label>
            <input id="forgot-email" v-model="email" type="email" autocomplete="email" required :class="inputClass" />
          </div>
          <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
          <button type="submit" :disabled="submitting" class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg disabled:opacity-60">
            <Loader2 v-if="submitting" :size="14" class="animate-spin" />
            {{ t('auth.forgotSubmit') }}
          </button>
        </form>
        <RouterLink to="/login" class="mt-4 block text-center text-sm text-[var(--color-primary-600)] hover:underline">
          {{ t('auth.backToLogin') }}
        </RouterLink>
      </div>
    </div>
  </div>
</template>
