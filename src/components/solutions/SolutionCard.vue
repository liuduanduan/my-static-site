<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowUp, Check, MessageSquare, ShieldCheck, ListChecks } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import type { Solution } from '@/api/solutions'
import { formatDate } from '@/utils/date'
import { isDemoSolution } from '@/utils/demo'

const props = defineProps<{ solution: Solution }>()
const emit = defineEmits<{
  (event: 'vote', value: 1 | -1 | 0): void
  (event: 'accept'): void
}>()

const { t, locale } = useI18n()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const title = computed(() => props.solution.title ?? props.solution.body.slice(0, 60))

function vote(value: 1 | -1) {
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  if (!props.solution.canVote) return
  emit('vote', props.solution.viewerVote === value ? 0 : value)
}

function accept() {
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  emit('accept')
}
</script>

<template>
  <article class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6">
    <div class="flex items-start justify-between gap-3 mb-2">
      <div class="min-w-0">
        <div class="flex flex-wrap items-center gap-2 mb-1.5">
          <span
            class="px-2 py-0.5 text-xs rounded-full"
            :class="{
              'bg-amber-50 text-amber-700': solution.status === 'proposed',
              'bg-blue-50 text-blue-700': solution.status === 'testing',
              'bg-emerald-50 text-emerald-700': solution.status === 'verified',
              'bg-red-50 text-red-700': solution.status === 'failed',
            }"
          >
            {{ t(`solution.status.${solution.status}`) }}
          </span>
          <span
            v-if="isDemoSolution(solution)"
            class="px-2 py-0.5 text-xs rounded-full border border-slate-200 bg-slate-50 text-slate-600"
          >
            {{ t('demo.solutionBadge') }}
          </span>
          <span
            v-if="solution.accepted"
            class="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-emerald-600 text-white"
          >
            <Check :size="12" />
            {{ t('solutions.accepted') }}
          </span>
          <span
            v-if="solution.stats.verifications.confirmedPassed > 0"
            class="inline-flex items-center gap-1 px-2 py-0.5 text-xs rounded-full bg-emerald-50 text-emerald-700"
          >
            <ShieldCheck :size="12" />
            {{ t('solutions.platformStatus.confirmed') }}
          </span>
        </div>
        <RouterLink
          :to="`/solutions/${solution.id}`"
          class="text-base sm:text-lg font-semibold text-[var(--color-text)] leading-snug hover:text-[var(--color-primary-700)] transition-colors break-words"
        >
          {{ title }}
        </RouterLink>
      </div>
      <div class="flex flex-col items-center gap-0.5 shrink-0">
        <button
          type="button"
          class="p-1.5 rounded-md border transition-colors"
          :class="solution.viewerVote === 1
            ? 'border-[var(--color-primary-600)] text-[var(--color-primary-700)] bg-[var(--color-primary-50,#eff6ff)]'
            : 'border-[var(--color-border-soft)] text-[var(--color-text-soft)] hover:border-[var(--color-border)]'"
          :aria-label="t('solutions.voteUp')"
          :disabled="!solution.canVote"
          :title="solution.canVote ? t('solutions.voteUp') : t('solutions.errors.selfVote')"
          @click="vote(1)"
        >
          <ArrowUp :size="16" />
        </button>
        <span class="text-sm font-semibold tabular-nums text-[var(--color-text)]">{{ solution.stats.votes }}</span>
        <button
          type="button"
          class="p-1.5 rounded-md border transition-colors"
          :class="solution.viewerVote === -1
            ? 'border-red-300 text-red-600 bg-red-50'
            : 'border-[var(--color-border-soft)] text-[var(--color-text-soft)] hover:border-[var(--color-border)]'"
          :aria-label="t('solutions.voteDown')"
          :disabled="!solution.canVote"
          :title="solution.canVote ? t('solutions.voteDown') : t('solutions.errors.selfVote')"
          @click="vote(-1)"
        >
          <ArrowDown :size="16" />
        </button>
      </div>
    </div>

    <p class="text-sm text-[var(--color-text-soft)] leading-relaxed whitespace-pre-line mb-3 break-words">
      {{ solution.body.length > 260 ? `${solution.body.slice(0, 260)}…` : solution.body }}
    </p>

    <div v-if="solution.steps.length" class="inline-flex items-center gap-1.5 text-xs text-[var(--color-text-soft)] mb-3">
      <ListChecks :size="14" />
      {{ t('solutions.stepCount', { count: solution.steps.length }) }}
    </div>

    <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--color-text-soft)]">
      <div class="flex items-center gap-3">
        <span class="inline-flex items-center gap-1">
          <MessageSquare :size="14" />{{ solution.stats.comments }}
        </span>
        <span class="inline-flex items-center gap-1">
          <ShieldCheck :size="14" />{{ solution.stats.verifications.total }}
        </span>
        <span class="truncate max-w-[10rem]">{{ solution.author.displayName }}</span>
        <span aria-hidden="true">·</span>
        <time :datetime="solution.createdAt">{{ formatDate(solution.createdAt, locale) }}</time>
      </div>
      <div class="flex items-center gap-2">
        <button
          v-if="solution.canAccept"
          type="button"
          class="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700"
          @click="accept"
        >
          <Check :size="13" />
          {{ t('solutions.accept') }}
        </button>
        <RouterLink
          :to="`/solutions/${solution.id}`"
          class="px-3 py-1.5 text-xs border border-[var(--color-border-soft)] rounded-lg hover:border-[var(--color-border)] hover:text-[var(--color-text)]"
        >
          {{ t('solutions.openDiscussion') }}
        </RouterLink>
      </div>
    </div>
  </article>
</template>
