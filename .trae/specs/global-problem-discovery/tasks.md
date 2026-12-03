# SOLVE ONE Discovery 1.0 — 完整实现任务队列

> 基线：Migration 0017 + 后端 discovery 骨架 + 前端简化版 AdminDiscovery + DiscoveryBadge/Banner
> 纪律：完整产品设计 → 完整系统设计 → 完整模块开发 → 完整验收 → 统一生产发布

---

## 总览

| Phase | Task | 优先级 | 依赖 | 关联 AC |
|---|---|---|---|---|
| 1 | Migration 0018（discovery_contents + 8 张关联表） | high | 0017 本地已执行 | AC-1 |
| 2 | 扩展后端 services（contents / versions / reviews / publish / complaints / service-requests / status-logs） | high | Phase 1 | AC-3, AC-16 |
| 3 | 扩展 admin routes + 新增 public discover routes | high | Phase 2 | AC-8 |
| 4 | 前端公开页面（DiscoverHome + ProblemsList + ProblemDetail + Category + Sources） | high | Phase 3 | AC-7, AC-6 |
| 5 | 扩展 Admin Discovery 完整运营模块（Contents + Publishing + Complaints + Analytics） | high | Phase 3 | AC-8 |
| 6 | 专业服务集成 + SEO composable | medium | Phase 4 | AC-10, AC-11 |
| 7 | Stack Exchange 真实端到端跑通 | high | Phase 3 | AC-2, AC-12 |
| 8 | 本地完整验收链路 | high | Phase 1–7 | AC-1~AC-21 |
| 9 | 全量回归 + build | high | Phase 8 | AC-20 |
| 10 | 生产发布计划（单独产出文档） | high | Phase 9 | |

---

## Task 1: Migration 0018 — Discovery 1.0 完整数据模型

**Status**: pending  
**Priority**: high  
**Depends**: Migration 0017 本地已执行  
**关联 AC**: AC-1

### 子任务

1. **写 SQL** `migrations/0018_discovery_1_0_contents_publish_complaints.sql`
   - `discovery_contents` 主表（完整字段，9 种 CHECK 约束）
   - `discovery_licenses` 授权证明
   - `discovery_translations` 翻译历史
   - `discovery_versions` 编辑版本 + diff
   - `discovery_reviews` 审核记录（许可审核 + 质量审核）
   - `discovery_publish_logs` 发布动作日志
   - `discovery_complaints` 版权/内容投诉
   - `discovery_service_requests` 专业服务请求
   - `discovery_status_logs` 统一状态变更审计
   - 索引和 UNIQUE 约束

2. **更新 Drizzle schema.ts** — 追加 9 张新表的 sqliteTable 定义 + 类型导出

3. **本地验证** — 执行 `npm run db:migrate:local`，验证新表可读写，0017 表数据不丢

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | migration 成功执行，9 张新表存在，所有 CHECK 约束生效 |
| rule | 0017 的 discovery_sources / imports / ingestion / solutions 数据完整保留 |
| rule | typecheck 全绿 |
| rubric | 与 0001–0017 风格一致：PRAGMA、strftime 时间戳、合理索引、CHECK 完整 |

---

## Task 2: 扩展后端 Discovery Services

**Status**: pending  
**Priority**: high  
**Depends**: Task 1  
**关联 AC**: AC-3, AC-16, AC-4, AC-5

### 子任务

现有骨架：sources / imports / ingestion / connector-base / stack-exchange。需要新增：

1. **新建** `server/services/discovery/contents.ts`
   - `upsertContent(env, importData)` — 从 import 候选转为 contents（首次进入 discovered）
   - `getContent(env, id)` — 详情（带 source / translations / versions 关联）
   - `listContents(env, filter)` — 列表（支持 content_status / permission_status / category / language / q）
   - `updateContent(env, id, input, actor)` — 编辑标题、标签、摘要（写 version）
   - `classifyContent(env, id, category, tags, actor)` — 设置 category_slug + tags
   - `reviewContent(env, id, decision, actor)` — 第二次审核（编辑后）
   - `publishContent(env, id, actor)` — published，写 publish_log
   - `hideContent(env, id, reason, actor)` — 隐藏（非下架）
   - `takedownContent(env, id, reason, actor)` — 下架（版权投诉）
   - 所有方法写 `discovery_status_logs` + `audit_logs`

2. **新建** `server/services/discovery/versions.ts`
   - `recordVersion(env, contentId, editedBody, diffSummary, editorId)` — 自动在 updateContent 时调用
   - `getVersions(env, contentId)` — 版本历史列表

3. **新建** `server/services/discovery/translations.ts`
   - `recordTranslation(env, contentId, languageCode, title, body, isAi, actorId)`
   - `getTranslation(env, contentId, languageCode)`
   - **第一版**：`translateAIContent(env, contentId, targetLang='zh-CN')` 调用 AI service（如果项目已有，否则 mock）

4. **新建** `server/services/discovery/licenses.ts`
   - `recordLicenseProof(env, contentId, proof)` — 写入 discovery_licenses
   - `verifyLicense(env, contentId)` — 检查 license 字段是否完整

5. **新建** `server/services/discovery/reviews.ts`
   - 许可审核（imports 层已有）+ 内容质量审核（contents 层）
   - reviewContent 入口（已在 contents.ts）

6. **新建** `server/services/discovery/complaints.ts`
   - `createComplaint(env, contentId, reporterId, input)` — 写入 discovery_complaints
   - `handleComplaint(env, id, handlerId, action, note)` — close + 可选触发 takedown

7. **新建** `server/services/discovery/service-requests.ts`
   - `createServiceRequest(env, contentId, userId, input)` — 写入 discovery_service_requests
   - `listServiceRequests(env, filter)` — 管理员查看

8. **新建** `server/services/discovery/status-logs.ts`
   - `logStatusChange(env, contentId, from, to, actorId, action, detail)` — 统一入口

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | publishContent 后 content_status 变为 published，discovery_publish_logs 有记录 |
| rule | takedownContent 后 status=hidden，同时 discovery_complaints 和 discovery_status_logs 都有记录 |
| rule | 所有状态变更方法都调用 logStatusChange |
| rule | link_only 内容 publish 时 discovery_contents.noindex=1 自动设置 |
| rubric | 所有 service 方法有完整错误处理、错误码明确、不抛裸异常 |

---

## Task 3: 扩展路由（Admin + Public Discover）

**Status**: pending  
**Priority**: high  
**Depends**: Task 2  
**关联 AC**: AC-8, AC-7, AC-15

### 子任务

1. **扩展现有** `server/routes/admin-discovery.ts` — 新增 Task 2 对应的 admin 端点（Contents/Publishing/Complaints/Stats）

2. **扩展现有** `server/routes/discovery.ts` — 新增公开 discover 端点：
   - `GET /discover/problems` — 公开列表（只返回 approved + published，支持筛选）
   - `GET /discover/problems/:id` — 详情（四类内容 Tab、翻译切换、license banner、CTA）
   - `GET /discover/categories/:slug` — 分类下问题
   - `GET /discover/sources` — 来源介绍
   - `GET /discover/sources/:id` — 来源详情
   - `POST /discover/problems/:id/bookmark` — 收藏
   - `POST /discover/problems/:id/service-request` — 申请服务
   - `GET /discover/problems/:id/related` — 相关问题

3. **挂载** 公开 discover 路由到 `/api/discover`（与现有公开 discovery routes 合并或分开挂载）

4. **在 admin index.ts 挂载** 已完成（Phase 1），确认没问题

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | 公开 discover 端点返回的数据：只含 approved + published + hidden=0 的内容 |
| rule | 非 admin 不能访问 admin discovery 的 takedown/publish/review |
| rule | 详情端点不返回 reviewStatus / permissionStatus 等内部字段给未登录用户（或脱敏） |

---

## Task 4: 前端公开 Discover 页面

**Status**: pending  
**Priority**: high  
**Depends**: Task 3（路由接口确定后可并行）  
**关联 AC**: AC-7, AC-6, AC-14

### 子任务

1. **路由注册** — `src/router/index.ts` 新增 `/discover/*` 路由块，独立于 `/problems`

2. **DiscoverHome.vue** — `/discover`
   - Hero 区域：Discover Problems. Find Solutions.
   - 精选内容卡片网格（is_featured=1 的 imported_external / solvedited / solveoriginal）
   - 分类入口网格
   - 最新发现（按 collected_at DESC）
   - 来源简介（每个来源一行，点击进 /discover/sources）

3. **DiscoverProblemsPage.vue** — `/discover/problems`
   - 搜索 + 筛选器（q / language / category / source / time_range / sort）
   - 分页
   - 卡片：DiscoveryCard 组件（完整来源 + 许可 + 热度快照）
   - 空状态 / 错误状态

4. **DiscoverProblemDetail.vue** — `/discover/problems/:id`
   - DiscoveryHeader（来源徽章 + License Banner + Attribution）
   - **四类内容 Tab 切换**：原文外部 / SOLVE ONE 编辑 / SOLVE ONE 原创 / 外部方案
   - 翻译切换按钮（zh-CN / en，优先 translated_* 字段）
   - DiscoveryHeatSnapshot（灰色外部热度，标注来源 + 采集时间）
   - DiscoveryServiceCTA（申请专业服务）
   - 关联 SOLVE ONE 问题入口（如果 problem_id 存在）
   - 收藏按钮（复用现有 auth）
   - robots meta（link_only → noindex）

5. **DiscoverCategory.vue** — `/discover/categories/:slug`
   - 同 ProblemsPage 布局，加分类标题 + 描述

6. **DiscoverSources.vue** — `/discover/sources`
   - 来源列表卡片：来源名 / 类型 / 内容许可政策 / 是否允许商业使用 / 待审核内容数 / 已发布数
   - 点击来源名 → `/discover/sources/:id`

7. **DiscoveryCard.vue**（复用 DiscoveryBadge/Banner）
   - 卡片尺寸（与 Discover 列表匹配）
   - 来源短名 + License 标签 + 外部热度（灰色小字）
   - link_only 有明显"外链索引"标识

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | build 成功，新页面无编译错误 |
| rule | 路由可访问（本地 dev server 启动后 curl 验证） |
| rule | 移动端断点响应式 OK |

---

## Task 5: 扩展 Admin Discovery 完整运营模块

**Status**: pending  
**Priority**: high  
**Depends**: Task 3  
**关联 AC**: AC-8

### 子任务

扩展现有 `AdminDiscovery.vue`，新增子视图：

1. **Contents**（新增）— 已整理内容列表
   - 全生命周期筛选（discovered/published/takedown...）
   - 批量分类、批量审核
   - 每行：状态 Badge + 来源 + 标题 + 最后操作时间
   - 每行操作：编辑 / 翻译 / 分类 / 审核 / 发布 / 下架 / 查看历史
   - ContentEditor 弹窗：完整字段编辑 + 翻译 + 版本历史 + License 管理 + 原始快照对比

2. **Publishing**（新增）— 待发布 / 已发布 / 隐藏 / 下架
   - 状态分组
   - 发布批量操作
   - 下架原因记录

3. **Complaints**（新增）— 版权投诉处理队列
   - 未处理 / 已处理筛选
   - 处理动作：takedown / reject（保留内容）/ 联系来源
   - 写 discovery_complaints + discovery_status_logs

4. **Analytics**（新增）— 运营统计
   - 来源质量（每来源 discovered/approved/published/takedown 数量）
   - 内容类型分布（四类 content_type）
   - 热度趋势（source_score 分布）
   - 服务请求统计

5. **扩展现有 Sources / Imports / Ingestion**
   - Sources：许可条款编辑、API Key 管理（脱敏）、限流参数
   - Imports：批量许可审核、去重检测按钮
   - Ingestion：任务详情、错误日志、断点续取手动触发

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | Admin Discovery tab 完整可操作，所有按钮有响应 |
| rule | publish → discover home 可见 |
| rule | takedown → discover home 不再可见，audit 有记录 |

---

## Task 6: 专业服务 + SEO + i18n 补全

**Status**: pending  
**Priority**: medium  
**Depends**: Task 4  
**关联 AC**: AC-10, AC-11, AC-13

### 子任务

1. **专业服务前端** — DiscoverProblemDetail 的 DiscoveryServiceCTA 组件 + 提交表单（POST → service-requests）

2. **SEO composable** — `src/composables/useDiscoverySeo.ts`
   - 根据 content.noindex 设置 robots meta
   - 动态 title（`{{ title }} — Discover Problems — SOLVE ONE`）
   - canonical URL
   - OG tags（标题/描述/图片/url）
   - JSON-LD（CreativeWork / Question）结构化数据

3. **6 种语言包 discovery.* 命名空间补全**（之前只补了 admin.tabs.discovery，现在补全完整 discovery 模块 key）
   - zh-CN 基准，其他 5 种语言补齐

4. **Sitemap** — 检查项目是否已有 sitemap 逻辑；没有则只处理 robots meta + canonical

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | 详情页 HTML 含 robots meta（link_only → noindex） |
| rule | 6 种语言 discovery 命名空间 key 数量一致 |

---

## Task 7: Stack Exchange 真实端到端跑通

**Status**: pending  
**Priority**: high  
**Depends**: Task 3  
**关联 AC**: AC-2, AC-12

### 子任务

1. **本地 dev server 启动**（npx wrangler dev）
2. **Admin 创建 Stack Exchange 来源**（source_type=stack_exchange, permission_status=allowed, enabled=true, config.sites=["stackoverflow"], config.test_mode=false）
3. **触发 discover**（关键词如 `vue typescript`，max_items=50）
4. **验证**：
   - ingestion 记录正确（status=completed / itemsCollected / durationMs / apiEndpoint）
   - imports 表有记录（UNIQUE 去重生效）
   - Connector 日志显示实际 API 请求 URL（不是 test_mode mock）
   - 429 时自动等 retry_after
   - content_license 来自 API 返回值（不是空）
5. **创建 Reddit prohibited 来源 → trigger → 403 + 无 HTTP 请求**
6. **完整链路**：discover → import → review approve full → contents 表 → publish → Discover 首页可见

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | Reddit prohibited trigger 返回 403 + Wrangler tail 中无外部 fetch |
| rule | Stack Exchange discover API 返回数据中每条有 content_license 字段 |
| rule | 去重：第二次 discover 同一来源不重复写入 |

---

## Task 8: 本地完整验收链路

**Status**: pending  
**Priority**: high  
**Depends**: Phase 1–7  
**关联 AC**: AC-1~AC-21

按 spec §九 的 19 步完整跑通：
1. 管理员添加来源
2. 配置 Stack Exchange
3. 发现真实问题
4. 自动分页和去重
5. 展示来源热度
6. 保存许可信息
7. 区分待审核/link_only
8. 批准 allow_reuse 内容
9. 署名和许可展示正确
10. 编辑和翻译
11. 发布公开内容
12. Discover 首页可见
13. 问题详情完整
14. 搜索 + 筛选 + 收藏
15. 关联 SOLVE ONE 方案
16. 申请专业服务
17. 处理投诉
18. 下架 + 审计
19. Sitemap + SEO

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | 19 步全部可复现 |
| rule | 每个关键节点在 discovery_status_logs 和 audit_logs 中可追溯 |

---

## Task 9: 全量回归 + build

**Status**: pending  
**Priority**: high  
**Depends**: Task 8  
**关联 AC**: AC-20

### 子任务

```
npm run typecheck
npm run test:unit
npm run test:db
npm run test:auth
npm run test:problems
npm run test:solutions
npm run test:community
npm run test:admin
npm run test:ai
npm run build
```

### 测试要求

| 类型 | 要求 |
|---|---|
| rule | 所有脚本 exit code 0 |
| rubric | 回归安全 = 2.0/2.0，0 test failures |

---

## Task 10: 生产发布计划（单独产出）

**Status**: pending  
**Priority**: high  
**Depends**: Task 9  
**关联 AC**: —

### 子任务

- 远程 Migration 0017（如果还没执行）
- 远程 Migration 0018（新增）
- wrangler deploy
- 生产验证端点检查
- 回滚计划（d1 migration 回滚 + wrangler rollback）

### 注意

**本次交付不执行生产部署**。发布计划作为独立文档提交，得到正式上线安排后统一执行。

---

## 执行纪律

1. **当前已落地**：0017 migration + Phase 1–4 后端骨架 + 前端简化版 AdminDiscovery + DiscoveryBadge/Banner
2. **Phase 1 Task 1 从 0018 开始**（扩展），不覆盖/不删除已有骨架
3. **所有增量** 都基于已确认的现有文件，新增文件走 glob 检查避免冲突
4. **每完成一个 Phase 跑 typecheck + unit tests**，不攒一起最后跑
5. **Task 7 Stack Exchange 真实跑通** 是关键节点——在此之前所有连接器逻辑都可以用 test_mode；之后必须真实访问 API
6. **本地验收通过后，单独产出生产发布计划**——不提前执行生产 migration
