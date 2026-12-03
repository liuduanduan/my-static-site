# SOLVE ONE Discovery 1.0 — 完整产品规格

> 日期：2026-12-01 · 阶段：Specify → Plan → Approve → Implement → Review
> 纪律：完整产品设计 → 完整系统设计 → 完整模块开发 → 完整验收 → 统一生产发布
> 基线：Migration 0017 + 后端 discovery 骨架已落地本地

---

## 1. 产品定位

**Global Problem Discovery（全球问题发现中心）**

Discover Problems. Find Solutions.

从全球合规可用的真实问题来源中发现有价值的问题，经过内容授权审核、编辑、翻译、质量审核和发布，让用户在 SOLVE ONE 找到可信的解决路径，并最终连接专业技术服务。

**不是**：信息爬虫聚合站、通用搜索页、临时功能。

**是**：SOLVE ONE 的独立内容中心，有完整内容模型、运营流程、SEO 和商业化路径。

## 2. 硬约束

| 约束 | 不可违背的要求 |
|---|---|
| **技术栈** | Cloudflare Workers Free + D1 + Static Assets + Vue 3 + Hono + Drizzle ORM；不引入 R2、付费爬虫、付费搜索 API |
| **外部请求** | 单次发现 ≤ 100 条，串行，429 自动退避，测试模式下不发真实请求 |
| **Reddit** | `permission_status=prohibited`，不发起任何 API 调用，只保留来源配置 |
| **知乎** | 仅手工录入路径，无 API 连接器，不爬取 |
| **GitHub Issues** | 基础骨架，第一版只做链接索引 + 许可字段 |
| **Stack Exchange** | 官方 API v2.3，严格遵守 Attribution，不自己猜测 license |
| **生产 Migration** | **本次禁止提前执行**。所有 Migration 先本地验证，验收完成后单独提交生产发布计划 |
| **现有系统** | 不修改真实用户发布的问题和解决方案；现有 `/problems` 路径保持不变 |
| **Worker CPU** | Free Plan 10ms/请求。Stack Exchange API 调用不计入 CPU（WebCrypto 同机制），但只在管理员手动触发时执行，不做定时 |
| **公开可见内容** | review_status = approved + content_status = published |

## 3. 四层映射拆解

```
需求层          模块层                页面/接口层                              数据模型层
─────────────────────────────────────────────────────────────────────────────────────────────────────
用户发现外部问题  A. 公开内容中心         GET  /discover                         discovery_contents（内容主表）
                  - /discover            GET  /discover/problems                discovery_sources（来源）
                  - /discover/problems   GET  /discover/problems/:id            discovery_licenses（许可）
                  - /discover/categories GET  /discover/categories/:slug        discovery_translations（翻译）
                  - /discover/sources    GET  /discover/sources                discovery_snapshots（原始快照）
                  
管理员运营        B. 管理内容中心         Admin /discovery/* 端点                  discovery_reviews（审核记录）
                  - 来源管理             Admin Discovery Vue 页面                 discovery_versions（编辑版本）
                  - 任务/连接器           discovery_services 核心                 discovery_publish_logs（发布日志）
                  - 去重/许可/审核                                                discovery_complaints（内容投诉）
                  - 编辑/翻译/发布                                                discovery_service_requests（服务请求）
                  - 下架/投诉/统计                                                discovery_status_logs（状态变更审计）
                  
连接器           C. 来源与连接器          StackExchangeConnector                discovery_ingestion（采集任务）
                  - Stack Exchange       测试模式 + 限流 + 断点续取              discovery_imports（导入候选）
                  - Zhihu（手工）                                                         discovery_solutions（外部回答）
                  - GitHub Issues
                  - Reddit（禁用）
                  
许可与合规       D. 内容许可中心          审核工作流                              全部 discovery_* 表的 permission_*
                  - 许可状态机           权限前置检查                           commercial_use_allowed / import_allowed
                  - Attribution          审计日志                                license_url / attribution_text
                  
商业化           E. 专业服务集成         POST /api/discover/problems/:id/service  discovery_service_requests（关联 problem_id）
                  - 问题关联服务                                                         services 表（复用或新增）
                  - 用户提交请求

SEO             F. 搜索与可见性          robots meta + sitemap                  problem.noindex（已在 0017）
                  - 独立 canonical URL   structured data                       discovery_contents.published_at
                  - OG + JSON-LD         link_only 强制 noindex              
                  - link_only noindex
```

## 4. 内容模型（四类分离）

### 4.1 discovery_contents（内容主表 — 四类内容分类型字段）

| 类型 | 说明 | 存储模式 |
|---|---|---|
| **raw_external** | 外部原始内容快照（发现时自动存） | 原始字段（source_body 等），不做任何编辑 |
| **imported_external** | 外部授权复用内容 | 原文 + license + attribution |
| **solvedited** | SOLVE ONE 编辑整理内容 | edited_body，带 source_import_id 关联原文 |
| **solveoriginal** | SOLVE ONE 独立原创分析/方案 | original_body，无外部来源（但可能关联问题） |

**核心字段**（在 discovery_contents 主表中）：

```sql
discovery_contents (
  id TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,       -- raw_external / imported_external / solvedited / solveoriginal
  source_import_id TEXT REFERENCES discovery_imports(id),
  problem_id TEXT REFERENCES problems(id),          -- 关联到社区问题（可选）
  discovery_source_id TEXT REFERENCES discovery_sources(id),
  source_post_id TEXT,
  source_url TEXT,
  source_author TEXT,
  source_author_url TEXT,
  
  -- 内容体（分类型）
  title TEXT NOT NULL,
  body TEXT,                          -- 原始外部内容（raw_external / imported_external）
  edited_body TEXT,                    -- SOLVE ONE 编辑整理版（solvedited）
  original_body TEXT,                  -- solveoriginal 的独立原创内容
  
  language TEXT NOT NULL DEFAULT 'en', -- 原始语言
  translated_title TEXT,              -- 中文翻译标题（优先）
  translated_body TEXT,               -- 中文翻译正文
  translation_ai INTEGER DEFAULT 0,     -- 1=AI 翻译
  
  -- 许可
  permission_status TEXT NOT NULL DEFAULT 'pending_review',
  content_license TEXT,
  license_version TEXT,
  license_url TEXT,
  attribution_text TEXT,
  commercial_use_allowed INTEGER DEFAULT 0,
  import_allowed INTEGER DEFAULT 0,
  translate_allowed INTEGER DEFAULT 0,
  adapt_allowed INTEGER DEFAULT 0,
  
  -- 生命周期状态
  content_status TEXT NOT NULL DEFAULT 'discovered',
  -- discovered → classified → deduplicated → permission_pending →
  -- approved / link_only / rejected → edited → reviewed → published →
  -- updated / hidden / takedown
  published_at TEXT,
  hidden_at TEXT,
  taken_down_at TEXT,
  takedown_reason TEXT,
  
  -- 热度快照
  source_score INTEGER,
  source_answer_count INTEGER,
  source_view_count INTEGER,
  source_score_updated_at TEXT,
  
  -- 分类 / 标签
  category_slug TEXT,
  tags TEXT,                           -- JSON array of slugs
  is_featured INTEGER DEFAULT 0,       -- 精选
  
  -- SEO
  slug TEXT NOT NULL UNIQUE,
  meta_description TEXT,
  noindex INTEGER DEFAULT 0,           -- 自动：link_only 默认 1
  
  -- 统计
  view_count INTEGER DEFAULT 0,
  bookmark_count INTEGER DEFAULT 0,
  service_request_count INTEGER DEFAULT 0,
  
  -- 时间戳
  collected_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT                      -- 软删除
)
```

### 4.2 关联表（License / Translation / Version / Review / Complaint / Publish / ServiceRequest）

```sql
-- discovery_licenses 授权证明
discovery_licenses (id, content_id, proof_type, proof_url, proof_text, verified_by, verified_at, expires_at, ...)

-- discovery_translations 翻译版本（支持多语言历史）
discovery_translations (id, content_id, language_code, title, body, is_ai, created_by, created_at, ...)

-- discovery_versions 编辑版本（每次编辑都记录 diff）
discovery_versions (id, content_id, version_no, edited_body, diff_summary, edited_by, edited_at, ...)

-- discovery_reviews 审核记录
discovery_reviews (id, content_id, review_type, decision, reviewer_id, reviewed_at, comment, ...)

-- discovery_publish_logs 发布记录
discovery_publish_logs (id, content_id, action, actor_id, acted_at, note, ...)

-- discovery_complaints 版权/内容投诉
discovery_complaints (id, content_id, reporter_id, complaint_type, reason, status, handled_by, handled_at, ...)

-- discovery_service_requests 专业服务请求
discovery_service_requests (id, content_id, user_id, service_type, description, contact, status, created_at, ...)

-- discovery_status_logs 状态变更审计（统一记录所有生命周期节点）
discovery_status_logs (id, content_id, from_status, to_status, actor_id, action, detail_json, created_at)
```

**设计要点**：
- discovery_status_logs 是统一审计表，所有状态变更都写入（替代散落在各处的 audit_logs 条目）
- discovery_contents.content_status 驱动整个生命周期状态机
- discovery_versions 保证编辑历史可追溯（不覆盖）
- discovery_translations 多语言支持（zh-CN / en 优先，ja/ko/vi/es 其次）

### 4.3 生命周期状态机

```
discovered (初始，发现时写入)
    │
    ▼
classified   管理员/系统标记 category + tags
    │
    ▼
deduplicated UNIQUE + URL normalize 去重
    │
    ▼
permission_pending 等待许可审核
    │
    ├── approved          → 可以 full 导入，存 body
    ├── link_only         → 只存元数据 + source_url
    └── rejected          → 不进入公开内容中心
    │
    ▼
edited      管理员编辑（solvedited / solveoriginal 内容）
    │
    ▼
reviewed    第二次审核（编辑后）
    │
    ▼
published   正式发布，进入公开内容中心
    │
    ├── updated    更新但保持 published
    ├── hidden     管理员临时隐藏（不删）
    └── takedown   版权投诉/授权撤销下架（保留审计）
```

**状态转换全部写入 discovery_status_logs**（who / when / from / to / reason）

### 4.4 现有表与新表的关系

| 现有表 | Discovery 集成方式 |
|---|---|
| problems | discovery_contents.problem_id 关联；full 导入时也会写 problems.is_imported=1（兼容现有组件） |
| solutions | discovery_contents 关联外部方案；也写 solutions.is_imported=1（可选） |
| categories / tags | discovery_contents.category_slug / tags（JSON slug array） |
| audit_logs | Discovery 操作**额外**写 discovery_status_logs，同时也写现有 audit_logs 保持一致 |
| reports | discovery_complaints 处理版权投诉，内容投诉也走现有 reports 表 |
| users | 所有 actor_id / created_by / reviewer_id / reporter_id 引用 users.id |

**Migration 0018 增量**：
- 新增 discovery_contents、discovery_licenses、discovery_translations、discovery_versions、discovery_reviews、discovery_publish_logs、discovery_complaints、discovery_service_requests、discovery_status_logs
- 扩展 discovery_imports / discovery_sources / discovery_ingestion 字段（如需要）
- 不需要修改 problems / solutions（0017 已加了 import 字段）

## 5. API 设计

### 5.1 公开 API（/api/discover）

| Method | Path | 说明 |
|---|---|---|
| GET | `/problems` | 公开问题列表（只返回 published，支持筛选） |
| GET | `/problems/:id` | 公开问题详情 |
| GET | `/categories/:slug` | 分类下的公开问题 |
| GET | `/sources` | 公开来源介绍 + 内容政策 |
| GET | `/sources/:id` | 单个来源详情 |
| POST | `/problems/:id/bookmark` | 收藏（复用现有 bookmarks 表或加 discovery_bookmarks） |
| POST | `/problems/:id/service-request` | 申请专业服务 |

**列表端点查询参数**：q、language、category、source、time_range、sort（score/activity/new）、page、limit

### 5.2 Admin API（/api/admin/discovery）— 在现有骨架上增量

| Method | Path | 说明 | 备注 |
|---|---|---|---|
| **来源管理** | | | 0017 已有骨架，扩展 |
| GET | `/sources` | 来源列表 | ✅ 已有 |
| POST | `/sources` | 创建来源 | ✅ 已有 |
| PATCH | `/sources/:id` | 更新来源 | ✅ 已有 |
| POST | `/sources/:id/toggle` | 启用/停用 | ✅ 已有 |
| POST | `/sources/:id/trigger` | 触发发现 | ✅ 已有 |
| **导入 & 许可** | | | 0017 已有骨架，扩展 |
| GET | `/imports` | 导入候选列表 + 筛选 | ✅ 已有，加 source/permission/status 筛选 |
| POST | `/imports/manual` | 手工录入 | ✅ 已有 |
| POST | `/imports/:id/review` | 审核许可（approve/reject/link_only） | ✅ 已有 |
| **发现任务** | | | 新增 |
| GET | `/ingestion` | 采集历史 | ✅ 已有 |
| POST | `/ingestion/:id/retry` | 失败重跑 | ✅ 已有 |
| **内容（完整生命周期）** | | | 0017 只有 discovery_imports，新增 discovery_contents 路由 |
| GET | `/contents` | 已整理内容列表（支持 content_status 筛选） | **新增** |
| GET | `/contents/:id` | 内容详情（含版本/翻译/审计历史） | **新增** |
| PATCH | `/contents/:id` | 编辑（title/body/edited_body/tags 等） | **新增** |
| POST | `/contents/:id/translate` | AI 翻译（zh-CN） | **新增** |
| POST | `/contents/:id/classify` | 分类 + 标签 | **新增** |
| POST | `/contents/:id/publish` | 发布 | **新增** |
| POST | `/contents/:id/hide` | 隐藏 | **新增** |
| POST | `/contents/:id/takedown` | 下架 | **新增** |
| POST | `/contents/:id/review` | 内容质量审核（第二次） | **新增** |
| **去重** | | | **新增** |
| GET | `/imports/:id/check-duplicates` | 查重（返回可能重复的已有内容） | **新增** |
| POST | `/imports/:id/merge-into` | 合并到已有内容 | **新增** |
| **投诉 & 审计** | | | **新增** |
| GET | `/complaints` | 版权投诉列表 | **新增** |
| POST | `/complaints/:id/handle` | 处理投诉 | **新增** |
| GET | `/status-logs/:contentId` | 状态变更审计历史 | **新增** |
| **统计** | | | **新增** |
| GET | `/stats/overview` | Discovery 运营总览 | **新增** |
| GET | `/stats/sources` | 来源质量分析 | **新增** |

## 6. 前端设计

### 6.1 公开页面（独立，在现有 Problems 之外）

路由挂载 `/discover/*`，独立页面组件，**不依赖 ProblemsPage 做展示**：

```
src/
├── router/
│   └── index.ts              // 新增 /discover/* 路由块
├── views/
│   ├── discover/
│   │   ├── DiscoverHome.vue          # /discover 首页
│   │   ├── DiscoverProblemsPage.vue   # /discover/problems 列表
│   │   ├── DiscoverProblemDetail.vue  # /discover/problems/:id 详情
│   │   ├── DiscoverCategory.vue      # /discover/categories/:slug
│   │   └── DiscoverSources.vue       # /discover/sources 来源政策
│   └── admin/
│       └── AdminDiscovery.vue         # 扩展：完整运营模块
├── components/
│   └── discovery/
│       ├── DiscoveryHeader.vue        # 公开内容中心头部导航
│       ├── DiscoveryCard.vue           # 问题卡片（列表用，完整设计：来源/许可/热度/语言）
│       ├── DiscoveryProblemBody.vue   # 问题详情主体（原文 vs 编辑 vs 原创 Tab 切换）
│       ├── DiscoverySourceBadge.vue   # 来源 + 许可 + Attribution 完整徽章
│       ├── DiscoveryLicenseBanner.vue # 许可与署名横幅
│       ├── DiscoveryTranslator.vue    # 原文 / 中文翻译切换
│       ├── DiscoveryServiceCTA.vue    # 申请专业服务 CTA 组件
│       ├── DiscoveryHeatSnapshot.vue  # 热度快照（与本站投票视觉区隔）
│       └── DiscoveryVersionHistory.vue # 编辑版本历史
├── composables/
│   └── useDiscoverySeo.ts             # SEO composable（robots / OG / JSON-LD）
└── api/
    ├── discovery.ts                   # 公开 API（扩展现有）
    └── admin-discovery.ts             # Admin API（扩展现有）
```

### 6.2 Admin Discovery 页面（扩展现有简化版）

在现有 AdminDiscovery.vue 基础上扩展为完整运营模块，内部多 tab 子视图：

```
AdminDiscovery.vue
├── Sources        （已有，扩展：许可编辑、限流配置）
├── Imports        （已有，扩展：批量许可审核、去重检测）
├── Contents       （新增：已整理内容列表，支持 content_status 全生命周期筛选）
│   └── ContentEditor.vue         弹窗/抽屉：编辑 + 翻译 + 版本历史 + 许可
├── Publishing     （新增：待发布内容、已发布、隐藏、下架管理）
├── Complaints     （新增：版权投诉处理队列）
├── Ingestion      （已有，扩展：任务详情、错误日志、断点续取手动触发）
└── Analytics      （新增：来源质量、运营统计）
```

### 6.3 设计原则

- **四类内容 Tab 切换**：详情页 body 区域四个 Tab — 原始外部内容 / SOLVE ONE 编辑整理 / SOLVE ONE 原创分析 / 外部方案
- **语言切换优先**：zh-CN / en 直接顶部切换按钮，自动匹配 translated_title 或 translated_body
- **来源信息完整展示**：每个内容卡片和详情页都有完整来源 + 许可 + Attribution
- **链接 vs 原文视觉区分**：link_only 内容有明显外链索引视觉标识，不冒充全文
- **外部热度灰色呈现**：与本站 vote 颜色/大小区隔，标注"来源：XXX，采集于 YYYY-MM-DD"
- **加载/空/错误/权限状态完整覆盖**
- **移动端响应式**：与现有 ProblemsPage 一致的 Tailwind 断点

## 7. SEO 设计

| 内容类型 | Canonical | robots | OG | JSON-LD |
|---|---|---|---|---|
| imported_external（full） | `/discover/problems/:id`（优先）+ 原始来源 URL | index, follow | ✅ title + description + image | CreativeWork / Question |
| raw_external（link_only） | `/discover/problems/:id` | noindex, nofollow | 简化版 | 简化 CreativeWork，标注"外链索引" |
| solvedited | `/discover/problems/:id` | index, follow | ✅ | CreativeWork + Article |
| solveoriginal | `/discover/problems/:id` | index, follow | ✅ | CreativeWork + Article |

- 每个 `/discover/problems/:id` 都有独立 meta_description（来自 discovery_contents.meta_description 字段）
- Sitemap 只收录 review_status=approved + content_status=published + noindex=0 的内容
- robots.txt 允许 `/discover/problems/*`，禁止 `/discover/problems/*?preview=*` 和 `/discover/problems/*?draft=*`

## 8. 专业服务集成

用户在问题详情页底部看到 CTA 卡片：

```
┌──────────────────────────────────┐
│ 🔧 需要专业技术协助？            │
│ 描述你的问题，SOLVE ONE 连接专业团队 │
│ [申请专业诊断]  [请求技术协助]     │
└──────────────────────────────────┘
```

点击后弹出表单（不公开用户信息），POST → `/api/discover/problems/:id/service-request` → 写入 `discovery_service_requests` 表，关联 `content_id` + `user_id`。

**第一版不做支付、钱包、资金托管**——服务请求记录 + 后台管理员跟进即可。

## 9. 实施计划（Tasks）

Phase 顺序与依赖关系（写在 tasks.md 中），简要：

```
Phase 1  Migration 0018（discovery_contents + 关联 8 张表 + 状态日志）
    │
Phase 2  扩展后端 services（contents/versions/reviews/publish/complaints/service-requests）
    │
Phase 3  扩展 admin routes + 新增 public discover routes
    │
Phase 4  前端公开页面 5 个 + Discovery 组件
    │
Phase 5  扩展 Admin Discovery 完整运营模块（Contents/Publishing/Complaints/Analytics）
    │
Phase 6  专业服务集成 + SEO composable
    │
Phase 7  Stack Exchange 真实端到端跑通
    │
Phase 8  本地完整验收链路（管理员 → 连接器 → 审核 → 发布 → 公开 → SEO → 投诉 → 下架 → 审计）
    │
Phase 9  全量回归（typecheck/build/所有 test:*）
    │
Phase 10 生产发布计划（Migration 0017 远程 + Migration 0018 远程 + 部署）
```

## 10. 验收标准

### A. 功能验收

| ID | 类型 | 验收标准 |
|---|---|---|
| AC-1 | rule | Migration 0018 本地成功，9 张新表完整，0017 表不受影响，旧数据不丢 |
| AC-2 | rule | Stack Exchange Connector 真实 API 调用，test_mode 下不发请求，生产下完整走 discover → import → review 流程 |
| AC-3 | rule | 完整生命周期状态机：discovered → classified → ... → published → takedown，每个节点写入 discovery_status_logs |
| AC-4 | rule | 四类内容类型（raw_external/imported_external/solvedited/solveoriginal）存储和展示逻辑隔离 |
| AC-5 | rule | link_only 内容：noindex，只存元数据，不存原文体；full 内容完整存储，带 license + attribution |
| AC-6 | rule | 内容详情页四类 Tab 切换；zh-CN/en 翻译切换优先可用 |
| AC-7 | rule | `/discover`、`/discover/problems`、`/discover/problems/:id`、`/discover/categories/:slug`、`/discover/sources` 全部可访问 |
| AC-8 | rule | Admin Discovery 完整运营流程：来源 → 发现 → 导入 → 去重 → 许可 → 编辑 → 审核 → 发布 → 下架 → 审计 |
| AC-9 | rule | 版权投诉 → 处理 → 下架 → 审计记录完整链路 |
| AC-10 | rule | 专业服务请求 POST 关联 content_id + user_id，不泄露用户信息 |
| AC-11 | rule | Sitemap 只收录 approved + published + noindex=0 |
| AC-12 | rule | Reddit source.prohibited 时 trigger 403 + **不发起任何 HTTP 请求** |
| AC-13 | rule | 6 种语言框架完整（zh-CN/en/ja/ko/vi/es） |
| AC-14 | rule | 外部热度与本站投票视觉区分 |
| AC-15 | rule | 非管理员无法访问 admin discovery 端点 |
| AC-16 | rule | 完整审计：所有状态变更都写 discovery_status_logs + audit_logs |

### B. 非功能验收

| ID | 类型 | 验收标准 |
|---|---|---|
| AC-17 | rubric | **合规性** ≥ 1.5：Reddit 无请求；Stack Exchange 严格 Attribution；知乎手工；GitHub 基础；License 来自来源 API |
| AC-18 | rubric | **代码质量** ≥ 1.5：与现有风格一致；Zod 校验完整；错误有明确 code；日志可追溯 |
| AC-19 | rubric | **性能安全** ≥ 1.5：单次 discover 100 硬上限；无并发；权限前置；无 SQL 注入 |
| AC-20 | rubric | **回归安全** = 2.0：typecheck 全绿；所有 test:* 通过；build 成功 |
| AC-21 | rubric | **产品完整度** ≥ 1.5：不是零散 API 或两个组件；是完整产品入口 + 运营流程 + 审计链路 |

rubric 阈值：AC-17 ≥ 1.5, AC-18 ≥ 1.5, AC-19 ≥ 1.5, AC-20 = 2.0, AC-21 ≥ 1.5

## 11. 开放问题

| 问题 | 决策 |
|---|---|
| Discovery 内容是否需要独立的 bookmarks 表？ | 建议复用现有 bookmarks 表，type='discover' 区分 |
| solveoriginal 内容是否可以不关联外部来源？ | 可以，content_type=solveoriginal 时 source_import_id 可为 null |
| Sitemap 生成现状？ | 需检查项目是否有现有 sitemap 逻辑；没有则 Discovery 第一版只处理 robots meta |
| Discovery 内容是否进入社区排行榜？ | 不进入。独立 Discover 入口有自己的排序（source_score/activity） |

## 12. 依赖关系

| Phase | 前置 |
|---|---|
| 1. Migration 0018 | Migration 0017 已执行（本地） |
| 2. 后端 services | Phase 1 |
| 3. 路由 | Phase 2 |
| 4. 前端公开页面 | Phase 3（API 确定后可以并行） |
| 5. Admin 扩展 | Phase 3 + Admin Discovery 已有的简化版 |
| 6. 专业服务 + SEO | Phase 4/5 完成后 |
| 7. Stack Exchange 真实跑通 | Phase 3 路由 + Phase 2 services |
| 8. 本地完整验收 | Phase 1–7 全部 |
| 9. 回归 | Phase 8 |
| 10. 生产发布计划 | Phase 9 完成后单独产出 |
