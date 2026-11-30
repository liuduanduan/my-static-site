<script setup lang="ts">
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-[var(--color-border-soft)] bg-[var(--color-bg-soft)] mt-20">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div class="grid grid-cols-2 md:grid-cols-4 gap-8">
        <div class="col-span-2">
          <div class="flex items-center gap-2.5 mb-3">
            <div class="w-7 h-7 bg-[var(--color-primary-600)] rounded-md flex items-center justify-center text-white font-bold text-sm">
              S
            </div>
            <span class="font-semibold text-[var(--color-text)]">{{ t('app.name') }}</span>
          </div>
          <p class="text-sm text-[var(--color-text-soft)] max-w-xs">
            {{ t('app.tagline') }}
          </p>
        </div>
        <div>
          <h4 class="text-sm font-medium text-[var(--color-text)] mb-3">{{ t('nav.about') }}</h4>
          <ul class="space-y-2">
            <li><a href="#" class="text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)]">{{ t('footer.about') }}</a></li>
            <li><a href="#" class="text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)]">{{ t('nav.contributors') }}</a></li>
          </ul>
        </div>
        <div>
          <h4 class="text-sm font-medium text-[var(--color-text)] mb-3">{{ t('footer.contact') }}</h4>
          <ul class="space-y-2">
            <li><a href="#" class="text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)]">{{ t('footer.privacy') }}</a></li>
            <li><a href="#" class="text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)]">{{ t('footer.terms') }}</a></li>
          </ul>
        </div>
      </div>
      <div class="mt-10 pt-6 border-t border-[var(--color-border-soft)] text-center text-sm text-[var(--color-text-soft)]">
        {{ t('footer.copyright', { year }) }}
      </div>
    </div>
  </footer>
</template>
