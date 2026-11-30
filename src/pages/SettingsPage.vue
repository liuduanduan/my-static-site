<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Loader2, Trash2, CheckCircle2 } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import {
  cancelAccountDeletion, changeMyPassword, fetchAccountSecurity, fetchMyProfile,
  requestAccountDeletion, updateMyProfile, type AccountSecurity, type ProfileVisibility,
} from '@/api/users'
import { fetchSessions, resendVerification, revokeSession, type AuthSession } from '@/api/auth'
import UserAvatar from '@/components/common/UserAvatar.vue'
import { ApiError } from '@/api/client'
import { SUPPORTED_LOCALES, LOCALE_LABELS, type SupportedLocale } from '@/i18n'
import { formatDate } from '@/utils/date'
import { turnstileToken } from '@/utils/turnstile'
import { useSeo } from '@/composables/useSeo'

const { t, locale } = useI18n()
const auth = useAuthStore()

type Tab = 'profile' | 'security' | 'sessions' | 'danger'
const tab = ref<Tab>('profile')
const loading = ref(true)
const notice = ref('')
const error = ref('')

const profileForm = reactive({
  displayName: '',
  username: '',
  bio: '',
  location: '',
  locale: 'zh-CN' as SupportedLocale,
  visibility: {
    bio: true, location: true, contributions: true, problems: true, solutions: true,
  } as ProfileVisibility,
})
const savingProfile = ref(false)

const passwordForm = reactive({ current: '', next: '', confirm: '' })
const savingPassword = ref(false)
const passwordNotice = ref('')
const passwordError = ref('')

const security = ref<AccountSecurity | null>(null)
const sessions = ref<AuthSession[]>([])
const sessionsLoading = ref(false)
const resending = ref(false)

const deletionForm = reactive({ password: '', reason: '' })
const requestingDeletion = ref(false)
const deletionError = ref('')

useSeo(() => ({ title: t('settings.title'), noindex: true }))

function errorMessage(caught: unknown) {
  if (caught instanceof ApiError) {
    switch (caught.code) {
      case 'USERNAME_TAKEN': return t('errors.usernameTaken')
      case 'INVALID_PASSWORD': return t('errors.invalidPassword')
      case 'DELETION_ALREADY_REQUESTED': return t('settings.danger.alreadyPending')
      case 'RATE_LIMITED': return t('errors.rateLimited')
      case 'TURNSTILE_FAILED': return t('errors.antiBot')
      default: return caught.status === 403 ? t('errors.forbidden') : t('errors.generic')
    }
  }
  return t('errors.generic')
}

async function load() {
  loading.value = true
  try {
    const [profile, securityResult] = await Promise.all([
      fetchMyProfile(),
      fetchAccountSecurity(),
    ])
    const data = profile.profile
    profileForm.displayName = data.displayName
    profileForm.username = data.username
    profileForm.bio = data.bio ?? ''
    profileForm.location = data.location ?? ''
    profileForm.locale = (data.locale as SupportedLocale) ?? 'zh-CN'
    profileForm.visibility = { ...data.visibility }
    security.value = securityResult
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    loading.value = false
  }
}

async function saveProfile() {
  if (savingProfile.value) return
  savingProfile.value = true
  notice.value = ''
  error.value = ''
  try {
    const result = await updateMyProfile({
      display_name: profileForm.displayName.trim(),
      username: profileForm.username.trim(),
      bio: profileForm.bio.trim(),
      location: profileForm.location.trim(),
      locale: profileForm.locale,
      visibility: profileForm.visibility,
    })
    if (auth.user) {
      auth.setUser({
        ...auth.user,
        username: result.user.username,
        displayName: result.user.displayName,
        bio: result.user.bio,
        location: result.user.location,
        locale: result.user.locale,
      })
    }
    notice.value = t('settings.profile.saved')
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    savingProfile.value = false
  }
}

async function savePassword() {
  if (savingPassword.value) return
  passwordNotice.value = ''
  passwordError.value = ''
  if (passwordForm.next !== passwordForm.confirm) {
    passwordError.value = t('auth.validation.passwordMismatch')
    return
  }
  savingPassword.value = true
  try {
    await changeMyPassword({ current_password: passwordForm.current, new_password: passwordForm.next })
    passwordForm.current = ''
    passwordForm.next = ''
    passwordForm.confirm = ''
    passwordNotice.value = t('settings.security.passwordChanged')
  } catch (caught) {
    passwordError.value = errorMessage(caught)
  } finally {
    savingPassword.value = false
  }
}

async function resendEmail() {
  if (!security.value || resending.value) return
  resending.value = true
  error.value = ''
  try {
    await resendVerification(security.value.email, turnstileToken())
    notice.value = t('settings.security.resendSent')
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    resending.value = false
  }
}

async function loadSessions() {
  sessionsLoading.value = true
  try {
    sessions.value = (await fetchSessions()).sessions
  } catch (caught) {
    error.value = errorMessage(caught)
  } finally {
    sessionsLoading.value = false
  }
}

async function revoke(id: string) {
  try {
    await revokeSession(id)
    sessions.value = sessions.value.filter((session) => session.id !== id)
  } catch (caught) {
    error.value = errorMessage(caught)
  }
}

async function requestDeletion() {
  if (requestingDeletion.value) return
  requestingDeletion.value = true
  deletionError.value = ''
  try {
    await requestAccountDeletion({
      password: deletionForm.password,
      ...(deletionForm.reason.trim() ? { reason: deletionForm.reason.trim() } : {}),
      ...(turnstileToken() ? { turnstileToken: turnstileToken() } : {}),
    })
    deletionForm.password = ''
    deletionForm.reason = ''
    await load()
  } catch (caught) {
    deletionError.value = errorMessage(caught)
  } finally {
    requestingDeletion.value = false
  }
}

async function cancelDeletion() {
  try {
    await cancelAccountDeletion()
    await load()
  } catch (caught) {
    deletionError.value = errorMessage(caught)
  }
}

onMounted(async () => {
  await load()
  await loadSessions()
})

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none'
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="mb-6">
        <h1 class="text-3xl font-bold tracking-tight text-[var(--color-text)]">{{ t('settings.title') }}</h1>
        <p class="mt-1.5 text-sm text-[var(--color-text-soft)]">{{ t('settings.subtitle') }}</p>
      </header>

      <div v-if="loading" class="h-64 bg-white border border-[var(--color-border-soft)] rounded-2xl animate-pulse" aria-busy="true"></div>

      <template v-else>
        <div class="flex flex-wrap gap-1 mb-4" role="tablist">
          <button
            v-for="item in (['profile', 'security', 'sessions', 'danger'] as Tab[])"
            :key="item"
            type="button"
            role="tab"
            :aria-selected="tab === item"
            class="px-3.5 py-1.5 text-sm rounded-lg transition-colors"
            :class="tab === item ? 'bg-white text-[var(--color-text)] shadow-sm border border-[var(--color-border-soft)]' : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'"
            @click="tab = item"
          >
            {{ t(`settings.tabs.${item}`) }}
          </button>
        </div>

        <p v-if="notice" class="mb-4 text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">{{ notice }}</p>
        <p v-if="error" class="mb-4 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{{ error }}</p>

        <!-- 个人资料 -->
        <section v-if="tab === 'profile'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 space-y-5">
          <div class="flex items-center gap-4">
            <UserAvatar
              :src="auth.user?.avatarUrl"
              :name="auth.user?.displayName ?? ''"
              class="w-16 h-16 text-xl"
            />
          </div>

          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="settings-display">{{ t('settings.profile.displayName') }}</label>
              <input id="settings-display" v-model="profileForm.displayName" maxlength="80" :class="inputClass" />
            </div>
            <div>
              <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="settings-username">{{ t('settings.profile.username') }}</label>
              <input id="settings-username" v-model="profileForm.username" maxlength="32" :class="inputClass" />
              <p class="mt-1 text-xs text-[var(--color-text-soft)]">{{ t('settings.profile.usernameHint') }}</p>
            </div>
          </div>

          <div>
            <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="settings-bio">{{ t('settings.profile.bio') }}</label>
            <textarea id="settings-bio" v-model="profileForm.bio" rows="3" maxlength="500" :class="inputClass"></textarea>
          </div>

          <div class="grid sm:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="settings-location">{{ t('settings.profile.location') }}</label>
              <input id="settings-location" v-model="profileForm.location" maxlength="80" :class="inputClass" />
            </div>
            <div>
              <label class="block text-sm font-medium text-[var(--color-text)] mb-1.5" for="settings-locale">{{ t('settings.profile.locale') }}</label>
              <select id="settings-locale" v-model="profileForm.locale" :class="inputClass">
                <option v-for="item in SUPPORTED_LOCALES" :key="item" :value="item">{{ LOCALE_LABELS[item] }}</option>
              </select>
            </div>
          </div>

          <fieldset>
            <legend class="text-sm font-medium text-[var(--color-text)] mb-2">{{ t('settings.profile.visibility') }}</legend>
            <div class="grid sm:grid-cols-2 gap-2">
              <label
                v-for="key in (['bio', 'location', 'contributions', 'problems', 'solutions'] as (keyof ProfileVisibility)[])"
                :key="key"
                class="flex items-center gap-2 text-sm text-[var(--color-text-soft)]"
              >
                <input v-model="profileForm.visibility[key]" type="checkbox" class="rounded border-[var(--color-border)]" />
                {{ t(`settings.profile.visibility.${key}`) }}
              </label>
            </div>
          </fieldset>

          <button
            type="button"
            :disabled="savingProfile"
            class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg disabled:opacity-60"
            @click="saveProfile"
          >
            <Loader2 v-if="savingProfile" :size="14" class="animate-spin" />
            {{ t('common.save') }}
          </button>
        </section>

        <!-- 账户安全 -->
        <section v-else-if="tab === 'security'" class="space-y-5">
          <div class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6">
            <h2 class="text-sm font-semibold text-[var(--color-text)] mb-3">{{ t('settings.security.email') }}</h2>
            <div class="flex flex-wrap items-center gap-3 text-sm">
              <span class="text-[var(--color-text)]">{{ security?.email }}</span>
              <span v-if="security?.emailVerifiedAt" class="inline-flex items-center gap-1 text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded-full">
                <CheckCircle2 :size="12" /> {{ t('settings.security.emailVerified') }}
              </span>
              <span v-else class="inline-flex items-center gap-2 text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                {{ t('settings.security.emailUnverified') }}
                <button type="button" class="underline disabled:opacity-50" :disabled="resending" @click="resendEmail">
                  {{ resending ? t('common.loading') : t('settings.security.resend') }}
                </button>
              </span>
            </div>
          </div>

          <form class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6 space-y-4" @submit.prevent="savePassword">
            <h2 class="text-sm font-semibold text-[var(--color-text)]">{{ t('settings.security.changePassword') }}</h2>
            <div class="grid sm:grid-cols-3 gap-4">
              <input v-model="passwordForm.current" type="password" autocomplete="current-password" :placeholder="t('settings.security.currentPassword')" :class="inputClass" />
              <input v-model="passwordForm.next" type="password" autocomplete="new-password" :placeholder="t('settings.security.newPassword')" :class="inputClass" />
              <input v-model="passwordForm.confirm" type="password" autocomplete="new-password" :placeholder="t('settings.security.confirmPassword')" :class="inputClass" />
            </div>
            <p v-if="passwordError" class="text-sm text-red-600">{{ passwordError }}</p>
            <p v-if="passwordNotice" class="text-sm text-green-700">{{ passwordNotice }}</p>
            <button type="submit" :disabled="savingPassword" class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg disabled:opacity-60">
              <Loader2 v-if="savingPassword" :size="14" class="animate-spin" />
              {{ t('settings.security.changePassword') }}
            </button>
          </form>
        </section>

        <!-- 会话管理 -->
        <section v-else-if="tab === 'sessions'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-6">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-[var(--color-text)]">{{ t('settings.sessions.title') }}</h2>
            <button type="button" class="text-xs text-[var(--color-primary-600)] hover:underline" @click="loadSessions">
              {{ t('common.retry') }}
            </button>
          </div>
          <p class="text-xs text-[var(--color-text-soft)] mb-3">{{ t('settings.sessions.subtitle') }}</p>
          <p v-if="sessionsLoading" class="py-6 text-center text-sm text-[var(--color-text-soft)]">{{ t('common.loading') }}</p>
          <p v-else-if="!sessions.length" class="py-4 text-sm text-[var(--color-text-soft)]">{{ t('settings.sessions.empty') }}</p>
          <ul v-else class="divide-y divide-[var(--color-border-soft)]">
            <li v-for="session in sessions" :key="session.id" class="py-3 flex items-center gap-3">
              <div class="flex-1 min-w-0">
                <p class="text-sm text-[var(--color-text)] line-clamp-1">
                  {{ session.userAgent || t('settings.sessions.unknownDevice') }}
                  <span v-if="session.current" class="ml-1 text-[11px] text-green-700">({{ t('settings.sessions.current') }})</span>
                </p>
                <p class="text-xs text-[var(--color-text-soft)]">
                  {{ formatDate(session.createdAt, locale) }} · {{ t('settings.sessions.expiresAt') }} {{ formatDate(session.expiresAt, locale) }}
                </p>
              </div>
              <button
                v-if="!session.current"
                type="button"
                class="px-2.5 py-1 text-xs text-red-600 border border-red-100 rounded-md hover:bg-red-50"
                @click="revoke(session.id)"
              >
                {{ t('settings.sessions.revoke') }}
              </button>
            </li>
          </ul>
        </section>

        <!-- 注销账户 -->
        <section v-else class="bg-white border border-red-100 rounded-2xl p-6 space-y-4">
          <h2 class="text-sm font-semibold text-red-700">{{ t('settings.danger.title') }}</h2>
          <p class="text-sm text-[var(--color-text-soft)]">{{ t('settings.danger.subtitle') }}</p>

          <div v-if="security?.deletionRequest" class="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-2">
            <p class="text-sm text-amber-800">{{ t('settings.danger.pending') }}</p>
            <p class="text-xs text-amber-700">{{ formatDate(security.deletionRequest.createdAt, locale) }}</p>
            <button type="button" class="text-sm underline text-amber-800" @click="cancelDeletion">
              {{ t('settings.danger.cancelRequest') }}
            </button>
          </div>

          <div v-else class="space-y-3">
            <input v-model="deletionForm.password" type="password" autocomplete="current-password" :placeholder="t('settings.danger.password')" :class="inputClass" />
            <textarea v-model="deletionForm.reason" rows="2" maxlength="500" :placeholder="t('settings.danger.reason')" :class="inputClass"></textarea>
            <p v-if="deletionError" class="text-sm text-red-600">{{ deletionError }}</p>
            <button
              type="button"
              :disabled="requestingDeletion || !deletionForm.password"
              class="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg disabled:opacity-50"
              @click="requestDeletion"
            >
              <Loader2 v-if="requestingDeletion" :size="14" class="animate-spin" />
              <Trash2 v-else :size="14" />
              {{ t('settings.danger.request') }}
            </button>
          </div>
        </section>
      </template>
    </div>
  </div>
</template>
