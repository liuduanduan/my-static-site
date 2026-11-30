<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Compass } from '@lucide/vue'
import { useSeo } from '@/composables/useSeo'

const { t } = useI18n()
useSeo(() => ({ title: t('notFound.title'), noindex: true }))
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen flex items-center">
    <div class="max-w-lg mx-auto px-4 py-20 text-center">
      <Compass :size="34" class="mx-auto text-[var(--color-text-soft)] mb-4" />
      <p class="text-sm font-medium text-[var(--color-primary-600)]">404</p>
      <h1 class="mt-2 text-3xl font-bold tracking-tight text-[var(--color-text)]">{{ t('notFound.title') }}</h1>
      <p class="mt-3 text-sm text-[var(--color-text-soft)]">{{ t('notFound.subtitle') }}</p>
      <RouterLink to="/" class="inline-flex mt-6 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)]">
        {{ t('notFound.backHome') }}
      </RouterLink>
    </div>
  </div>
</template>
