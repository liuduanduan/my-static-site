<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Loader2, CheckCircle2, Wrench, Briefcase, HelpCircle, Sparkles } from '@lucide/vue'
import { submitServiceRequest, type ServiceRequestInput } from '@/api/discovery'
import { useAuthStore } from '@/stores/auth'
import { ApiError } from '@/api/client'

const props = defineProps<{ contentId: string }>()
const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const auth = useAuthStore()

type ServiceType = ServiceRequestInput['service_type']

interface ServiceOption {
  value: ServiceType
  labelKey: string
  icon: any
}

const serviceOptions: ServiceOption[] = [
  { value: 'diagnosis', labelKey: 'discover.cta.diagnosis', icon: Wrench },
  { value: 'implementation', labelKey: 'discover.cta.implementation', icon: Sparkles },
  { value: 'consultation', labelKey: 'discover.cta.consultation', icon: Briefcase },
  { value: 'other', labelKey: 'discover.cta.other', icon: HelpCircle },
]

const serviceType = ref<ServiceType>('diagnosis')
const description = ref('')
const contact = ref('')
const submitting = ref(false)
const success = ref(false)
const error = ref('')

const canSubmit = computed(() => !submitting.value && description.value.trim().length >= 5)

async function handleSubmit() {
  if (!canSubmit.value) return
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } })
    return
  }
  submitting.value = true
  error.value = ''
  try {
    await submitServiceRequest(props.contentId, {
      service_type: serviceType.value,
      description: description.value.trim(),
      contact: contact.value.trim() || undefined,
    })
    success.value = true
  } catch (caught) {
    error.value = caught instanceof ApiError ? caught.message : t('discover.cta.submitFailed', '提交失败，请稍后重试')
  } finally {
    submitting.value = false
  }
}

function reset() {
  success.value = false
  serviceType.value = 'diagnosis'
  description.value = ''
  contact.value = ''
}
</script>

<template>
  <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6">
    <h3 class="font-semibold text-[var(--color-text)] text-base mb-2">
      {{ t('discover.cta.title', '需要专业解决方案？') }}
    </h3>
    <p class="text-sm text-[var(--color-text-soft)] mb-4">
      {{ t('discover.cta.subtitle', '由 SOLVE ONE 团队提供 1v1 专业支持，我们会在 48 小时内联系您。') }}
    </p>

    <!-- 未登录提示 -->
    <div
      v-if="!auth.isAuthenticated && !success"
      class="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 mb-4"
    >
      {{ t('discover.cta.loginRequired', '登录后提交申请，我们可以为您创建持续跟踪。') }}
      <RouterLink
        :to="{ name: 'login', query: { redirect: route.fullPath } }"
        class="ml-2 font-medium hover:underline"
      >
        {{ t('auth.signIn') }} →
      </RouterLink>
    </div>

    <!-- 成功状态 -->
    <div
      v-if="success"
      class="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-5 text-center"
    >
      <CheckCircle2 :size="28" class="mx-auto text-emerald-500 mb-2" />
      <p class="font-medium text-emerald-800 mb-1">{{ t('discover.cta.successTitle', '已收到您的申请') }}</p>
      <p class="text-sm text-emerald-700 mb-4">{{ t('discover.cta.successBody', '我们不会在公共页面泄露您的联系信息，只会在内部处理时使用。') }}</p>
      <button
        type="button"
        class="text-sm font-medium text-emerald-800 hover:underline"
        @click="reset"
      >{{ t('discover.cta.submitAgain', '再次提交') }}</button>
    </div>

    <!-- 表单 -->
    <form v-else @submit.prevent="handleSubmit" class="space-y-4">
      <div>
        <label class="block text-xs font-medium text-[var(--color-text-soft)] mb-2">
          {{ t('discover.cta.serviceType', '服务类型') }}
        </label>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="opt in serviceOptions"
            :key="opt.value"
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-md border transition-colors"
            :class="serviceType === opt.value
              ? 'border-[var(--color-primary-600)] bg-[var(--color-primary-50)] text-[var(--color-primary-700)]'
              : 'border-[var(--color-border-soft)] hover:bg-[var(--color-bg-soft)] text-[var(--color-text-soft)]'"
            @click="serviceType = opt.value"
          >
            <component :is="opt.icon" :size="14" />
            {{ t(opt.labelKey) }}
          </button>
        </div>
      </div>

      <div>
        <label class="block text-xs font-medium text-[var(--color-text-soft)] mb-1">
          {{ t('discover.cta.description', '具体问题描述') }}
          <span class="text-red-500">*</span>
        </label>
        <textarea
          v-model="description"
          rows="4"
          class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none resize-y"
          :placeholder="t('discover.cta.descriptionPlaceholder', '请描述遇到的具体问题、期望的解决方案或时间要求…')"
        />
      </div>

      <div>
        <label class="block text-xs font-medium text-[var(--color-text-soft)] mb-1">
          {{ t('discover.cta.contact', '联系方式（可选）') }}
        </label>
        <input
          v-model="contact"
          type="text"
          class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none"
          :placeholder="t('discover.cta.contactPlaceholder', '邮箱、微信或 Slack…')"
        />
      </div>

      <p v-if="error" class="text-xs text-red-600" role="alert">{{ error }}</p>

      <button
        type="submit"
        class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        :disabled="!canSubmit"
      >
        <Loader2 v-if="submitting" :size="16" class="animate-spin" />
        {{ submitting ? t('common.loading') : t('discover.cta.submit', '提交申请') }}
      </button>

      <p class="text-[11px] text-[var(--color-text-soft)] leading-relaxed">
        {{ t('discover.cta.privacy', '我们不会在公开页面展示您的申请详情；联系方式仅在 48 小时内由 SOLVE ONE 运营团队在内部处理时使用。') }}
      </p>
    </form>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoveryServiceCTA] types OK')
</script>
