<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ShieldAlert, Users, FileText, Flag, FolderTree, Tags, UserX } from '@lucide/vue'
import { useAuthStore } from '@/stores/auth'
import { useSeo } from '@/composables/useSeo'
import { formatDate } from '@/utils/date'
import AdminDiscovery from '@/views/admin/AdminDiscovery.vue'
import {
  changeUserRole, completeDeletionRequest, createCategory, createTag,
  fetchAdminCategories, fetchAdminContent, fetchAdminReports, fetchAdminTags,
  fetchAdminUsers, fetchDashboard, fetchDeletionRequests, mergeTags,
  moderateContent, resolveReport, setUserStatus, updateCategory,
  type AdminCategory, type AdminContentRow, type AdminReportRow, type AdminTag,
  type AdminUserRow, type DashboardStats,
} from '@/api/admin'

const { t, locale } = useI18n()
const auth = useAuthStore()

type Tab = 'overview' | 'users' | 'content' | 'reports' | 'categories' | 'tags' | 'deletion' | 'discovery'
const tab = ref<Tab>('overview')
const isAdmin = computed(() => auth.user?.role === 'admin')
const tabs = computed<Tab[]>(() => isAdmin.value
  ? ['overview', 'users', 'content', 'reports', 'categories', 'tags', 'deletion', 'discovery']
  : ['overview', 'users', 'content', 'reports', 'categories', 'tags'])

const loading = ref(true)
const error = ref('')
const notice = ref('')

const stats = ref<DashboardStats | null>(null)

const userQuery = reactive({ q: '', role: '', status: '', page: 1 })
const users = ref<AdminUserRow[]>([])
const userPagination = ref({ page: 1, totalPages: 0, total: 0 })

const contentQuery = reactive({ type: 'problem' as 'problem' | 'solution' | 'comment', state: 'visible' as 'visible' | 'hidden', q: '', page: 1 })
const content = ref<AdminContentRow[]>([])
const contentPagination = ref({ page: 1, totalPages: 0, total: 0 })

const reports = ref<AdminReportRow[]>([])
const reportPagination = ref({ page: 1, totalPages: 0, total: 0 })
const reportStatus = ref('pending')

const categories = ref<AdminCategory[]>([])
const categoryForm = reactive({ slug: '', name: '' })

const tags = ref<AdminTag[]>([])
const tagForm = reactive({ slug: '', name: '' })
const mergeForm = reactive({ source: '', target: '' })

const deletions = ref<Awaited<ReturnType<typeof fetchDeletionRequests>>['items']>([])

useSeo(() => ({ title: t('admin.title'), noindex: true }))

function messageFor(caught: unknown) {
  if (caught instanceof Error && caught.message) return caught.message
  return t('common.error')
}

async function loadOverview() {
  stats.value = await fetchDashboard()
}

async function loadUsers() {
  const result = await fetchAdminUsers({ ...userQuery, role: userQuery.role || undefined, status: userQuery.status || undefined })
  users.value = result.items
  userPagination.value = result.pagination
}

async function loadContent() {
  const result = await fetchAdminContent({ ...contentQuery, q: contentQuery.q || undefined })
  content.value = result.items
  contentPagination.value = result.pagination
}

async function loadReports() {
  const result = await fetchAdminReports({ page: reportPagination.value.page, status: reportStatus.value })
  reports.value = result.items
  reportPagination.value = result.pagination
}

async function loadCategories() {
  categories.value = (await fetchAdminCategories()).items
}

async function loadTags() {
  tags.value = (await fetchAdminTags()).items
}

async function loadDeletions() {
  deletions.value = (await fetchDeletionRequests()).items
}

async function refresh() {
  loading.value = true
  error.value = ''
  try {
    if (tab.value === 'overview') await loadOverview()
    else if (tab.value === 'users') await loadUsers()
    else if (tab.value === 'content') await loadContent()
    else if (tab.value === 'reports') await loadReports()
    else if (tab.value === 'categories') await loadCategories()
    else if (tab.value === 'tags') await loadTags()
    else await loadDeletions()
  } catch (caught) {
    error.value = messageFor(caught)
  } finally {
    loading.value = false
  }
}

async function run(action: () => Promise<void>, successKey: string) {
  error.value = ''
  notice.value = ''
  try {
    await action()
    notice.value = t(successKey)
    await refresh()
  } catch (caught) {
    error.value = messageFor(caught)
  }
}

function suspend(user: AdminUserRow) {
  const reason = window.prompt(t('admin.users.suspendReason')) ?? ''
  if (!reason.trim()) return
  void run(() => setUserStatus(user.id, 'suspended', reason.trim()).then(() => undefined), 'admin.saved')
}

function restore(user: AdminUserRow) {
  void run(() => setUserStatus(user.id, 'active').then(() => undefined), 'admin.saved')
}

function changeRole(user: AdminUserRow, event: Event) {
  const role = (event.target as HTMLSelectElement).value as 'user' | 'moderator' | 'admin'
  if (!window.confirm(t('admin.users.confirmRole', { role }))) return
  void run(() => changeUserRole(user.id, role).then(() => undefined), 'admin.saved')
}

function moderate(row: AdminContentRow, action: 'hide' | 'restore') {
  const reason = window.prompt(t('admin.content.reason')) ?? ''
  if (!reason.trim()) return
  void run(() => moderateContent(row.type, row.id, action, reason.trim()).then(() => undefined), 'admin.saved')
}

function handleReport(row: AdminReportRow, action: 'resolve' | 'dismiss') {
  const note = window.prompt(t('admin.reports.note')) ?? ''
  void run(() => resolveReport(row.id, action, note.trim() || undefined).then(() => undefined), 'admin.saved')
}

async function addCategory() {
  if (!categoryForm.slug.trim() || !categoryForm.name.trim()) return
  await run(async () => {
    await createCategory({ slug: categoryForm.slug.trim(), name: categoryForm.name.trim() })
    categoryForm.slug = ''
    categoryForm.name = ''
  }, 'admin.saved')
}

function toggleCategory(category: AdminCategory) {
  void run(() => updateCategory(category.id, { is_active: !category.isActive }).then(() => undefined), 'admin.saved')
}

async function addTag() {
  if (!tagForm.slug.trim() || !tagForm.name.trim()) return
  await run(async () => {
    await createTag({ slug: tagForm.slug.trim(), name: tagForm.name.trim() })
    tagForm.slug = ''
    tagForm.name = ''
  }, 'admin.saved')
}

function mergeSelected() {
  if (!mergeForm.source || !mergeForm.target || mergeForm.source === mergeForm.target) return
  if (!window.confirm(t('admin.tags.mergeConfirm'))) return
  void run(() => mergeTags(mergeForm.source, mergeForm.target).then(() => undefined), 'admin.saved')
}

function completeDeletion(id: string) {
  const note = window.prompt(t('admin.deletion.note')) ?? ''
  void run(() => completeDeletionRequest(id, note.trim() || undefined).then(() => undefined), 'admin.saved')
}

watch(tab, () => {
  notice.value = ''
  void refresh()
})

onMounted(refresh)

const inputClass = 'px-3 py-1.5 text-sm bg-white border border-[var(--color-border)] rounded-lg focus:border-[var(--color-primary-600)] focus:outline-none'
</script>

<template>
  <div class="bg-[var(--color-bg-soft)] min-h-screen">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <header class="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 class="text-3xl font-bold tracking-tight text-[var(--color-text)] inline-flex items-center gap-2">
            <ShieldAlert :size="24" class="text-[var(--color-primary-600)]" /> {{ t('admin.title') }}
          </h1>
          <p class="mt-1.5 text-sm text-[var(--color-text-soft)]">{{ t('admin.subtitle') }}</p>
        </div>
        <span class="text-xs text-[var(--color-text-soft)]">{{ t(`profile.role.${auth.user?.role ?? 'user'}`) }}</span>
      </header>

      <div class="flex flex-wrap gap-1 mb-4">
        <button
          v-for="item in tabs"
          :key="item"
          type="button"
          class="px-3 py-1.5 text-sm rounded-lg"
          :class="tab === item ? 'bg-white border border-[var(--color-border-soft)] text-[var(--color-text)] shadow-sm' : 'text-[var(--color-text-soft)] hover:text-[var(--color-text)]'"
          @click="tab = item"
        >
          {{ t(`admin.tabs.${item}`) }}
        </button>
      </div>

      <p v-if="notice" class="mb-4 text-sm text-green-700 bg-green-50 border border-green-100 rounded-lg px-3 py-2">{{ notice }}</p>
      <p v-if="error" class="mb-4 text-sm text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2">{{ error }}</p>

      <div v-if="loading" class="h-64 bg-white border border-[var(--color-border-soft)] rounded-2xl animate-pulse" aria-busy="true"></div>

      <template v-else>
        <!-- 概览 -->
        <div v-if="tab === 'overview' && stats" class="space-y-6">
          <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
              <p class="text-xs text-[var(--color-text-soft)] inline-flex items-center gap-1"><Users :size="13" />{{ t('admin.overview.users') }}</p>
              <p class="mt-1 text-2xl font-bold text-[var(--color-text)]">{{ stats.users.total }}</p>
              <p class="text-xs text-[var(--color-text-soft)]">{{ t('admin.overview.today') }} +{{ stats.users.today }}</p>
            </div>
            <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
              <p class="text-xs text-[var(--color-text-soft)] inline-flex items-center gap-1"><FileText :size="13" />{{ t('admin.overview.problems') }}</p>
              <p class="mt-1 text-2xl font-bold text-[var(--color-text)]">{{ stats.problems.total }}</p>
              <p class="text-xs text-[var(--color-text-soft)]">{{ t('admin.overview.solved') }} {{ stats.problems.solved }}</p>
            </div>
            <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
              <p class="text-xs text-[var(--color-text-soft)]">{{ t('admin.overview.solutions') }}</p>
              <p class="mt-1 text-2xl font-bold text-[var(--color-text)]">{{ stats.solutions.total }}</p>
              <p class="text-xs text-[var(--color-text-soft)]">{{ t('admin.overview.verified') }} {{ stats.solutions.verified }}</p>
            </div>
            <div class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
              <p class="text-xs text-[var(--color-text-soft)] inline-flex items-center gap-1"><Flag :size="13" />{{ t('admin.overview.pendingReports') }}</p>
              <p class="mt-1 text-2xl font-bold" :class="stats.reports.pending ? 'text-red-600' : 'text-[var(--color-text)]'">{{ stats.reports.pending }}</p>
              <p class="text-xs text-[var(--color-text-soft)]">{{ t('admin.overview.verifications') }} {{ stats.verifications.total }}</p>
            </div>
          </div>

          <div class="grid lg:grid-cols-2 gap-4">
            <section class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
              <h2 class="text-sm font-semibold text-[var(--color-text)] mb-3">{{ t('admin.overview.growth') }}</h2>
              <div class="flex items-end gap-1.5 h-28">
                <div
                  v-for="point in stats.trend"
                  :key="point.date"
                  class="flex-1 flex flex-col justify-end gap-0.5"
                  :title="`${point.date}: +${point.users} / +${point.problems}`"
                >
                  <div class="bg-[var(--color-primary-500)] rounded-sm" :style="{ height: `${Math.max(2, point.users * 6)}px` }"></div>
                  <div class="bg-amber-400 rounded-sm" :style="{ height: `${Math.max(2, point.problems * 6)}px` }"></div>
                </div>
              </div>
              <p class="mt-2 text-[11px] text-[var(--color-text-soft)]">{{ t('admin.overview.trendNote') }}</p>
            </section>

            <section class="bg-white border border-[var(--color-border-soft)] rounded-xl p-5">
              <h2 class="text-sm font-semibold text-[var(--color-text)] mb-3">{{ t('admin.overview.breakdown') }}</h2>
              <dl class="grid grid-cols-2 gap-3 text-sm">
                <div><dt class="text-xs text-[var(--color-text-soft)]">{{ t('admin.overview.aiCalls') }}</dt><dd class="font-semibold">{{ stats.ai.calls }} ({{ stats.ai.tokens }} tokens)</dd></div>
                <div><dt class="text-xs text-[var(--color-text-soft)]">{{ t('problem.status.open') }}</dt><dd class="font-semibold">{{ stats.problems.open }}</dd></div>
                <div><dt class="text-xs text-[var(--color-text-soft)]">{{ t('problem.status.in_progress') }}</dt><dd class="font-semibold">{{ stats.problems.inProgress }}</dd></div>
                <div><dt class="text-xs text-[var(--color-text-soft)]">{{ t('problem.status.unresolved') }}</dt><dd class="font-semibold">{{ stats.problems.unresolved }}</dd></div>
                <div><dt class="text-xs text-[var(--color-text-soft)]">{{ t('admin.overview.verified') }}</dt><dd class="font-semibold">{{ stats.verifications.confirmed }}</dd></div>
                <div><dt class="text-xs text-[var(--color-text-soft)]">{{ t('admin.overview.suspended') }}</dt><dd class="font-semibold">{{ stats.users.suspended }}</dd></div>
              </dl>
            </section>
          </div>
        </div>

        <!-- 用户 -->
        <section v-else-if="tab === 'users'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-5">
          <form class="flex flex-wrap gap-2 mb-4" @submit.prevent="userQuery.page = 1; refresh()">
            <input v-model="userQuery.q" :placeholder="t('admin.users.search')" :class="inputClass" />
            <select v-model="userQuery.role" :class="inputClass">
              <option value="">{{ t('admin.users.allRoles') }}</option>
              <option value="user">user</option>
              <option value="moderator">moderator</option>
              <option value="admin">admin</option>
            </select>
            <select v-model="userQuery.status" :class="inputClass">
              <option value="">{{ t('admin.users.allStatuses') }}</option>
              <option value="active">active</option>
              <option value="suspended">suspended</option>
            </select>
            <button type="submit" class="px-3 py-1.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg">{{ t('actions.search') }}</button>
          </form>
          <p v-if="!users.length" class="py-8 text-center text-sm text-[var(--color-text-soft)]">{{ t('admin.users.empty') }}</p>
          <div v-else class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-left text-xs text-[var(--color-text-soft)] border-b border-[var(--color-border-soft)]">
                  <th class="py-2 pr-3">{{ t('admin.users.user') }}</th>
                  <th class="py-2 pr-3">{{ t('admin.users.role') }}</th>
                  <th class="py-2 pr-3">{{ t('admin.users.status') }}</th>
                  <th class="py-2 pr-3">{{ t('admin.users.joined') }}</th>
                  <th class="py-2">{{ t('admin.actions') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="user in users" :key="user.id" class="border-b border-[var(--color-border-soft)] last:border-0">
                  <td class="py-2.5 pr-3">
                    <RouterLink :to="`/users/${user.username}`" class="font-medium text-[var(--color-text)] hover:text-[var(--color-primary-600)]">{{ user.displayName }}</RouterLink>
                    <p class="text-xs text-[var(--color-text-soft)]">@{{ user.username }} · {{ user.email ?? '—' }}</p>
                  </td>
                  <td class="py-2.5 pr-3">
                    <select v-if="isAdmin && user.id !== auth.user?.id" :value="user.role" class="text-xs border border-[var(--color-border)] rounded-md px-1.5 py-1" @change="changeRole(user, $event)">
                      <option value="user">user</option>
                      <option value="moderator">moderator</option>
                      <option value="admin">admin</option>
                    </select>
                    <span v-else class="text-xs">{{ user.role }}</span>
                  </td>
                  <td class="py-2.5 pr-3">
                    <span class="text-xs px-2 py-0.5 rounded-full" :class="user.status === 'active' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'">{{ user.status }}</span>
                  </td>
                  <td class="py-2.5 pr-3 text-xs text-[var(--color-text-soft)]">{{ formatDate(user.createdAt, locale) }}</td>
                  <td class="py-2.5">
                    <button v-if="isAdmin && user.role !== 'admin' && user.status === 'active'" type="button" class="text-xs text-red-600 hover:underline" @click="suspend(user)">{{ t('admin.users.suspend') }}</button>
                    <button v-else-if="isAdmin && user.status === 'suspended'" type="button" class="text-xs text-green-700 hover:underline" @click="restore(user)">{{ t('admin.users.restore') }}</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="flex justify-end gap-2 mt-3 text-xs">
            <button type="button" class="px-2 py-1 border rounded disabled:opacity-40" :disabled="userPagination.page <= 1" @click="userQuery.page--; refresh()">{{ t('problems.previous') }}</button>
            <span class="px-2 py-1 text-[var(--color-text-soft)]">{{ userPagination.page }} / {{ userPagination.totalPages || 1 }}</span>
            <button type="button" class="px-2 py-1 border rounded disabled:opacity-40" :disabled="userPagination.page >= userPagination.totalPages" @click="userQuery.page++; refresh()">{{ t('problems.next') }}</button>
          </div>
        </section>

        <!-- 内容管理 -->
        <section v-else-if="tab === 'content'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-5">
          <form class="flex flex-wrap gap-2 mb-4" @submit.prevent="contentQuery.page = 1; refresh()">
            <select v-model="contentQuery.type" :class="inputClass">
              <option value="problem">{{ t('admin.content.type.problem') }}</option>
              <option value="solution">{{ t('admin.content.type.solution') }}</option>
              <option value="comment">{{ t('admin.content.type.comment') }}</option>
            </select>
            <select v-model="contentQuery.state" :class="inputClass">
              <option value="visible">{{ t('admin.content.state.visible') }}</option>
              <option value="hidden">{{ t('admin.content.state.hidden') }}</option>
            </select>
            <input v-model="contentQuery.q" :placeholder="t('actions.search')" :class="inputClass" />
            <button type="submit" class="px-3 py-1.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg">{{ t('actions.search') }}</button>
          </form>
          <p v-if="!content.length" class="py-8 text-center text-sm text-[var(--color-text-soft)]">{{ t('admin.content.empty') }}</p>
          <ul v-else class="divide-y divide-[var(--color-border-soft)]">
            <li v-for="row in content" :key="row.id" class="py-3 flex flex-wrap items-start gap-3">
              <div class="min-w-0 flex-1">
                <p class="text-sm font-medium text-[var(--color-text)] line-clamp-1">{{ row.title || row.excerpt }}</p>
                <p class="text-xs text-[var(--color-text-soft)] line-clamp-2">{{ row.excerpt }}</p>
                <p class="text-[11px] text-[var(--color-text-soft)] mt-1">@{{ row.authorUsername }} · {{ formatDate(row.createdAt, locale) }} · {{ t('admin.content.reports') }} {{ row.reportCount }}</p>
              </div>
              <button
                v-if="!row.deletedAt"
                type="button"
                class="shrink-0 px-2.5 py-1 text-xs text-red-600 border border-red-100 rounded-md hover:bg-red-50"
                @click="moderate(row, 'hide')"
              >
                {{ t('admin.content.hide') }}
              </button>
              <button
                v-else
                type="button"
                class="shrink-0 px-2.5 py-1 text-xs text-green-700 border border-green-100 rounded-md hover:bg-green-50"
                @click="moderate(row, 'restore')"
              >
                {{ t('admin.content.restore') }}
              </button>
            </li>
          </ul>
          <div class="flex justify-end gap-2 mt-3 text-xs">
            <button type="button" class="px-2 py-1 border rounded disabled:opacity-40" :disabled="contentPagination.page <= 1" @click="contentQuery.page--; refresh()">{{ t('problems.previous') }}</button>
            <span class="px-2 py-1 text-[var(--color-text-soft)]">{{ contentPagination.page }} / {{ contentPagination.totalPages || 1 }}</span>
            <button type="button" class="px-2 py-1 border rounded disabled:opacity-40" :disabled="contentPagination.page >= contentPagination.totalPages" @click="contentQuery.page++; refresh()">{{ t('problems.next') }}</button>
          </div>
        </section>

        <!-- 举报 -->
        <section v-else-if="tab === 'reports'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-5">
          <div class="flex gap-2 mb-4">
            <select v-model="reportStatus" :class="inputClass" @change="reportPagination.page = 1; refresh()">
              <option value="pending">pending</option>
              <option value="resolved">resolved</option>
              <option value="dismissed">dismissed</option>
            </select>
          </div>
          <p v-if="!reports.length" class="py-8 text-center text-sm text-[var(--color-text-soft)]">{{ t('admin.reports.empty') }}</p>
          <ul v-else class="divide-y divide-[var(--color-border-soft)]">
            <li v-for="row in reports" :key="row.id" class="py-3">
              <div class="flex flex-wrap items-start gap-3">
                <div class="min-w-0 flex-1">
                  <p class="text-sm text-[var(--color-text)]">{{ t(`reports.reasons.${row.reason}`) }} · <span class="text-[var(--color-text-soft)]">{{ row.targetType }}</span></p>
                  <p v-if="row.details" class="text-xs text-[var(--color-text-soft)] mt-0.5">{{ row.details }}</p>
                  <p class="text-[11px] text-[var(--color-text-soft)] mt-1">
                    @{{ row.reporter.username }} · {{ formatDate(row.createdAt, locale) }} · {{ row.status }}
                    <span v-if="row.resolutionNote"> · {{ row.resolutionNote }}</span>
                  </p>
                </div>
                <div v-if="row.status === 'pending'" class="flex gap-2">
                  <button type="button" class="px-2.5 py-1 text-xs text-white bg-[var(--color-primary-600)] rounded-md" @click="handleReport(row, 'resolve')">{{ t('admin.reports.resolve') }}</button>
                  <button type="button" class="px-2.5 py-1 text-xs border border-[var(--color-border)] rounded-md" @click="handleReport(row, 'dismiss')">{{ t('admin.reports.dismiss') }}</button>
                </div>
              </div>
            </li>
          </ul>
          <div class="flex justify-end gap-2 mt-3 text-xs">
            <button type="button" class="px-2 py-1 border rounded disabled:opacity-40" :disabled="reportPagination.page <= 1" @click="reportPagination.page--; refresh()">{{ t('problems.previous') }}</button>
            <span class="px-2 py-1 text-[var(--color-text-soft)]">{{ reportPagination.page }} / {{ reportPagination.totalPages || 1 }}</span>
            <button type="button" class="px-2 py-1 border rounded disabled:opacity-40" :disabled="reportPagination.page >= reportPagination.totalPages" @click="reportPagination.page++; refresh()">{{ t('problems.next') }}</button>
          </div>
        </section>

        <!-- 分类 -->
        <section v-else-if="tab === 'categories'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-5">
          <form v-if="isAdmin" class="flex flex-wrap gap-2 mb-4" @submit.prevent="addCategory">
            <input v-model="categoryForm.slug" :placeholder="t('admin.categories.slug')" :class="inputClass" />
            <input v-model="categoryForm.name" :placeholder="t('admin.categories.name')" :class="inputClass" />
            <button type="submit" class="px-3 py-1.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg">{{ t('admin.categories.add') }}</button>
          </form>
          <ul class="divide-y divide-[var(--color-border-soft)]">
            <li v-for="category in categories" :key="category.id" class="py-2.5 flex items-center gap-3">
              <FolderTree :size="14" class="text-[var(--color-text-soft)]" />
              <span class="text-sm text-[var(--color-text)] flex-1">{{ category.name }} <span class="text-xs text-[var(--color-text-soft)]">/{{ category.slug }}</span></span>
              <span class="text-xs text-[var(--color-text-soft)]">{{ t('admin.categories.usage') }} {{ category.problemCount }}</span>
              <button
                v-if="isAdmin"
                type="button"
                class="px-2 py-0.5 text-xs rounded-md border"
                :class="category.isActive ? 'border-green-100 text-green-700' : 'border-[var(--color-border)] text-[var(--color-text-soft)]'"
                @click="toggleCategory(category)"
              >
                {{ category.isActive ? t('admin.categories.active') : t('admin.categories.inactive') }}
              </button>
            </li>
          </ul>
        </section>

        <!-- 标签 -->
        <section v-else-if="tab === 'tags'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-5">
          <form v-if="isAdmin" class="flex flex-wrap gap-2 mb-4" @submit.prevent="addTag">
            <input v-model="tagForm.slug" :placeholder="t('admin.categories.slug')" :class="inputClass" />
            <input v-model="tagForm.name" :placeholder="t('admin.categories.name')" :class="inputClass" />
            <button type="submit" class="px-3 py-1.5 text-sm font-medium text-white bg-[var(--color-primary-600)] rounded-lg">{{ t('admin.tags.add') }}</button>
          </form>
          <div v-if="isAdmin" class="flex flex-wrap items-center gap-2 mb-4 p-3 rounded-lg bg-[var(--color-bg-soft)]">
            <Tags :size="14" class="text-[var(--color-text-soft)]" />
            <select v-model="mergeForm.source" :class="inputClass">
              <option value="">{{ t('admin.tags.source') }}</option>
              <option v-for="tag in tags" :key="tag.id" :value="tag.id">{{ tag.name }} ({{ tag.usageCount }})</option>
            </select>
            <span class="text-xs text-[var(--color-text-soft)]">→</span>
            <select v-model="mergeForm.target" :class="inputClass">
              <option value="">{{ t('admin.tags.target') }}</option>
              <option v-for="tag in tags" :key="tag.id" :value="tag.id">{{ tag.name }} ({{ tag.usageCount }})</option>
            </select>
            <button type="button" class="px-3 py-1.5 text-sm border border-[var(--color-border)] rounded-lg" @click="mergeSelected">{{ t('admin.tags.merge') }}</button>
          </div>
          <p v-if="!tags.length" class="py-8 text-center text-sm text-[var(--color-text-soft)]">{{ t('admin.tags.empty') }}</p>
          <ul v-else class="flex flex-wrap gap-2">
            <li v-for="tag in tags" :key="tag.id" class="px-2.5 py-1 text-xs rounded-full bg-[var(--color-bg-soft)] text-[var(--color-text-soft)]">
              {{ tag.name }} · {{ tag.usageCount }}
            </li>
          </ul>
        </section>

        <!-- 注销申请 -->
        <section v-else-if="tab === 'deletion'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl p-5">
          <p v-if="!deletions.length" class="py-8 text-center text-sm text-[var(--color-text-soft)]">{{ t('admin.deletion.empty') }}</p>
          <ul v-else class="divide-y divide-[var(--color-border-soft)]">
            <li v-for="request in deletions" :key="request.id" class="py-3 flex flex-wrap items-center gap-3">
              <UserX :size="14" class="text-red-500" />
              <div class="min-w-0 flex-1">
                <p class="text-sm text-[var(--color-text)]">@{{ request.username }} · {{ request.email }}</p>
                <p class="text-xs text-[var(--color-text-soft)]">{{ request.reason || '—' }} · {{ formatDate(request.createdAt, locale) }}</p>
              </div>
              <button type="button" class="px-2.5 py-1 text-xs text-white bg-red-600 rounded-md" @click="completeDeletion(request.id)">{{ t('admin.deletion.complete') }}</button>
            </li>
          </ul>
        </section>

        <!-- Global Problem Discovery -->
        <section v-else-if="tab === 'discovery'" class="bg-white border border-[var(--color-border-soft)] rounded-2xl overflow-hidden">
          <AdminDiscovery />
        </section>
      </template>
    </div>
  </div>
</template>
