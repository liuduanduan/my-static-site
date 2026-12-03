<script setup lang="ts">
/**
 * AdminDiscovery.vue — Admin 后台 Discovery 完整运营后台
 * 6 Tabs：Sources / Imports / Contents / Complaints / Service Requests / Analytics
 */
import { ref, onMounted } from 'vue'
import {
  fetchAdminDiscoverySources, toggleDiscoverySource,
  triggerDiscovery,
  fetchAdminDiscoveryImports, reviewDiscoveryImport, dismissDiscoveryImport,
  manualDiscoveryEntry,
  fetchAdminDiscoveryIngestion,
  fetchAdminDiscoveryContents, fetchAdminDiscoveryContent,
  updateDiscoveryContent, classifyDiscoveryContent, translateDiscoveryContent,
  recordLicenseProofOnContent, publishDiscoveryContent, hideDiscoveryContent,
  takedownDiscoveryContent, restoreDiscoveryContent, approveImportAsContent,
  fetchAdminDiscoveryContentVersions, fetchAdminDiscoveryContentTranslations,
  fetchAdminDiscoveryContentLicenses, fetchAdminDiscoveryContentStatusLogs,
  fetchAdminDiscoveryComplaints, handleDiscoveryComplaint,
  fetchAdminDiscoveryServiceRequests, handleDiscoveryServiceRequest,
  fetchAdminDiscoveryStatsOverview,
} from '../../api/admin-discovery'
import type {
  DiscoverySourceRow, DiscoveryImportRow, DiscoveryIngestionRow,
  DiscoveryContentRow, DiscoveryVersionRow, DiscoveryTranslationRow, DiscoveryLicenseRow,
  DiscoveryComplaintRow, DiscoveryServiceRequestRow, DiscoveryStatsOverview,
  DiscoveryStatusLogRow,
} from '../../api/admin-discovery'

// ============ Tab 定义 ============

type TabKey = 'sources' | 'imports' | 'contents' | 'complaints' | 'service_requests' | 'analytics'
const currentTab = ref<TabKey>('sources')
const tabs: Array<{ key: TabKey; label: string }> = [
  { key: 'sources', label: '来源管理' },
  { key: 'imports', label: '导入审核' },
  { key: 'contents', label: '内容管理' },
  { key: 'complaints', label: '投诉处理' },
  { key: 'service_requests', label: '服务请求' },
  { key: 'analytics', label: '数据总览' },
]

// ============ 通用 badge 辅助 ============

function statusBadgeClass(status: string): string {
  const s = String(status || '').toLowerCase()
  if (['published', 'approved', 'completed', 'allowed', 'resolved'].includes(s)) return 'bg-green-100 text-green-700'
  if (['discovered', 'pending', 'investigating', 'open'].includes(s)) return 'bg-amber-100 text-amber-700'
  if (['rejected', 'prohibited', 'failed', 'takedown', 'taken_down'].includes(s)) return 'bg-red-100 text-red-700'
  if (['hidden', 'cancelled', 'closed', 'restricted'].includes(s)) return 'bg-slate-200 text-slate-600'
  if (['in_progress', 'partially'].includes(s)) return 'bg-blue-100 text-blue-700'
  return 'bg-slate-100 text-slate-600'
}

// ============================================================
// 1. SOURCES
// ============================================================

const sources = ref<DiscoverySourceRow[]>([])
const loadingSources = ref(false)

async function loadSources() {
  loadingSources.value = true
  try { sources.value = (await fetchAdminDiscoverySources()).sources } finally { loadingSources.value = false }
}

async function handleToggle(source: DiscoverySourceRow) {
  await toggleDiscoverySource(source.id, !source.enabled)
  await loadSources()
}

async function handleTrigger(source: DiscoverySourceRow) {
  if (source.permissionStatus === 'prohibited') {
    alert(`来源 ${source.sourceName} 是 prohibited 状态，禁止采集`)
    return
  }
  const maxItems = Number(prompt('本次采集数量（1–100，默认 20）', '20') || '20')
  await triggerDiscovery(source.id, { max_items: Math.min(Math.max(maxItems, 1), 100) })
  alert('采集完成，已写入候选导入记录。请审核后再发布。')
  await loadImports()
}

// Ingestion 历史查看
const showIngestionDialog = ref(false)
const ingestionRows = ref<DiscoveryIngestionRow[]>([])
const loadingIngestion = ref(false)
async function openIngestionHistory() {
  showIngestionDialog.value = true
  loadingIngestion.value = true
  try {
    ingestionRows.value = (await fetchAdminDiscoveryIngestion({ page: 1, limit: 30 } as any)).items
  } finally { loadingIngestion.value = false }
}

// ============================================================
// 2. IMPORTS
// ============================================================

const imports = ref<DiscoveryImportRow[]>([])
const loadingImports = ref(false)
const reviewFilter = ref('')

async function loadImports() {
  loadingImports.value = true
  try {
    imports.value = (await fetchAdminDiscoveryImports({
      page: 1, limit: 50,
      ...(reviewFilter.value ? { review_status: reviewFilter.value } : {}),
    } as any)).items
  } finally { loadingImports.value = false }
}

async function handleReview(imp: DiscoveryImportRow, decision: 'approve' | 'reject') {
  if (decision === 'approve') {
    const mode = prompt('导入模式：link_only / full / translated', 'link_only') as any
    await reviewDiscoveryImport(imp.id, 'approve', { import_mode: mode })
  } else {
    const reason = prompt('拒绝原因（可选）') || undefined
    await reviewDiscoveryImport(imp.id, 'reject', { reason })
  }
  await loadImports()
}

async function handleDismiss(imp: DiscoveryImportRow) {
  const reason = prompt('下架原因')
  if (!reason) return
  await dismissDiscoveryImport(imp.id, reason)
  await loadImports()
}

// Approve as Content 弹窗
const approveDialogFor = ref<DiscoveryImportRow | null>(null)
const approveContentType = ref('raw_external')
const approveImportMode = ref('link_only')
async function confirmApproveAsContent() {
  if (!approveDialogFor.value) return
  await approveImportAsContent(approveDialogFor.value.id, approveContentType.value, approveImportMode.value)
  alert('已转为 Content，请到 Contents tab 检查并发布。')
  approveDialogFor.value = null
  await loadImports()
}

// Manual Entry
async function handleManualSubmit(e: Event) {
  e.preventDefault()
  const form = e.target as HTMLFormElement
  const fd = new FormData(form)
  await manualDiscoveryEntry({
    source_type: (fd.get('source_type') as any) || 'other',
    source_url: String(fd.get('source_url') ?? ''),
    source_post_id: String(fd.get('source_post_id') ?? ''),
    title: String(fd.get('title') ?? ''),
    summary: String(fd.get('summary') ?? '') || undefined,
    source_author: String(fd.get('source_author') ?? '') || undefined,
    content_license: String(fd.get('content_license') ?? '') || undefined,
    import_mode: (fd.get('import_mode') as any) || 'link_only',
  })
  alert('手工录入完成，状态 pending，审核后发布。')
  form.reset()
  await loadImports()
}
// manual 是否显示
const showManual = ref(false)

// ============================================================
// 3. CONTENTS
// ============================================================

const contents = ref<DiscoveryContentRow[]>([])
const loadingContents = ref(false)
const contentFilterStatus = ref('')
const contentFilterPermission = ref('')
const contentFilterCategory = ref('')
const contentFilterQ = ref('')

async function loadContents() {
  loadingContents.value = true
  try {
    const query: Record<string, unknown> = { page: 1, limit: 50 }
    if (contentFilterStatus.value) query.content_status = contentFilterStatus.value
    if (contentFilterPermission.value) query.permission_status = contentFilterPermission.value
    if (contentFilterCategory.value) query.category_slug = contentFilterCategory.value
    if (contentFilterQ.value) query.q = contentFilterQ.value
    contents.value = (await fetchAdminDiscoveryContents(query)).items
  } finally { loadingContents.value = false }
}

async function handlePublishContent(c: DiscoveryContentRow) {
  await publishDiscoveryContent(c.id)
  alert('已发布')
  await loadContents()
}
async function handleHideContent(c: DiscoveryContentRow) {
  const reason = prompt('下架原因')
  if (!reason) return
  await hideDiscoveryContent(c.id, reason)
  alert('已下架')
  await loadContents()
}
async function handleTakedownContent(c: DiscoveryContentRow) {
  const reason = prompt('Takedown 原因')
  if (!reason) return
  await takedownDiscoveryContent(c.id, reason)
  alert('已 Takedown')
  await loadContents()
}

// ContentEditor Dialog
const editorFor = ref<DiscoveryContentRow | null>(null)
const editorLoading = ref(false)
const editorSaving = ref(false)

// 编辑表单副本
const editForm = ref<{
  title: string; slug: string; categorySlug: string; tags: string;
  metaDescription: string; isFeatured: boolean;
  body: string; editedBody: string; originalBody: string;
}>({ title: '', slug: '', categorySlug: '', tags: '', metaDescription: '', isFeatured: false, body: '', editedBody: '', originalBody: '' })

// 详情聚合数据
const editorVersions = ref<DiscoveryVersionRow[]>([])
const editorTranslations = ref<DiscoveryTranslationRow[]>([])
const editorLicenses = ref<DiscoveryLicenseRow[]>([])
const editorStatusLogs = ref<DiscoveryStatusLogRow[]>([])

// Translation 表单
const newTrLang = ref('en')
const newTrTitle = ref('')
const newTrBody = ref('')
const newTrAI = ref(0)

// License 表单
const newLicProofType = ref('')
const newLicProofUrl = ref('')
const newLicProofText = ref('')

async function openContentEditor(c: DiscoveryContentRow) {
  editorFor.value = c
  editorLoading.value = true
  try {
    const { content } = await fetchAdminDiscoveryContent(c.id)
    editForm.value = {
      title: content.title ?? '',
      slug: content.slug ?? '',
      categorySlug: content.categorySlug ?? '',
      tags: Array.isArray(content.tags) ? content.tags.join(', ') : String(content.tags ?? ''),
      metaDescription: content.metaDescription ?? '',
      isFeatured: !!content.isFeatured,
      body: content.body ?? '',
      editedBody: content.editedBody ?? '',
      originalBody: content.originalBody ?? '',
    }
    const [vers, trs, lics, logs] = await Promise.all([
      fetchAdminDiscoveryContentVersions(c.id).catch(() => []),
      fetchAdminDiscoveryContentTranslations(c.id).catch(() => []),
      fetchAdminDiscoveryContentLicenses(c.id).catch(() => []),
      fetchAdminDiscoveryContentStatusLogs(c.id).catch(() => []),
    ])
    editorVersions.value = vers as DiscoveryVersionRow[]
    editorTranslations.value = trs as DiscoveryTranslationRow[]
    editorLicenses.value = lics as DiscoveryLicenseRow[]
    editorStatusLogs.value = logs as DiscoveryStatusLogRow[]
  } finally { editorLoading.value = false }
}

async function saveContentEditor() {
  if (!editorFor.value) return
  editorSaving.value = true
  try {
    const tagsArr = editForm.value.tags.split(',').map(s => s.trim()).filter(Boolean)
    await updateDiscoveryContent(editorFor.value.id, {
      title: editForm.value.title,
      slug: editForm.value.slug,
      category_slug: editForm.value.categorySlug || null,
      tags: tagsArr,
      meta_description: editForm.value.metaDescription || null,
      is_featured: editForm.value.isFeatured ? 1 : 0,
      body: editForm.value.body,
      edited_body: editForm.value.editedBody || null,
      original_body: editForm.value.originalBody || null,
    })
    alert('已保存基本信息')
    await openContentEditor(editorFor.value)
    await loadContents()
  } finally { editorSaving.value = false }
}

async function editorPublish() {
  if (!editorFor.value) return
  await publishDiscoveryContent(editorFor.value.id)
  alert('已发布')
  await openContentEditor(editorFor.value); await loadContents()
}
async function editorHide() {
  if (!editorFor.value) return
  const r = prompt('Hide 原因'); if (!r) return
  await hideDiscoveryContent(editorFor.value.id, r)
  alert('已下架')
  await openContentEditor(editorFor.value); await loadContents()
}
async function editorTakedown() {
  if (!editorFor.value) return
  const r = prompt('Takedown 原因'); if (!r) return
  await takedownDiscoveryContent(editorFor.value.id, r)
  alert('已 Takedown')
  await openContentEditor(editorFor.value); await loadContents()
}
async function editorRestore() {
  if (!editorFor.value) return
  await restoreDiscoveryContent(editorFor.value.id)
  alert('已 Restore')
  await openContentEditor(editorFor.value); await loadContents()
}

async function addTranslation() {
  if (!editorFor.value) return
  await translateDiscoveryContent(editorFor.value.id, newTrLang.value, newTrTitle.value || undefined, newTrBody.value || undefined, newTrAI.value)
  newTrTitle.value = ''; newTrBody.value = ''
  alert('翻译已添加')
  editorTranslations.value = (await fetchAdminDiscoveryContentTranslations(editorFor.value.id).catch(() => [])) as DiscoveryTranslationRow[]
}

async function addLicense() {
  if (!editorFor.value) return
  if (!newLicProofType.value) { alert('proof_type 必填'); return }
  await recordLicenseProofOnContent(editorFor.value.id, {
    proof_type: newLicProofType.value,
    proof_url: newLicProofUrl.value || undefined,
    proof_text: newLicProofText.value || undefined,
  })
  newLicProofType.value = ''; newLicProofUrl.value = ''; newLicProofText.value = ''
  alert('许可已记录')
  editorLicenses.value = (await fetchAdminDiscoveryContentLicenses(editorFor.value.id).catch(() => [])) as DiscoveryLicenseRow[]
}

async function quickClassify(c: DiscoveryContentRow) {
  const cat = prompt('category_slug：', c.categorySlug || '') || ''
  if (!cat) return
  await classifyDiscoveryContent(c.id, cat, [])
  await loadContents()
}

// ============================================================
// 4. COMPLAINTS
// ============================================================

const complaints = ref<DiscoveryComplaintRow[]>([])
const loadingComplaints = ref(false)
const complaintStatusFilter = ref('')
const complaintContentsMap = ref<Record<string, DiscoveryContentRow>>({})

async function loadComplaints() {
  loadingComplaints.value = true
  try {
    const query: Record<string, unknown> = { page: 1, limit: 50 }
    if (complaintStatusFilter.value) query.status = complaintStatusFilter.value
    const rows = (await fetchAdminDiscoveryComplaints(query)).items
    complaints.value = rows
    // 预取关联内容
    const missing = rows
      .filter(r => r.contentId && !complaintContentsMap.value[r.contentId])
      .map(r => r.contentId)
    for (const cid of missing) {
      try {
        const { content } = await fetchAdminDiscoveryContent(cid)
        complaintContentsMap.value[cid] = content
      } catch { /* ignore */ }
    }
  } finally { loadingComplaints.value = false }
}

async function handleComplaintAction(c: DiscoveryComplaintRow, status: string) {
  const note = prompt(`将投诉状态改为 ${status}，可附 handling_action（可选）`)
  await handleDiscoveryComplaint(c.id, status, note || undefined)
  let autoTakedown = false
  if (status === 'resolved' && confirm('是否同时下架该内容？')) autoTakedown = true
  if (autoTakedown) {
    const r = prompt('Takedown 原因', 'complaint_resolved') || 'complaint_resolved'
    try { await takedownDiscoveryContent(c.contentId, r) } catch { /* ignore */ }
  }
  alert('已处理')
  await loadComplaints()
  await loadContents()
}

// ============================================================
// 5. SERVICE REQUESTS
// ============================================================

const serviceRequests = ref<DiscoveryServiceRequestRow[]>([])
const loadingServiceRequests = ref(false)
const srStatusFilter = ref('')
const srContentsMap = ref<Record<string, DiscoveryContentRow>>({})

async function loadServiceRequests() {
  loadingServiceRequests.value = true
  try {
    const query: Record<string, unknown> = { page: 1, limit: 50 }
    if (srStatusFilter.value) query.status = srStatusFilter.value
    const rows = (await fetchAdminDiscoveryServiceRequests(query)).items
    serviceRequests.value = rows
    const missing = rows
      .filter(r => r.contentId && !srContentsMap.value[r.contentId])
      .map(r => r.contentId)
    for (const cid of missing) {
      try {
        const { content } = await fetchAdminDiscoveryContent(cid)
        srContentsMap.value[cid] = content
      } catch { /* ignore */ }
    }
  } finally { loadingServiceRequests.value = false }
}

async function handleSRStatus(sr: DiscoveryServiceRequestRow, status: string) {
  await handleDiscoveryServiceRequest(sr.id, status)
  alert('已更新')
  await loadServiceRequests()
}

// ============================================================
// 6. ANALYTICS
// ============================================================

const statsOverview = ref<DiscoveryStatsOverview | null>(null)
const loadingStats = ref(false)

async function loadStats() {
  loadingStats.value = true
  try {
    statsOverview.value = await fetchAdminDiscoveryStatsOverview()
  } finally { loadingStats.value = false }
}

// 柱状图辅助：按数量归一化为 0-100
function barMax(items: Array<{ count: number }> | undefined): number {
  if (!items || items.length === 0) return 1
  return Math.max(...items.map(i => i.count), 1)
}

onMounted(async () => {
  await Promise.allSettled([
    loadSources(),
    loadImports(),
    loadContents(),
    loadComplaints(),
    loadServiceRequests(),
    loadStats(),
  ])
})
</script>

<template>
  <div class="p-4">
    <h2 class="text-xl font-bold mb-4">Global Problem Discovery</h2>

    <!-- Tabs -->
    <div class="flex gap-2 mb-4 border-b border-slate-200 flex-wrap">
      <button v-for="t in tabs" :key="t.key"
        @click="currentTab = t.key"
        :class="['px-3 py-1.5 text-sm font-medium border-b-2 transition',
                 currentTab === t.key ? 'border-blue-500 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-700']">
        {{ t.label }}
      </button>
    </div>

    <!-- ============ SOURCES ============ -->
    <div v-if="currentTab === 'sources'">
      <div class="mb-3 flex items-center gap-2">
        <button @click="openIngestionHistory"
          class="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">
          🕒 查看采集历史（Ingestion）
        </button>
        <button @click="loadSources" class="text-xs px-2 py-1 bg-slate-100 rounded">刷新</button>
      </div>
      <div v-if="loadingSources" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">来源</th>
              <th class="px-3 py-2">类型</th>
              <th class="px-3 py-2">权限状态</th>
              <th class="px-3 py-2">启用</th>
              <th class="px-3 py-2">最后采集</th>
              <th class="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in sources" :key="s.id" class="border-t border-slate-100">
              <td class="px-3 py-2">{{ s.sourceName }}
                <a :href="s.websiteUrl" target="_blank" class="ml-2 text-blue-500 text-xs">🔗</a>
              </td>
              <td class="px-3 py-2">{{ s.sourceType }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs font-medium', statusBadgeClass(s.permissionStatus)]">
                  {{ s.permissionStatus }}
                </span>
              </td>
              <td class="px-3 py-2">{{ s.enabled ? '✅' : '—' }}</td>
              <td class="px-3 py-2 text-xs text-slate-500">{{ s.lastCheckedAt ? new Date(s.lastCheckedAt).toLocaleString() : '—' }}</td>
              <td class="px-3 py-2 flex gap-2 flex-wrap">
                <button @click="handleToggle(s)" class="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">
                  {{ s.enabled ? '停用' : '启用' }}
                </button>
                <button v-if="s.permissionStatus !== 'prohibited'"
                  @click="handleTrigger(s)"
                  class="text-xs px-2 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded">
                  触发发现
                </button>
              </td>
            </tr>
            <tr v-if="sources.length === 0">
              <td colspan="6" class="px-3 py-4 text-center text-slate-400">暂无来源。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============ INGESTION HISTORY DIALOG ============ -->
    <div v-if="showIngestionDialog"
      class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"
      @click.self="showIngestionDialog = false">
      <div class="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[80vh] flex flex-col">
        <div class="px-4 py-3 border-b flex items-center justify-between">
          <h3 class="font-bold">最近采集历史</h3>
          <button @click="showIngestionDialog = false" class="text-slate-500 hover:text-slate-800">✕</button>
        </div>
        <div class="flex-1 overflow-auto p-4">
          <div v-if="loadingIngestion" class="text-slate-500 text-sm">加载中…</div>
          <table v-else class="w-full text-sm">
            <thead class="bg-slate-50 text-left">
              <tr>
                <th class="px-3 py-2">来源</th>
                <th class="px-3 py-2">状态</th>
                <th class="px-3 py-2">采集/总数/拒绝</th>
                <th class="px-3 py-2">耗时</th>
                <th class="px-3 py-2">时间</th>
                <th class="px-3 py-2">错误</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in ingestionRows" :key="row.id" class="border-t border-slate-100">
                <td class="px-3 py-2">{{ row.source?.sourceName || row.sourceId }}</td>
                <td class="px-3 py-2">
                  <span :class="['px-2 py-0.5 rounded text-xs font-medium', statusBadgeClass(row.status)]">{{ row.status }}</span>
                </td>
                <td class="px-3 py-2 text-xs">{{ row.itemsCollected ?? '—' }} / {{ row.itemsTotal ?? '—' }} / {{ row.itemsRejected ?? '—' }}</td>
                <td class="px-3 py-2 text-xs">{{ row.durationMs ?? '—' }} ms</td>
                <td class="px-3 py-2 text-xs">{{ new Date(row.triggeredAt).toLocaleString() }}</td>
                <td class="px-3 py-2 text-xs text-red-600 truncate max-w-[200px]">{{ row.errorMessage || '—' }}</td>
              </tr>
              <tr v-if="ingestionRows.length === 0">
                <td colspan="6" class="px-3 py-4 text-center text-slate-400">暂无采集记录。</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ============ IMPORTS ============ -->
    <div v-if="currentTab === 'imports'">
      <div class="mb-3 flex items-center gap-2 flex-wrap">
        <select v-model="reviewFilter" class="text-sm border rounded px-2 py-1">
          <option value="">全部状态</option>
          <option value="pending">待审核</option>
          <option value="approved">已通过</option>
          <option value="rejected">已拒绝</option>
          <option value="dismissed">已下架</option>
        </select>
        <button @click="loadImports" class="text-xs px-2 py-1 bg-slate-100 rounded">刷新</button>
        <button @click="showManual = !showManual" class="text-xs px-2 py-1 bg-slate-100 rounded">
          {{ showManual ? '关闭' : '+' }} 手工录入
        </button>
      </div>

      <div v-if="showManual" class="mb-4 border border-slate-200 rounded p-4 bg-slate-50">
        <form @submit="handleManualSubmit" class="max-w-xl space-y-3 text-sm">
          <div>
            <label class="block text-xs text-slate-600 mb-1">来源类型</label>
            <select name="source_type" class="w-full border rounded px-2 py-1.5">
              <option value="zhihu">知乎（人工录入）</option>
              <option value="github_issues">GitHub Issues（人工录入）</option>
              <option value="other">其他</option>
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-600 mb-1">原始 URL *</label>
              <input name="source_url" required class="w-full border rounded px-2 py-1.5" />
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">来源帖子 ID *</label>
              <input name="source_post_id" required class="w-full border rounded px-2 py-1.5" />
            </div>
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">标题 *</label>
            <input name="title" required class="w-full border rounded px-2 py-1.5" />
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">来源作者</label>
            <input name="source_author" class="w-full border rounded px-2 py-1.5" />
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">简短摘要</label>
            <textarea name="summary" rows="2" class="w-full border rounded px-2 py-1.5"></textarea>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs text-slate-600 mb-1">内容许可</label>
              <input name="content_license" class="w-full border rounded px-2 py-1.5" placeholder="如 CC BY-SA 4.0" />
            </div>
            <div>
              <label class="block text-xs text-slate-600 mb-1">导入模式</label>
              <select name="import_mode" class="w-full border rounded px-2 py-1.5">
                <option value="link_only">link_only</option>
                <option value="full">full</option>
              </select>
            </div>
          </div>
          <button type="submit" class="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded text-sm">提交录入</button>
        </form>
      </div>

      <div v-if="loadingImports" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">标题 / 来源</th>
              <th class="px-3 py-2">权限</th>
              <th class="px-3 py-2">许可</th>
              <th class="px-3 py-2">审核状态</th>
              <th class="px-3 py-2">采集时间</th>
              <th class="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="imp in imports" :key="imp.id" class="border-t border-slate-100">
              <td class="px-3 py-2">
                <a :href="imp.sourceUrl" target="_blank" class="text-blue-500 hover:underline">
                  {{ imp.sourceTitle || '(无标题)' }}
                </a>
                <div class="text-xs text-slate-400">{{ imp.sourceAuthor || '匿名' }}</div>
              </td>
              <td class="px-3 py-2">{{ imp.importMode }}</td>
              <td class="px-3 py-2 text-xs">{{ imp.contentLicense || '—' }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs font-medium', statusBadgeClass(imp.reviewStatus)]">
                  {{ imp.reviewStatus }}
                </span>
              </td>
              <td class="px-3 py-2 text-xs">{{ new Date(imp.collectedAt).toLocaleDateString() }}</td>
              <td class="px-3 py-2 flex gap-2 flex-wrap">
                <template v-if="imp.reviewStatus === 'pending'">
                  <button @click="handleReview(imp, 'approve')"
                    class="text-xs px-2 py-1 bg-green-500 hover:bg-green-600 text-white rounded">通过</button>
                  <button @click="handleReview(imp, 'reject')"
                    class="text-xs px-2 py-1 bg-red-500 hover:bg-red-600 text-white rounded">拒绝</button>
                </template>
                <button v-if="imp.reviewStatus === 'pending' || imp.reviewStatus === 'approved'"
                  @click="approveDialogFor = imp"
                  class="text-xs px-2 py-1 bg-purple-500 hover:bg-purple-600 text-white rounded">
                  ✨ 转为 Content
                </button>
                <button v-if="imp.reviewStatus === 'approved'"
                  @click="handleDismiss(imp)"
                  class="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">下架</button>
              </td>
            </tr>
            <tr v-if="imports.length === 0">
              <td colspan="6" class="px-3 py-4 text-center text-slate-400">暂无候选导入。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============ APPROVE AS CONTENT DIALOG ============ -->
    <div v-if="approveDialogFor"
      class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"
      @click.self="approveDialogFor = null">
      <div class="bg-white rounded-lg shadow-xl max-w-md w-full p-4">
        <h3 class="font-bold mb-3">转为 Content</h3>
        <p class="text-xs text-slate-500 mb-3 truncate">{{ approveDialogFor.sourceTitle || approveDialogFor.sourceUrl }}</p>
        <div class="space-y-3 text-sm">
          <div>
            <label class="block text-xs text-slate-600 mb-1">Content Type</label>
            <select v-model="approveContentType" class="w-full border rounded px-2 py-1.5">
              <option value="raw_external">raw_external</option>
              <option value="imported_external">imported_external</option>
              <option value="solvedited">solvedited</option>
            </select>
          </div>
          <div>
            <label class="block text-xs text-slate-600 mb-1">Import Mode</label>
            <select v-model="approveImportMode" class="w-full border rounded px-2 py-1.5">
              <option value="link_only">link_only</option>
              <option value="full">full</option>
              <option value="translated">translated</option>
            </select>
          </div>
        </div>
        <div class="flex justify-end gap-2 mt-4">
          <button @click="approveDialogFor = null" class="text-xs px-3 py-1.5 bg-slate-100 rounded">取消</button>
          <button @click="confirmApproveAsContent"
            class="text-xs px-3 py-1.5 bg-purple-500 hover:bg-purple-600 text-white rounded">确认</button>
        </div>
      </div>
    </div>

    <!-- ============ CONTENTS ============ -->
    <div v-if="currentTab === 'contents'">
      <div class="mb-3 flex items-center gap-2 flex-wrap">
        <select v-model="contentFilterStatus" class="text-sm border rounded px-2 py-1">
          <option value="">全部状态</option>
          <option value="discovered">discovered</option>
          <option value="approved">approved</option>
          <option value="published">published</option>
          <option value="hidden">hidden</option>
          <option value="takedown">takedown</option>
        </select>
        <select v-model="contentFilterPermission" class="text-sm border rounded px-2 py-1">
          <option value="">全部权限</option>
          <option value="link_only">link_only</option>
          <option value="full">full</option>
          <option value="translated">translated</option>
          <option value="pending_review">pending_review</option>
        </select>
        <input v-model="contentFilterCategory" placeholder="category slug" class="text-sm border rounded px-2 py-1 w-32" />
        <input v-model="contentFilterQ" placeholder="搜索标题" class="text-sm border rounded px-2 py-1 w-40" />
        <button @click="loadContents" class="text-xs px-2 py-1 bg-blue-500 text-white rounded">查询</button>
        <button @click="contentFilterStatus=''; contentFilterPermission=''; contentFilterCategory=''; contentFilterQ=''; loadContents()"
          class="text-xs px-2 py-1 bg-slate-100 rounded">重置</button>
      </div>

      <div v-if="loadingContents" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">标题 / Slug</th>
              <th class="px-3 py-2">来源</th>
              <th class="px-3 py-2">状态</th>
              <th class="px-3 py-2">权限</th>
              <th class="px-3 py-2">发布时间</th>
              <th class="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in contents" :key="c.id" class="border-t border-slate-100">
              <td class="px-3 py-2">
                <div class="font-medium truncate max-w-[280px]">{{ c.title }}</div>
                <div class="text-xs text-slate-400">{{ c.slug }}</div>
              </td>
              <td class="px-3 py-2 text-xs">{{ c.source?.sourceName || c.contentType || '—' }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs font-medium', statusBadgeClass(c.contentStatus)]">{{ c.contentStatus }}</span>
              </td>
              <td class="px-3 py-2 text-xs">{{ c.permissionStatus }}</td>
              <td class="px-3 py-2 text-xs">{{ c.publishedAt ? new Date(c.publishedAt).toLocaleDateString() : '—' }}</td>
              <td class="px-3 py-2 flex gap-2 flex-wrap">
                <button @click="openContentEditor(c)"
                  class="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">详情</button>
                <button v-if="c.contentStatus === 'discovered' || c.contentStatus === 'approved'"
                  @click="handlePublishContent(c)"
                  class="text-xs px-2 py-1 bg-green-500 hover:bg-green-600 text-white rounded">发布</button>
                <button v-if="c.contentStatus === 'published'"
                  @click="handleHideContent(c)"
                  class="text-xs px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded">下架</button>
                <button v-if="c.contentStatus !== 'takedown'"
                  @click="handleTakedownContent(c)"
                  class="text-xs px-2 py-1 bg-red-500 hover:bg-red-600 text-white rounded">Takedown</button>
                <button @click="quickClassify(c)" class="text-xs px-2 py-1 bg-slate-100 rounded">分类</button>
              </td>
            </tr>
            <tr v-if="contents.length === 0">
              <td colspan="6" class="px-3 py-4 text-center text-slate-400">暂无内容。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============ CONTENT EDITOR DIALOG ============ -->
    <div v-if="editorFor"
      class="fixed inset-0 bg-black/50 z-50 flex items-center justify-center"
      @click.self="editorFor = null">
      <div class="bg-white rounded-lg shadow-xl max-w-5xl w-full max-h-[90vh] flex flex-col">
        <div class="px-4 py-3 border-b flex items-center justify-between">
          <h3 class="font-bold">Content Editor — {{ editorFor.title }}</h3>
          <button @click="editorFor = null" class="text-slate-500 hover:text-slate-800">✕</button>
        </div>
        <div class="flex-1 overflow-auto p-4 space-y-5 text-sm">
          <div v-if="editorLoading" class="text-slate-500 text-sm">加载中…</div>
          <template v-else>
            <!-- 基本信息 -->
            <section>
              <h4 class="font-semibold text-xs text-slate-600 uppercase mb-2">基本信息</h4>
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Title</label>
                  <input v-model="editForm.title" class="w-full border rounded px-2 py-1.5" />
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Slug</label>
                  <input v-model="editForm.slug" class="w-full border rounded px-2 py-1.5" />
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Category Slug</label>
                  <input v-model="editForm.categorySlug" class="w-full border rounded px-2 py-1.5" placeholder="如 ai-tools" />
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">Tags（逗号分隔）</label>
                  <input v-model="editForm.tags" class="w-full border rounded px-2 py-1.5" placeholder="tag1, tag2" />
                </div>
                <div class="col-span-2">
                  <label class="block text-xs text-slate-600 mb-1">Meta Description</label>
                  <textarea v-model="editForm.metaDescription" rows="2" class="w-full border rounded px-2 py-1.5"></textarea>
                </div>
                <div class="col-span-2">
                  <label class="inline-flex items-center gap-2 text-xs text-slate-600">
                    <input type="checkbox" v-model="editForm.isFeatured" /> is_featured
                  </label>
                </div>
              </div>
            </section>

            <!-- Body 三字段 -->
            <section>
              <h4 class="font-semibold text-xs text-slate-600 uppercase mb-2">Body 字段</h4>
              <div class="space-y-3">
                <div>
                  <label class="block text-xs text-slate-600 mb-1">body（原文）</label>
                  <textarea v-model="editForm.body" rows="3" class="w-full border rounded px-2 py-1.5 font-mono text-xs"></textarea>
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">edited_body（SOLVE ONE 编辑版）</label>
                  <textarea v-model="editForm.editedBody" rows="3" class="w-full border rounded px-2 py-1.5 font-mono text-xs"></textarea>
                </div>
                <div>
                  <label class="block text-xs text-slate-600 mb-1">original_body（独立原创）</label>
                  <textarea v-model="editForm.originalBody" rows="3" class="w-full border rounded px-2 py-1.5 font-mono text-xs"></textarea>
                </div>
              </div>
            </section>

            <!-- Translations -->
            <section>
              <h4 class="font-semibold text-xs text-slate-600 uppercase mb-2">Translations（{{ editorTranslations.length }}）</h4>
              <div v-if="editorTranslations.length > 0" class="overflow-x-auto mb-2">
                <table class="w-full text-xs border">
                  <thead class="bg-slate-50">
                    <tr>
                      <th class="px-2 py-1 text-left">Lang</th>
                      <th class="px-2 py-1 text-left">Title</th>
                      <th class="px-2 py-1 text-left">Body（前 80 字）</th>
                      <th class="px-2 py-1 text-left">AI</th>
                      <th class="px-2 py-1 text-left">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="t in editorTranslations" :key="t.id" class="border-t">
                      <td class="px-2 py-1 font-medium">{{ t.languageCode }}</td>
                      <td class="px-2 py-1 truncate max-w-[160px]">{{ t.title || '—' }}</td>
                      <td class="px-2 py-1 truncate max-w-[240px] text-slate-500">{{ (t.body || '').slice(0, 80) }}{{ t.body && t.body.length > 80 ? '…' : '' }}</td>
                      <td class="px-2 py-1">{{ t.isAi ? '🤖' : '' }}</td>
                      <td class="px-2 py-1 text-slate-400">{{ new Date(t.createdAt).toLocaleDateString() }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <details class="border rounded p-2">
                <summary class="cursor-pointer text-xs text-slate-600">+ 新增 Translation</summary>
                <div class="mt-2 grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-xs mb-1">Language Code</label>
                    <input v-model="newTrLang" class="w-full border rounded px-2 py-1" placeholder="en / ja / zh-TW" />
                  </div>
                  <div>
                    <label class="block text-xs mb-1">Title</label>
                    <input v-model="newTrTitle" class="w-full border rounded px-2 py-1" />
                  </div>
                  <div class="col-span-2">
                    <label class="block text-xs mb-1">Body</label>
                    <textarea v-model="newTrBody" rows="2" class="w-full border rounded px-2 py-1 font-mono text-xs"></textarea>
                  </div>
                  <div class="col-span-2 flex items-center gap-2">
                    <label class="text-xs inline-flex items-center gap-1">
                      <input type="checkbox" :value="1" v-model.number="newTrAI" /> AI generated
                    </label>
                    <button @click="addTranslation" class="text-xs px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded">添加</button>
                  </div>
                </div>
              </details>
            </section>

            <!-- Licenses -->
            <section>
              <h4 class="font-semibold text-xs text-slate-600 uppercase mb-2">Licenses（{{ editorLicenses.length }}）</h4>
              <div v-if="editorLicenses.length > 0" class="overflow-x-auto mb-2">
                <table class="w-full text-xs border">
                  <thead class="bg-slate-50">
                    <tr>
                      <th class="px-2 py-1 text-left">Proof Type</th>
                      <th class="px-2 py-1 text-left">Proof URL</th>
                      <th class="px-2 py-1 text-left">Verified</th>
                      <th class="px-2 py-1 text-left">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="l in editorLicenses" :key="l.id" class="border-t">
                      <td class="px-2 py-1">{{ l.proofType }}</td>
                      <td class="px-2 py-1 truncate max-w-[200px]">
                        <a v-if="l.proofUrl" :href="l.proofUrl" target="_blank" class="text-blue-500">{{ l.proofUrl }}</a>
                        <span v-else class="text-slate-400">—</span>
                      </td>
                      <td class="px-2 py-1">{{ l.verifiedAt ? '✅' : '—' }}</td>
                      <td class="px-2 py-1 text-slate-400">{{ new Date(l.createdAt).toLocaleDateString() }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <details class="border rounded p-2">
                <summary class="cursor-pointer text-xs text-slate-600">+ 新增 License Proof</summary>
                <div class="mt-2 grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-xs mb-1">Proof Type *</label>
                    <input v-model="newLicProofType" class="w-full border rounded px-2 py-1" placeholder="cc_by_sa / api_terms / ..." />
                  </div>
                  <div>
                    <label class="block text-xs mb-1">Proof URL</label>
                    <input v-model="newLicProofUrl" class="w-full border rounded px-2 py-1" />
                  </div>
                  <div class="col-span-2">
                    <label class="block text-xs mb-1">Proof Text / Notes</label>
                    <textarea v-model="newLicProofText" rows="2" class="w-full border rounded px-2 py-1 font-mono text-xs"></textarea>
                  </div>
                  <div class="col-span-2">
                    <button @click="addLicense" class="text-xs px-3 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded">添加</button>
                  </div>
                </div>
              </details>
            </section>

            <!-- Versions -->
            <section>
              <h4 class="font-semibold text-xs text-slate-600 uppercase mb-2">Versions（{{ editorVersions.length }}）</h4>
              <div v-if="editorVersions.length > 0" class="overflow-x-auto">
                <table class="w-full text-xs border">
                  <thead class="bg-slate-50">
                    <tr>
                      <th class="px-2 py-1 text-left">#</th>
                      <th class="px-2 py-1 text-left">Change Type</th>
                      <th class="px-2 py-1 text-left">Diff Summary</th>
                      <th class="px-2 py-1 text-left">Edited At</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="v in editorVersions" :key="v.id" class="border-t">
                      <td class="px-2 py-1 font-medium">v{{ v.versionNo }}</td>
                      <td class="px-2 py-1">{{ v.changeType }}</td>
                      <td class="px-2 py-1 truncate max-w-[320px] text-slate-500">{{ v.diffSummary || '—' }}</td>
                      <td class="px-2 py-1 text-slate-400">{{ new Date(v.editedAt).toLocaleString() }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else class="text-xs text-slate-400">暂无历史版本</div>
            </section>

            <!-- Status Logs -->
            <section>
              <h4 class="font-semibold text-xs text-slate-600 uppercase mb-2">Status Logs（{{ editorStatusLogs.length }}）</h4>
              <div v-if="editorStatusLogs.length > 0" class="overflow-x-auto">
                <table class="w-full text-xs border">
                  <thead class="bg-slate-50">
                    <tr>
                      <th class="px-2 py-1 text-left">From → To</th>
                      <th class="px-2 py-1 text-left">Action</th>
                      <th class="px-2 py-1 text-left">Actor</th>
                      <th class="px-2 py-1 text-left">Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="log in editorStatusLogs" :key="log.id" class="border-t">
                      <td class="px-2 py-1">
                        <span class="text-slate-400">{{ log.fromStatus || '—' }}</span>
                        →
                        <span class="font-medium">{{ log.toStatus }}</span>
                      </td>
                      <td class="px-2 py-1">{{ log.action }}</td>
                      <td class="px-2 py-1 text-slate-500">{{ log.actorId || '—' }}</td>
                      <td class="px-2 py-1 text-slate-400">{{ new Date(log.createdAt).toLocaleString() }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else class="text-xs text-slate-400">暂无状态变更记录</div>
            </section>
          </template>
        </div>
        <div class="px-4 py-3 border-t flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2">
            <button v-if="editorFor.contentStatus === 'discovered' || editorFor.contentStatus === 'approved'"
              @click="editorPublish" class="text-xs px-3 py-1.5 bg-green-500 hover:bg-green-600 text-white rounded">Publish</button>
            <button v-if="editorFor.contentStatus === 'published'"
              @click="editorHide" class="text-xs px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded">Hide</button>
            <button v-if="editorFor.contentStatus !== 'takedown'"
              @click="editorTakedown" class="text-xs px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded">Takedown</button>
            <button v-if="editorFor.contentStatus === 'takedown' || editorFor.contentStatus === 'hidden'"
              @click="editorRestore" class="text-xs px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded">Restore</button>
          </div>
          <div class="flex items-center gap-2">
            <button @click="editorFor = null" class="text-xs px-3 py-1.5 bg-slate-100 rounded">关闭</button>
            <button @click="saveContentEditor" :disabled="editorSaving"
              class="text-xs px-3 py-1.5 bg-blue-500 hover:bg-blue-600 text-white rounded disabled:opacity-50">
              {{ editorSaving ? '保存中…' : 'Save' }}
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- ============ COMPLAINTS ============ -->
    <div v-if="currentTab === 'complaints'">
      <div class="mb-3 flex items-center gap-2 flex-wrap">
        <select v-model="complaintStatusFilter" class="text-sm border rounded px-2 py-1">
          <option value="">全部状态</option>
          <option value="open">open</option>
          <option value="investigating">investigating</option>
          <option value="resolved">resolved</option>
          <option value="rejected">rejected</option>
          <option value="closed">closed</option>
        </select>
        <button @click="loadComplaints" class="text-xs px-2 py-1 bg-blue-500 text-white rounded">刷新</button>
      </div>
      <div v-if="loadingComplaints" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">Content</th>
              <th class="px-3 py-2">类型</th>
              <th class="px-3 py-2">原因</th>
              <th class="px-3 py-2">状态</th>
              <th class="px-3 py-2">Reporter</th>
              <th class="px-3 py-2">时间</th>
              <th class="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in complaints" :key="c.id" class="border-t border-slate-100">
              <td class="px-3 py-2">
                <div class="font-medium truncate max-w-[200px]">
                  {{ complaintContentsMap[c.contentId]?.title || c.contentId }}
                </div>
              </td>
              <td class="px-3 py-2 text-xs">{{ c.complaintType }}</td>
              <td class="px-3 py-2 text-xs text-slate-600 truncate max-w-[220px]" :title="c.reason">{{ c.reason }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs font-medium', statusBadgeClass(c.status)]">{{ c.status }}</span>
              </td>
              <td class="px-3 py-2 text-xs">{{ c.reporterId || 'anonymous' }}</td>
              <td class="px-3 py-2 text-xs">{{ new Date(c.createdAt).toLocaleDateString() }}</td>
              <td class="px-3 py-2 flex gap-2 flex-wrap">
                <button v-if="c.status === 'open'" @click="handleComplaintAction(c, 'investigating')"
                  class="text-xs px-2 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded">Investigate</button>
                <button @click="handleComplaintAction(c, 'resolved')"
                  class="text-xs px-2 py-1 bg-green-500 hover:bg-green-600 text-white rounded">Resolve</button>
                <button @click="handleComplaintAction(c, 'rejected')"
                  class="text-xs px-2 py-1 bg-red-500 hover:bg-red-600 text-white rounded">Reject</button>
                <button @click="handleComplaintAction(c, 'closed')"
                  class="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">Close</button>
              </td>
            </tr>
            <tr v-if="complaints.length === 0">
              <td colspan="7" class="px-3 py-4 text-center text-slate-400">暂无投诉。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============ SERVICE REQUESTS ============ -->
    <div v-if="currentTab === 'service_requests'">
      <div class="mb-3 flex items-center gap-2 flex-wrap">
        <select v-model="srStatusFilter" class="text-sm border rounded px-2 py-1">
          <option value="">全部状态</option>
          <option value="pending">pending</option>
          <option value="contacted">contacted</option>
          <option value="in_progress">in_progress</option>
          <option value="completed">completed</option>
          <option value="cancelled">cancelled</option>
        </select>
        <button @click="loadServiceRequests" class="text-xs px-2 py-1 bg-blue-500 text-white rounded">刷新</button>
      </div>
      <div v-if="loadingServiceRequests" class="text-slate-500 text-sm">加载中…</div>
      <div v-else class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead class="bg-slate-50 text-left">
            <tr>
              <th class="px-3 py-2">Content</th>
              <th class="px-3 py-2">User</th>
              <th class="px-3 py-2">Service Type</th>
              <th class="px-3 py-2">描述</th>
              <th class="px-3 py-2">Contact</th>
              <th class="px-3 py-2">状态</th>
              <th class="px-3 py-2">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sr in serviceRequests" :key="sr.id" class="border-t border-slate-100">
              <td class="px-3 py-2">
                <div class="font-medium truncate max-w-[180px]">
                  {{ srContentsMap[sr.contentId]?.title || sr.contentId }}
                </div>
              </td>
              <td class="px-3 py-2 text-xs">{{ sr.userId || 'anonymous' }}</td>
              <td class="px-3 py-2 text-xs">{{ sr.serviceType }}</td>
              <td class="px-3 py-2 text-xs text-slate-600 truncate max-w-[220px]" :title="sr.description">{{ sr.description }}</td>
              <td class="px-3 py-2 text-xs truncate max-w-[140px]">{{ sr.contact || '—' }}</td>
              <td class="px-3 py-2">
                <span :class="['px-2 py-0.5 rounded text-xs font-medium', statusBadgeClass(sr.status)]">{{ sr.status }}</span>
              </td>
              <td class="px-3 py-2 flex gap-2 flex-wrap">
                <button @click="handleSRStatus(sr, 'contacted')"
                  class="text-xs px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded">Contacted</button>
                <button @click="handleSRStatus(sr, 'in_progress')"
                  class="text-xs px-2 py-1 bg-blue-500 hover:bg-blue-600 text-white rounded">In Progress</button>
                <button @click="handleSRStatus(sr, 'completed')"
                  class="text-xs px-2 py-1 bg-green-500 hover:bg-green-600 text-white rounded">Done</button>
                <button @click="handleSRStatus(sr, 'cancelled')"
                  class="text-xs px-2 py-1 bg-red-500 hover:bg-red-600 text-white rounded">Cancel</button>
              </td>
            </tr>
            <tr v-if="serviceRequests.length === 0">
              <td colspan="7" class="px-3 py-4 text-center text-slate-400">暂无服务请求。</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ============ ANALYTICS ============ -->
    <div v-if="currentTab === 'analytics'">
      <div class="mb-3 flex items-center gap-2">
        <button @click="loadStats" class="text-xs px-2 py-1 bg-blue-500 text-white rounded">刷新</button>
      </div>
      <div v-if="loadingStats || !statsOverview" class="text-slate-500 text-sm">加载中…</div>
      <div v-else>
        <!-- 大数字卡片 -->
        <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <div class="bg-slate-50 border border-slate-200 rounded p-3">
            <div class="text-xs text-slate-500">Total Contents</div>
            <div class="text-2xl font-bold mt-1">{{ statsOverview.totalContents }}</div>
          </div>
          <div class="bg-green-50 border border-green-200 rounded p-3">
            <div class="text-xs text-green-700">Published</div>
            <div class="text-2xl font-bold mt-1 text-green-700">
              {{ statsOverview.byContentStatus.find(s => s.contentStatus === 'published')?.count || 0 }}
            </div>
          </div>
          <div class="bg-red-50 border border-red-200 rounded p-3">
            <div class="text-xs text-red-700">Open Complaints</div>
            <div class="text-2xl font-bold mt-1 text-red-700">{{ statsOverview.openComplaints }}</div>
          </div>
          <div class="bg-blue-50 border border-blue-200 rounded p-3">
            <div class="text-xs text-blue-700">Service Requests</div>
            <div class="text-2xl font-bold mt-1 text-blue-700">{{ statsOverview.serviceRequests }}</div>
          </div>
        </div>

        <!-- 柱状图区 -->
        <div class="grid md:grid-cols-3 gap-4 mb-5">
          <!-- by Content Type -->
          <div class="border border-slate-200 rounded p-3">
            <h4 class="text-sm font-semibold mb-2">By Content Type</h4>
            <div v-if="statsOverview.byContentType.length === 0" class="text-xs text-slate-400">无数据</div>
            <div v-for="item in statsOverview.byContentType" :key="item.contentType" class="mb-2">
              <div class="flex justify-between text-xs mb-1">
                <span>{{ item.contentType }}</span>
                <span class="text-slate-500">{{ item.count }}</span>
              </div>
              <div class="h-2 bg-slate-100 rounded overflow-hidden">
                <div class="h-full bg-blue-500 rounded"
                  :style="{ width: (item.count / barMax(statsOverview.byContentType) * 100) + '%' }"></div>
              </div>
            </div>
          </div>
          <!-- by Permission Status -->
          <div class="border border-slate-200 rounded p-3">
            <h4 class="text-sm font-semibold mb-2">By Permission Status</h4>
            <div v-if="statsOverview.byPermissionStatus.length === 0" class="text-xs text-slate-400">无数据</div>
            <div v-for="item in statsOverview.byPermissionStatus" :key="item.permissionStatus" class="mb-2">
              <div class="flex justify-between text-xs mb-1">
                <span>{{ item.permissionStatus }}</span>
                <span class="text-slate-500">{{ item.count }}</span>
              </div>
              <div class="h-2 bg-slate-100 rounded overflow-hidden">
                <div class="h-full bg-green-500 rounded"
                  :style="{ width: (item.count / barMax(statsOverview.byPermissionStatus) * 100) + '%' }"></div>
              </div>
            </div>
          </div>
          <!-- by Content Status -->
          <div class="border border-slate-200 rounded p-3">
            <h4 class="text-sm font-semibold mb-2">By Content Status</h4>
            <div v-if="statsOverview.byContentStatus.length === 0" class="text-xs text-slate-400">无数据</div>
            <div v-for="item in statsOverview.byContentStatus" :key="item.contentStatus" class="mb-2">
              <div class="flex justify-between text-xs mb-1">
                <span>{{ item.contentStatus }}</span>
                <span class="text-slate-500">{{ item.count }}</span>
              </div>
              <div class="h-2 bg-slate-100 rounded overflow-hidden">
                <div class="h-full rounded" :class="statusBadgeClass(item.contentStatus)"
                  :style="{ width: (item.count / barMax(statsOverview.byContentStatus) * 100) + '%' }"></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Per Source -->
        <div class="border border-slate-200 rounded">
          <h4 class="text-sm font-semibold p-3 border-b">Per Source</h4>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead class="bg-slate-50 text-left">
                <tr>
                  <th class="px-3 py-2">来源</th>
                  <th class="px-3 py-2">权限</th>
                  <th class="px-3 py-2">启用</th>
                  <th class="px-3 py-2">discovered</th>
                  <th class="px-3 py-2">approved</th>
                  <th class="px-3 py-2">published</th>
                  <th class="px-3 py-2">takedown</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in statsOverview.perSource" :key="s.sourceId" class="border-t border-slate-100">
                  <td class="px-3 py-2">{{ s.sourceName }}</td>
                  <td class="px-3 py-2">
                    <span :class="['px-2 py-0.5 rounded text-xs font-medium', statusBadgeClass(s.permissionStatus)]">{{ s.permissionStatus }}</span>
                  </td>
                  <td class="px-3 py-2">{{ s.enabled ? '✅' : '—' }}</td>
                  <td class="px-3 py-2 text-xs">{{ s.discovered }}</td>
                  <td class="px-3 py-2 text-xs">{{ s.approved }}</td>
                  <td class="px-3 py-2 text-xs text-green-700 font-medium">{{ s.published }}</td>
                  <td class="px-3 py-2 text-xs text-red-600">{{ s.takedown }}</td>
                </tr>
                <tr v-if="statsOverview.perSource.length === 0">
                  <td colspan="7" class="px-3 py-4 text-center text-slate-400">暂无来源数据。</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
