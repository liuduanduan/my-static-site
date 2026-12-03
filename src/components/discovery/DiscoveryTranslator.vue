<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

export interface TranslationBundle {
  'zh-CN'?: string | null
  en?: string | null
  ja?: string | null
  ko?: string | null
  vi?: string | null
  es?: string | null
  [lang: string]: string | null | undefined
}

export type SupportedLang = 'zh-CN' | 'en' | 'ja' | 'ko' | 'vi' | 'es'

const props = defineProps<{
  translations: TranslationBundle
  originalLanguage?: string | null
}>()
const { t } = useI18n()

const languages: SupportedLang[] = ['zh-CN', 'en', 'ja', 'ko', 'vi', 'es']

const languageLabels: Record<SupportedLang, string> = {
  'zh-CN': '简体中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  vi: 'Tiếng Việt',
  es: 'Español',
}

const modelValue = defineModel<SupportedLang | null>()

const availableLanguages = computed<SupportedLang[]>(() =>
  languages.filter((l) => Boolean(props.translations[l]))
)

const isActive = (lang: SupportedLang) => modelValue.value === lang

function select(lang: SupportedLang) {
  modelValue.value = isActive(lang) ? null : lang
}
</script>

<template>
  <div v-if="availableLanguages.length > 0" class="flex flex-wrap items-center gap-2 mb-4">
    <span class="text-xs text-[var(--color-text-soft)] mr-1">
      {{ t('discover.translator.switchLanguage', '切换翻译') }}：
    </span>
    <button
      v-for="lang in availableLanguages"
      :key="lang"
      type="button"
      class="px-2.5 py-1 text-xs rounded-md border transition-colors"
      :class="isActive(lang)
        ? 'border-[var(--color-primary-600)] bg-[var(--color-primary-50)] text-[var(--color-primary-700)] font-medium'
        : 'border-[var(--color-border-soft)] hover:bg-[var(--color-bg-soft)] text-[var(--color-text-soft)]'"
      :aria-pressed="isActive(lang)"
      @click="select(lang)"
    >
      {{ languageLabels[lang] }}
    </button>
    <span
      v-if="originalLanguage"
      class="px-2 py-1 text-xs text-[var(--color-text-soft)]"
    >
      {{ t('discover.translator.original', '原文语言') }}：{{ originalLanguage }}
    </span>
  </div>
</template>

<script lang="ts">
// eslint-disable-next-line no-console -- type-check marker
console.log('[DiscoveryTranslator] types OK')
</script>
