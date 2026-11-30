<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Eye, EyeOff, Loader2 } from '@lucide/vue'
import TurnstileWidget from '@/components/common/TurnstileWidget.vue'
import { useAuthStore } from '@/stores/auth'
import { validateLogin } from '@/utils/authValidation'
import { authErrorKey, safeRedirect } from '@/utils/authErrors'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const identifier = ref('')
const password = ref('')
const showPassword = ref(false)
const submitting = ref(false)
const error = ref('')
const formError = ref('')
const botToken = ref('')

const redirectTarget = computed(() => safeRedirect(route.query.redirect))
const registerTarget = computed(() => ({
  name: 'register',
  query: redirectTarget.value ? { redirect: redirectTarget.value } : {},
}))

async function submit() {
  if (submitting.value) return
  error.value = ''
  formError.value = ''
  const validationKey = validateLogin({ identifier: identifier.value, password: password.value })
  if (validationKey) {
    formError.value = t(validationKey)
    return
  }
  submitting.value = true
  try {
    await auth.signIn({
      identifier: identifier.value.trim(),
      password: password.value,
      ...(botToken.value ? { turnstileToken: botToken.value } : {}),
    })
    await router.replace(redirectTarget.value ?? '/')
  } catch (caught) {
    error.value = t(authErrorKey(caught))
  } finally {
    submitting.value = false
  }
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
          {{ t('auth.signInTitle') }}
        </h1>
        <p class="mt-2 text-sm text-[var(--color-text-soft)]">{{ t('auth.signInSubtitle') }}</p>
      </div>

      <div v-if="redirectTarget" class="mb-4 px-4 py-3 text-sm text-[var(--color-primary-700)] bg-[var(--color-primary-50)] border border-[var(--color-primary-100)] rounded-lg">
        {{ t('auth.loginRequiredHint') }}
      </div>

      <div class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 sm:p-8">
        <form class="space-y-5" novalidate @submit.prevent="submit">
          <div>
            <label for="login-identifier" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              {{ t('auth.identifier') }}
            </label>
            <input
              id="login-identifier"
              v-model="identifier"
              type="text"
              autocomplete="username"
              maxlength="254"
              :placeholder="t('auth.identifierPlaceholder')"
              :class="inputClass"
            />
          </div>

          <div>
            <label for="login-password" class="block text-sm font-medium text-[var(--color-text)] mb-1.5">
              {{ t('auth.password') }}
            </label>
            <div class="relative">
              <input
                id="login-password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                maxlength="128"
                :class="[inputClass, 'pr-11']"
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
          </div>

          <p v-if="formError" class="text-sm text-red-600" role="alert">{{ formError }}</p>
          <p v-if="error" class="px-3.5 py-2.5 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
            {{ error }}
          </p>

          <button
            type="submit"
            :disabled="submitting"
            class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <Loader2 v-if="submitting" :size="16" class="animate-spin" />
            {{ submitting ? t('auth.signingIn') : t('auth.signIn') }}
          </button>
          <TurnstileWidget @token="botToken = $event ?? ''" />
          <RouterLink to="/forgot-password" class="block text-center text-xs text-[var(--color-text-soft)] hover:text-[var(--color-primary-600)]">
            {{ t('auth.forgotPassword') }}
          </RouterLink>
        </form>
      </div>

      <p class="text-center text-sm text-[var(--color-text-soft)] mt-6">
        {{ t('auth.noAccount') }}
        <RouterLink :to="registerTarget" class="text-[var(--color-primary-600)] hover:underline font-medium">
          {{ t('auth.goRegister') }}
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
