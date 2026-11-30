<script setup lang="ts">
import { ref, computed } from 'vue'
import { ChevronDown, Check, Globe } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { useLocaleStore } from '@/stores/locale'
import { SUPPORTED_LOCALES, LOCALE_LABELS, type SupportedLocale } from '@/i18n'

const { t, locale } = useI18n()
const localeStore = useLocaleStore()
const open = ref(false)

const currentLabel = computed(() => LOCALE_LABELS[localeStore.currentLocale])

function select(loc: SupportedLocale) {
  localeStore.setLocale(loc)
  locale.value = loc
  open.value = false
}

function handleClickOutside(e: MouseEvent) {
  const target = e.target as HTMLElement
  if (!target.closest('.language-switcher')) {
    open.value = false
  }
}

// 点击外部关闭
if (typeof window !== 'undefined') {
  window.addEventListener('click', handleClickOutside)
}
</script>

<template>
  <div class="language-switcher relative">
    <button
      type="button"
      @click.stop="open = !open"
      class="flex items-center gap-1.5 px-2.5 py-1.5 text-sm text-[var(--color-text-soft)] hover:text-[var(--color-text)] transition-colors rounded-md hover:bg-[var(--color-bg-soft)]"
      :aria-label="t('common.language')"
      :aria-expanded="open"
    >
      <Globe :size="16" />
      <span class="hidden sm:inline">{{ currentLabel }}</span>
      <ChevronDown :size="14" :class="{ 'rotate-180': open }" class="transition-transform" />
    </button>

    <Transition
      enter-active-class="transition ease-out duration-100"
      enter-from-class="opacity-0 scale-95"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition ease-in duration-75"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-if="open"
        class="absolute right-0 mt-2 w-40 bg-white border border-[var(--color-border)] rounded-lg shadow-lg overflow-hidden z-50"
      >
        <button
          v-for="loc in SUPPORTED_LOCALES"
          :key="loc"
          type="button"
          @click.stop="select(loc)"
          class="w-full px-3 py-2 text-left text-sm flex items-center justify-between hover:bg-[var(--color-bg-soft)] transition-colors"
          :class="{ 'text-[var(--color-primary-600)] font-medium': loc === localeStore.currentLocale }"
        >
          <span>{{ LOCALE_LABELS[loc] }}</span>
          <Check v-if="loc === localeStore.currentLocale" :size="14" />
        </button>
      </div>
    </Transition>
  </div>
</template>
