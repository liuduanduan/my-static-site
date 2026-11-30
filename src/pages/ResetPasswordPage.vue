<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Loader2, KeyRound } from '@lucide/vue'
import { resetPassword } from '@/api/auth'
import { useSeo } from '@/composables/useSeo'

const { t } = useI18n()
const route = useRoute()
const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''))
const password = ref('')
const confirm = ref('')
const submitting = ref(false)
const done = ref(false)
const error = ref('')

useSeo(() => ({ title: t('auth.resetTitle'), noindex: true }))

async function submit() {
  if (submitting.value) return
  error.value = ''
  if (password.value !== confirm.value) {
    error.value = t('auth.validation.passwordMismatch')
    return
  }
  submitting.value = true
  try {
    await resetPassword(token.value, password.value)
    done.value = true
  } catch {
    error.value = t('auth.resetInvalid')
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
        <KeyRound :size="26" class="mx-auto text-[var(--color-primary-600)] mb-3" />
        <h1 class="text-2xl font-bold text-[var(--color-text)]">{{ t('auth.resetTitle') }}</h1>
        <p class="mt-2 text-sm text-[var(--color-text-soft)]">{{ t('auth.resetSubtitle') }}</p>
      </div>

      <div class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 sm:p-8">
        <p v-if="!token" class="text-sm text-red-600">{{ t('auth.resetInvalid') }}</p>
        <p v-else-if="done" class="text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">
          {{ t('auth.resetSuccess') }}
        </p>
        <form v-else class="space-y-4" @submit.prevent="submit">
          <input v-model="password" type="password" autocomplete="new-password" :placeholder="t('auth.newPassword')" :class="inputClass" />
          <input v-model="confirm" type="password" autocomplete="new-password" :placeholder="t('auth.confirmNewPassword')" :class="inputClass" />
          <p v-if="error" class="text-sm text-red-600">{{ error }}</p>
          <button type="submit" :disabled="submitting" class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg disabled:opacity-60">
            <Loader2 v-if="submitting" :size="14" class="animate-spin" />
            {{ t('auth.resetSubmit') }}
          </button>
        </form>
        <RouterLink to="/login" class="mt-4 block text-center text-sm text-[var(--color-primary-600)] hover:underline">
          {{ t('auth.backToLogin') }}
        </RouterLink>
      </div>
    </div>
  </div>
</template>
