<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchRuntimeConfig } from '@/api/meta'

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string
      theme?: 'light' | 'dark' | 'auto'
      callback: (token: string) => void
      'error-callback'?: () => void
      'expired-callback'?: () => void
    },
  ) => string
  remove: (id: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

const props = withDefaults(defineProps<{ action?: string }>(), { action: 'default' })
const emit = defineEmits<{
  token: [string | null]
  failure: [string]
}>()

const { t } = useI18n()
const container = ref<HTMLElement | null>(null)
const mode = ref<'loading' | 'ready' | 'test' | 'missing' | 'failed'>('loading')
let widgetId: string | null = null

let scriptPromise: Promise<void> | null = null

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('turnstile-script-failed'))
    document.head.appendChild(script)
  })
  return scriptPromise
}

async function setup() {
  try {
    const config = await fetchRuntimeConfig()
    if (config.features.turnstileTestMode) {
      mode.value = 'test'
      emit('token', config.turnstileTestToken ?? null)
      return
    }
    if (!config.features.turnstile || !config.turnstileSiteKey) {
      mode.value = 'missing'
      return
    }
    await loadScript()
    if (!window.turnstile || !container.value) {
      mode.value = 'failed'
      emit('failure', 'script')
      return
    }
    widgetId = window.turnstile.render(container.value, {
      sitekey: config.turnstileSiteKey,
      theme: 'light',
      callback: (token) => emit('token', token),
      'expired-callback': () => emit('token', null),
      'error-callback': () => {
        emit('token', null)
        emit('failure', 'challenge')
      },
    })
    mode.value = 'ready'
  } catch {
    mode.value = 'failed'
    emit('failure', 'load')
  }
}

onMounted(setup)
onBeforeUnmount(() => {
  if (widgetId && window.turnstile) {
    try {
      window.turnstile.remove(widgetId)
    } catch {
      // ignore
    }
  }
})
</script>

<template>
  <div class="space-y-1">
    <div v-if="mode === 'test'" class="px-3 py-2 text-xs rounded-lg bg-[var(--color-bg-soft)] text-[var(--color-text-soft)] border border-[var(--color-border-soft)]">
      {{ t('turnstile.testMode') }}
    </div>
    <div v-else-if="mode === 'missing'" class="px-3 py-2 text-xs rounded-lg bg-[var(--color-bg-soft)] text-[var(--color-text-soft)] border border-[var(--color-border-soft)]">
      {{ t('turnstile.notConfigured') }}
    </div>
    <div v-else-if="mode === 'failed'" class="px-3 py-2 text-xs rounded-lg bg-red-50 text-red-600 border border-red-100">
      {{ t('turnstile.loadFailed') }}
    </div>
    <div
      v-show="mode === 'ready' || mode === 'loading'"
      ref="container"
      :data-action="props.action"
      class="min-h-[65px]"
    ></div>
  </div>
</template>
