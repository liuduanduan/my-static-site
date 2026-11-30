<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Loader2, MessageSquare, Pencil, Trash2 } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import {
  createSolutionComment, fetchSolutionComments, removeComment, updateComment,
  type SolutionComment,
} from '@/api/solutions'
import type { ProblemLanguage } from '@/api/problems'
import { solutionErrorKey } from '@/utils/solutionErrors'
import { formatDate } from '@/utils/date'

const props = defineProps<{ solutionId: string }>()

const { t, locale } = useI18n()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const items = ref<SolutionComment[]>([])
const loading = ref(true)
const error = ref('')
const draft = ref('')
const submitting = ref(false)
const editingId = ref('')
const editDraft = ref('')
const saving = ref(false)
const actionError = ref('')

function language(): ProblemLanguage {
  return locale.value as ProblemLanguage
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const result = await fetchSolutionComments(props.solutionId)
    items.value = result.items
  } catch (err) {
    error.value = t(solutionErrorKey(err))
  } finally {
    loading.value = false
  }
}

async function submit() {
  if (!auth.isAuthenticated) {
    router.push({ name: 'login', query: { redirect: route.fullPath } })
    return
  }
  const content = draft.value.trim()
  if (!content || submitting.value) return
  submitting.value = true
  actionError.value = ''
  try {
    const result = await createSolutionComment(props.solutionId, { content, language: language() })
    items.value = [...items.value, result.comment]
    draft.value = ''
  } catch (err) {
    actionError.value = t(solutionErrorKey(err))
  } finally {
    submitting.value = false
  }
}

function startEdit(comment: SolutionComment) {
  editingId.value = comment.id
  editDraft.value = comment.body
}

async function saveEdit(comment: SolutionComment) {
  const content = editDraft.value.trim()
  if (!content || saving.value) return
  saving.value = true
  actionError.value = ''
  try {
    const result = await updateComment(comment.id, { content })
    items.value = items.value.map((item) => (item.id === comment.id ? result.comment : item))
    editingId.value = ''
  } catch (err) {
    actionError.value = t(solutionErrorKey(err))
  } finally {
    saving.value = false
  }
}

async function remove(comment: SolutionComment) {
  if (saving.value) return
  saving.value = true
  actionError.value = ''
  try {
    await removeComment(comment.id)
    items.value = items.value.filter((item) => item.id !== comment.id)
  } catch (err) {
    actionError.value = t(solutionErrorKey(err))
  } finally {
    saving.value = false
  }
}

onMounted(load)
watch(() => props.solutionId, load)
</script>

<template>
  <section class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6">
    <div class="flex items-center gap-2 mb-4">
      <MessageSquare :size="16" class="text-[var(--color-text-soft)]" />
      <h3 class="text-sm font-semibold text-[var(--color-text)]">
        {{ t('solutions.comments') }}
        <span class="font-normal text-[var(--color-text-soft)]">({{ items.length }})</span>
      </h3>
    </div>

    <div v-if="loading" class="py-6 text-center text-sm text-[var(--color-text-soft)]">
      {{ t('common.loading') }}
    </div>
    <p v-else-if="error" class="py-4 text-sm text-red-600">{{ error }}</p>
    <p v-else-if="!items.length" class="py-4 text-sm text-[var(--color-text-soft)]">
      {{ t('solutions.noComments') }}
    </p>

    <ul v-else class="space-y-3">
      <li v-for="comment in items" :key="comment.id" class="rounded-lg border border-[var(--color-border-soft)] p-3.5">
        <div class="flex items-center justify-between gap-2 mb-1.5">
          <div class="flex items-center gap-2 text-xs text-[var(--color-text-soft)]">
            <span class="font-medium text-[var(--color-text)]">{{ comment.author.displayName }}</span>
            <span aria-hidden="true">·</span>
            <time :datetime="comment.createdAt">{{ formatDate(comment.createdAt, locale) }}</time>
            <span v-if="comment.updatedAt !== comment.createdAt">· {{ t('solutions.edited') }}</span>
          </div>
          <div v-if="comment.canManage && editingId !== comment.id" class="flex items-center gap-1">
            <button
              type="button"
              class="p-1.5 rounded-md text-[var(--color-text-soft)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-soft)]"
              :aria-label="t('solutions.editComment')"
              @click="startEdit(comment)"
            >
              <Pencil :size="14" />
            </button>
            <button
              type="button"
              class="p-1.5 rounded-md text-[var(--color-text-soft)] hover:text-red-600 hover:bg-red-50 disabled:opacity-50"
              :aria-label="t('solutions.deleteComment')"
              :disabled="saving"
              @click="remove(comment)"
            >
              <Trash2 :size="14" />
            </button>
          </div>
        </div>

        <template v-if="editingId === comment.id">
          <textarea
            v-model="editDraft"
            rows="3"
            maxlength="10000"
            class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
          ></textarea>
          <div class="flex items-center justify-end gap-2 mt-2">
            <button
              type="button"
              class="px-3 py-1.5 text-xs border border-[var(--color-border)] rounded-lg hover:bg-[var(--color-bg-soft)]"
              @click="editingId = ''"
            >
              {{ t('actions.cancel') }}
            </button>
            <button
              type="button"
              class="px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50"
              :disabled="saving || !editDraft.trim()"
              @click="saveEdit(comment)"
            >
              {{ saving ? t('solutions.saving') : t('solutions.saveComment') }}
            </button>
          </div>
        </template>
        <p v-else class="text-sm text-[var(--color-text)] leading-relaxed whitespace-pre-line break-words">
          {{ comment.body }}
        </p>
      </li>
    </ul>

    <p v-if="actionError" class="mt-4 px-3 py-2 text-sm text-red-700 bg-red-50 border border-red-100 rounded-lg" role="alert">
      {{ actionError }}
    </p>

    <div v-if="auth.isAuthenticated" class="mt-5 pt-4 border-t border-[var(--color-border-soft)]">
      <textarea
        v-model="draft"
        rows="3"
        maxlength="10000"
        class="w-full px-3 py-2 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:outline-none focus:border-[var(--color-primary-600)]"
        :placeholder="t('solutions.commentPlaceholder')"
      ></textarea>
      <div class="flex items-center justify-end mt-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg hover:bg-[var(--color-primary-700)] disabled:opacity-50"
          :disabled="submitting || !draft.trim()"
          @click="submit"
        >
          <Loader2 v-if="submitting" :size="15" class="animate-spin" />
          {{ submitting ? t('solutions.commentSubmitting') : t('solutions.commentSubmit') }}
        </button>
      </div>
    </div>
    <p v-else class="mt-5 pt-4 border-t border-[var(--color-border-soft)] text-sm text-[var(--color-text-soft)]">
      <RouterLink :to="{ name: 'login', query: { redirect: route.fullPath } }" class="text-[var(--color-primary-700)] hover:underline">
        {{ t('solutions.goSignIn') }}
      </RouterLink>
      {{ t('solutions.commentLoginHint') }}
    </p>
  </section>
</template>
