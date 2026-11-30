<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { CheckCircle2, Eye, EyeOff, Loader2 } from '@lucide/vue'
import TurnstileWidget from '@/components/common/TurnstileWidget.vue'
import { useAuthStore } from '@/stores/auth'
import { validateRegister, type RegisterField } from '@/utils/authValidation'
import { authErrorKey, safeRedirect, serverFieldErrors } from '@/utils/authErrors'
import type { RegisterResult } from '@/api/auth'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const form = reactive({
  email: '',
  username: '',
  password: '',
  confirmPassword: '',
})
const errors = reactive<Partial<Record<RegisterField, string>>>({})
const showPassword = ref(false)
const submitting = ref(false)
const error = ref('')
const success = ref<RegisterResult | null>(null)
const botToken = ref('')

const redirectTarget = computed(() => safeRedirect(route.query.redirect) ?? '/problems')
const loginTarget = computed(() => ({
  name: 'login',
  query: safeRedirect(route.query.redirect) ? { redirect: safeRedirect(route.query.redirect)! } : {},
}))

function clearErrors() {
  for (const key of Object.keys(errors) as RegisterField[]) delete errors[key]
}

async function submit() {
  if (submitting.value) return
  error.value = ''
  clearErrors()
  const validation = validateRegister(form)
  if (Object.keys(validation).length) {
    Object.assign(errors, validation)
    return
  }
  submitting.value = true
  try {
    success.value = await auth.signUp({
      email: form.email.trim(),
      username: form.username.trim(),
      password: form.password,
      ...(botToken.value ? { turnstileToken: botToken.value } : {}),
    })
  } catch (caught) {
    Object.assign(errors, serverFieldErrors(caught))
    error.value = t(authErrorKey(caught))
  } finally {
    submitting.value = false
  }
}

function continueToApp() {
  router.replace(redirectTarget.value)
}

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none transition-colors'
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-md mx-auto px-4 py-12 sm:py-20">
      <div class="text-center mb-8">
        <RouterLink to="/" class="inline-flex items-center gap-2.5 mb-6">
          <span class="w-8 h-8 bg-[var(--color-primary-600)] rounded-lg flex items-center justify-center text-white font-bold">
            S
          </span>
          <span class="font-semibold text-[var(--color-text)]">{{ t('app.name') }}</span>
        </RouterLink>
        <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--color-text)]">
          {{ t('auth.signUpTitle') }}
        </h1>
        <p class="mt-2 text-sm text-[var(--color-text-soft)]">{{ t('auth.signUpSubtitle') }}</p>
      </div>

      <div v-if="success" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 sm:p-8 text-center">
        <CheckCircle2 :size="32" class="mx-auto text-emerald-500 mb-3" />
        <h2 class="text-lg font-semibold text-[var(--color-text)] mb-1">{{ t('auth.registerSuccessTitle') }}</h2>
        <p class="text-sm text-[var(--color-text-soft)] mb-4">{{ t('auth.registerSuccessBody') }}</p>
        <p class="text-sm text-[var(--color-text-soft)] mb-6">
          {{ success.emailSent ? t('auth.verificationEmailSent') : t('auth.verificationEmailUnavailable') }}
        </p>
        <button
          type="button"
          class="w-full px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] transition-colors"
          @click="continueToApp"
        >
          {{ t('auth.continue') }}
        </button>
      </div>

      <div v-else class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 sm:p-8">
        <form class="space-y-5" novalidate @submit.prevent="submit">
          <div>
            <label for="register-email" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              {{ t('auth.email') }}
            </label>
            <input
              id="register-email"
              v-model="form.email"
              type="email"
              autocomplete="email"
              maxlength="254"
              :placeholder="t('auth.emailPlaceholder')"
              :class="[inputClass, errors.email ? 'border-red-300' : '']"
            />
            <p v-if="errors.email" class="mt-1 text-xs text-red-600">{{ t(errors.email) }}</p>
          </div>

          <div>
            <label for="register-username" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              {{ t('auth.username') }}
            </label>
            <input
              id="register-username"
              v-model="form.username"
              type="text"
              autocomplete="username"
              maxlength="32"
              :placeholder="t('auth.usernameHint')"
              :class="[inputClass, errors.username ? 'border-red-300' : '']"
            />
            <p v-if="errors.username" class="mt-1 text-xs text-red-600">{{ t(errors.username) }}</p>
          </div>

          <div>
            <label for="register-password" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              {{ t('auth.password') }}
            </label>
            <div class="relative">
              <input
                id="register-password"
                v-model="form.password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="new-password"
                maxlength="128"
                :placeholder="t('auth.passwordHint')"
                :class="[inputClass, 'pr-11', errors.password ? 'border-red-300' : '']"
              />
              <button
                type="button"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
                :aria-label="showPassword ? t('auth.hidePassword') : t('auth.showPassword')"
                @click="showPassword = !showPassword"
              >
                <EyeOff v-if="showPassword" :size="16" />
                <Eye v-else :size="16" />
              </button>
            </div>
            <p v-if="errors.password" class="mt-1 text-xs text-red-600">{{ t(errors.password) }}</p>
          </div>

          <div>
            <label for="register-confirm" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              {{ t('auth.confirmPassword') }}
            </label>
            <input
              id="register-confirm"
              v-model="form.confirmPassword"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="new-password"
              maxlength="128"
              :class="[inputClass, errors.confirmPassword ? 'border-red-300' : '']"
            />
            <p v-if="errors.confirmPassword" class="mt-1 text-xs text-red-600">{{ t(errors.confirmPassword) }}</p>
          </div>

          <p v-if="error" class="px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
            {{ error }}
          </p>

          <button
            type="submit"
            :disabled="submitting"
            class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Loader2 v-if="submitting" :size="16" class="animate-spin" />
            {{ submitting ? t('auth.signingUp') : t('auth.signUp') }}
          </button>
          <TurnstileWidget action="register" @token="botToken = $event ?? ''" />
        </form>
      </div>

      <p v-if="!success" class="text-center text-sm text-[var(--color-text-soft)] mt-6">
        {{ t('auth.hasAccount') }}
        <RouterLink :to="loginTarget" class="text-[var(--color-primary-600)] hover:underline font-medium">
          {{ t('auth.goSignIn') }}
        </RouterLink>
      </p>
      <p class="text-center mt-3">
        <RouterLink to="/" class="text-xs text-[var(--color-text-soft)] hover:text-[var(--color-text)]">
          {{ t('auth.backHome') }}
        </RouterLink>
      </p>
    </div>
  </div>
</template>
