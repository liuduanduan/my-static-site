<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { Loader2, MessageSquare, Pencil, Trash2, CornerDownRight } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import {
  createProblemComment, fetchProblemComments,
  type ProblemComment, type ProblemLanguage,
} from '@/api/problems'
import { removeComment, updateComment } from '@/api/solutions'
import { ApiError } from '@/api/client'
import { formatDate } from '@/utils/date'

const props = defineProps<{ problemId: string }>()

const { t, locale } = useI18n()
const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const items = ref<ProblemComment[]>([])
const loading = ref(true)
const error = ref('')
const draft = ref('')
const submitting = ref(false)
const replyTo = ref<ProblemComment | null>(null)
const editingId = ref('')
const editDraft = ref('')
const saving = ref(false)
const actionError = ref('')

const topLevel = computed(() => items.value.filter((item) => !item.parentId))
const repliesOf = (id: string) => items.value.filter((item) => item.parentId === id)

function language(): ProblemLanguage {
  return locale.value as ProblemLanguage
}

function messageFor(caught: unknown) {
  if (caught instanceof ApiError && caught.code === 'FORBIDDEN') return t('common.error')
  return t('common.error')
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    items.value = (await fetchProblemComments(props.problemId)).items
  } catch {
    error.value = t('common.error')
  } finally {
    loading.value = false
  }
}

function requireLogin() {
  if (auth.isAuthenticated) return true
  router.push({ name: 'login', query: { redirect: route.fullPath } })
  return false
}

async function submit() {
  if (!requireLogin()) return
  const content = draft.value.trim()
  if (!content || submitting.value) return
  submitting.value = true
  actionError.value = ''
  try {
    const result = await createProblemComment(props.problemId, {
      content,
      language: language(),
      ...(replyTo.value ? { parent_id: replyTo.value.id } : {}),
    })
    items.value = [...items.value, result.comment]
    draft.value = ''
    replyTo.value = null
  } catch (caught) {
    actionError.value = messageFor(caught)
  } finally {
    submitting.value = false
  }
}

function startEdit(comment: ProblemComment) {
  editingId.value = comment.id
  editDraft.value = comment.body
}

async function saveEdit(comment: ProblemComment) {
  const content = editDraft.value.trim()
  if (!content || saving.value) return
  saving.value = true
  try {
    const result = await updateComment(comment.id, { content })
    items.value = items.value.map((item) => (item.id === comment.id ? { ...item, body: result.comment.body, updatedAt: result.comment.updatedAt } : item))
    editingId.value = ''
  } catch (caught) {
    actionError.value = messageFor(caught)
  } finally {
    saving.value = false
  }
}

async function remove(comment: ProblemComment) {
  if (saving.value) return
  saving.value = true
  try {
    await removeComment(comment.id)
    items.value = items.value.filter((item) => item.id !== comment.id && item.parentId !== comment.id)
  } catch (caught) {
    actionError.value = messageFor(caught)
  } finally {
    saving.value = false
  }
}

onMounted(load)
watch(() => props.problemId, load)
</script>

<template>
  <section class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5 sm:p-6">
    <div class="flex items-center gap-2 mb-4">
      <MessageSquare :size="16" class="text-[var(--color-text-soft)]" />
      <h3 class="text-sm font-semibold text-[var(--color-text)]">
        {{ t('problems.commentsTitle') }}
        <span class="font-normal text-[var(--color-text-soft)]">({{ items.length }})</span>
      </h3>
    </div>

    <div v-if="loading" class="py-6 text-center text-sm text-[var(--color-text-soft)]">{{ t('common.loading') }}</div>
    <p v-else-if="error" class="py-4 text-sm text-red-600">{{ error }}</p>
    <p v-else-if="!items.length" class="py-4 text-sm text-[var(--color-text-soft)]">{{ t('problems.commentsEmpty') }}</p>

    <ul v-else class="space-y-3">
      <li v-for="comment in topLevel" :key="comment.id" class="space-y-2">
        <div class="rounded-lg border border-[var(--color-border-soft)] p-3.5">
          <div class="flex items-center justify-between gap-2 mb-1.5">
            <div class="flex items-center gap-2 text-xs text-[var(--color-text-soft)]">
              <RouterLink :to="`/users/${comment.author.username}`" class="font-medium text-[var(--color-text)] hover:underline">
                {{ comment.author.displayName }}
              </RouterLink>
              <span aria-hidden="true">·</span>
              <time :datetime="comment.createdAt">{{ formatDate(comment.createdAt, locale) }}</time>
            </div>
            <div v-if="comment.canManage && editingId !== comment.id" class="flex items-center gap-1">
              <button type="button" class="p-1.5 rounded-md text-[var(--color-text-soft)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-soft)]" :aria-label="t('solutions.editComment')" @click="startEdit(comment)">
                <Pencil :size="14" />
              </button>
              <button type="button" class="p-1.5 rounded-md text-[var(--color-text-soft)] hover:text-red-600 hover:bg-red-50" :aria-label="t('solutions.deleteComment')" :disabled="saving" @click="remove(comment)">
                <Trash2 :size="14" />
              </button>
            </div>
          </div>
          <div v-if="editingId === comment.id" class="space-y-2">
            <textarea v-model="editDraft" rows="3" class="w-full px-3 py-2 text-sm border border-[var(--color-border)] rounded-lg"></textarea>
            <div class="flex gap-2">
              <button type="button" class="px-3 py-1.5 text-xs font-medium text-white bg-[var(--color-primary-600)] rounded-md" @click="saveEdit(comment)">{{ t('solutions.saveComment') }}</button>
              <button type="button" class="px-3 py-1.5 text-xs text-[var(--color-text-soft)]" @click="editingId = ''">{{ t('common.cancel') }}</button>
            </div>
          </div>
          <p v-else class="text-sm text-[var(--color-text)] whitespace-pre-line">{{ comment.body }}</p>
          <button type="button" class="mt-2 inline-flex items-center gap-1 text-xs text-[var(--color-text-soft)] hover:text-[var(--color-primary-600)]" @click="replyTo = comment">
            <CornerDownRight :size="12" /> {{ t('problems.reply') }}
          </button>
        </div>

        <ul v-if="repliesOf(comment.id).length" class="ml-5 space-y-2 border-l border-[var(--color-border-soft)] pl-3">
          <li v-for="reply in repliesOf(comment.id)" :key="reply.id" class="rounded-lg bg-[var(--color-bg-soft)] p-3">
            <div class="flex items-center gap-2 text-xs text-[var(--color-text-soft)] mb-1">
              <span class="font-medium text-[var(--color-text)]">{{ reply.author.displayName }}</span>
              <span aria-hidden="true">·</span>
              <time :datetime="reply.createdAt">{{ formatDate(reply.createdAt, locale) }}</time>
            </div>
            <p class="text-sm text-[var(--color-text)] whitespace-pre-line">{{ reply.body }}</p>
          </li>
        </ul>
      </li>
    </ul>

    <form class="mt-5 space-y-2" @submit.prevent="submit">
      <div v-if="replyTo" class="flex items-center justify-between text-xs text-[var(--color-text-soft)] bg-[var(--color-bg-soft)] rounded-md px-3 py-1.5">
        <span>{{ t('problems.replyingTo', { name: replyTo.author.displayName }) }}</span>
        <button type="button" class="hover:text-[var(--color-text)]" @click="replyTo = null">{{ t('common.cancel') }}</button>
      </div>
      <textarea
        v-model="draft"
        rows="3"
        maxlength="10000"
        :placeholder="t('problems.commentPlaceholder')"
        class="w-full px-3.5 py-2.5 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none"
      ></textarea>
      <p v-if="actionError" class="text-sm text-red-600">{{ actionError }}</p>
      <div class="flex items-center justify-between">
        <p v-if="!auth.isAuthenticated" class="text-xs text-[var(--color-text-soft)]">{{ t('problems.commentLogin') }}</p>
        <button
          type="submit"
          :disabled="submitting || !draft.trim()"
          class="ml-auto inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg disabled:opacity-50"
        >
          <Loader2 v-if="submitting" :size="14" class="animate-spin" />
          {{ t('problems.commentSubmit') }}
        </button>
      </div>
    </form>
  </section>
</template>
