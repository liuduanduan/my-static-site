# SOLVE ONE 上线准备清单（阶段 10）

> 目标域名：`no996noicu.com`  
> 架构：Cloudflare Workers 全栈 + D1 + Static Assets + 自建认证（R2 暂不启用）  
> **本文件只描述上线准备步骤。以下生产操作均未执行：生产 Migration、生产 Worker 发布、正式 DNS 修改、自定义域名切换、旧 Pages 项目删除。**

---

## 0. 上线前门禁（必须在本地全部通过）

```bash
npm ci
npm run typecheck          # 前后端严格类型检查
npm run test:unit          # 单元测试
npm run db:migrate:local   # 本地应用 0001–0016
npm run dev                # 另开终端保持 127.0.0.1:5173 运行
npm run test:db            # 数据库回归
npm run test:auth          # 认证回归
npm run test:problems      # 问题系统回归
npm run test:solutions     # 方案系统回归
npm run test:community     # 用户中心 / 通知 / 举报 / 互动回归
npm run test:admin         # 管理后台 / 运营 / 上传降级 / SEO 回归
npm run test:ai            # AI 降级 / 限流 / 审计回归
npm run build              # 前端 + Worker 生产构建
npm run cf:deploy:dry-run  # Worker 打包校验（不发布）
```

当前本地实测基线（2026-11-30）：

| 测试 | 结果 |
|------|------|
| 类型检查 | 通过 |
| 单元测试 | 74 / 74 |
| 数据库回归 | 63 / 63 |
| 认证回归 | 57 / 57 |
| 问题系统 | 103 / 103 |
| 方案系统 | 138 / 138 |
| 社区 / 用户中心 | 81 / 81 |
| 管理后台 / 运营 | 56 / 56 |
| AI 辅助 | 25 / 25 |
| 前端生产构建 | 通过 |
| Worker dry-run 打包 | 通过（531.78 KiB / gzip 105.47 KiB，仅 DB + ASSETS，无 STORAGE） |

浏览器人工验证（本地）：首页真实统计与真实内容、注册并发布纯文字问题、`/ask` 无上传控件、默认字母头像、问题详情、六语切换、管理后台、390px 手机布局，控制台无错误；无任何 R2 网络请求。

---

## 1. Cloudflare Workers 部署配置

关键配置文件：`wrangler.jsonc`

- `name`: `my-static-site`（与 Cloudflare Workers Builds 目标 Worker 一致）
- `main`: `server/index.ts`
- `compatibility_date`: `2025-01-15`，`nodejs_compat`
- `assets.directory`: `./dist/client`，`not_found_handling: single-page-application`，绑定 `ASSETS`
- `d1_databases[0]`: 绑定 `DB`，数据库名 `solve-one-db`，`migrations_dir: migrations`
- **无 `r2_buckets` 配置**：当前为零 R2 费用部署，Worker 不绑定 `STORAGE`
- `observability.enabled`: `true`（Workers Logs）
- `limits.cpu_ms`: `50`

**生产环境必须覆盖 `APP_ENV=production`**（`wrangler.jsonc` 顶层为 development，供本地开发使用）。`npm run cf:deploy` 已固定传入：

```bash
npm run build
npx wrangler deploy --var APP_ENV:production
```

`APP_ENV=production` 的影响（安全相关）：

- Session / CSRF Cookie 设置 `Secure`
- 关闭 `AUTH_TEST_MODE` 的本地 Turnstile 绕过
- Turnstile 未配置时不再静默放行

若改用 Dashboard 或 CI 发布，必须显式设置 `APP_ENV=production`。

**GitHub Actions（手动触发）**：仓库已提供 `.github/workflows/deploy-worker.yml`，仅支持 `workflow_dispatch`，不会在 push 时自动部署。需要仓库 Secrets：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`；建议为 `production` Environment 配置 Required reviewers。迁移默认不自动执行，需勾选且已手动备份。

> 免 R2：由于不声明 `STORAGE` 绑定，部署无需开通 R2、无需创建 Bucket，也不会产生 R2 费用。

---

## 2. D1 生产 Migration 执行清单

迁移文件：`migrations/0001_extensions.sql` … `0016_user_center_community_admin_ai.sql`（共 16 个，只允许前进，无回滚脚本）。

1. 创建生产数据库（仅一次）：

   ```bash
   npx wrangler login
   npx wrangler d1 create solve-one-db
   ```

   将返回的 `database_id` 填入 `wrangler.jsonc` 的 `d1_databases[0].database_id`（当前为本地占位 `48c38b30-...`，发布前必须替换为生产 ID）。

2. **先备份**（见第 10 节）。

3. 查看待执行列表：

   ```bash
   npx wrangler d1 migrations list solve-one-db --remote
   ```

4. 按顺序执行：

   ```bash
   npx wrangler d1 migrations apply solve-one-db --remote
   ```

5. 校验对象（抽样）：

   ```bash
   npx wrangler d1 execute solve-one-db --remote --command \
     "SELECT name, type FROM sqlite_master WHERE type IN ('table','index','trigger') ORDER BY type, name"
   ```

   必须存在：`users`、`problems`、`solutions`、`comments`、`votes`、`bookmarks`、`solution_bookmarks`、`notifications`、`reports`、`reputation_logs`、`audit_logs`、`uploads`、`contribution_events`、`ai_usage_logs`、`account_deletion_requests`、`translations`、`categories`、`tags`、`problem_tags`、`sessions`、`auth_tokens`、`auth_rate_limits` 以及不可变/约束触发器。

6. 校验种子数据（`0011_seed.sql`）：分类与标签存在，重复执行迁移不会重复写入。

> 迁移 0013–0016 包含约束与触发器（方案验证、评论、审计不可变、贡献事件不可更新）。不得跳过或手工修改执行顺序。

---

## 3. 文件存储：当前不启用 R2

当前生产环境**不使用 Cloudflare R2**，无需开通 R2 服务、无需创建 Bucket、无任何 R2 费用。

- [x] `wrangler.jsonc` 已移除 `r2_buckets`，Worker 不声明 `STORAGE` 绑定
- [x] `STORAGE` 为可选绑定；未配置时上传接口明确返回 `503 UPLOADS_DISABLED`
- [x] 前端已移除头像 / 问题图片 / 方案证据的上传入口
- [x] 头像使用用户名首字母生成的默认头像；方案证据仅支持文字说明与可选外部链接
- [x] 保留 `uploads` 表与 `problems.image_url` 结构，不做破坏性迁移，便于日后恢复
- [x] 不将文件写入 D1，不使用 Worker 内存伪装持久存储

**日后重新启用 R2 时**：

1. 在 Dashboard 开通 R2（注意计费）。
2. 创建 Bucket：`npx wrangler r2 bucket create solve-one-storage`
3. 在 `wrangler.jsonc` 恢复绑定：
   ```jsonc
   "r2_buckets": [{ "binding": "STORAGE", "bucket_name": "solve-one-storage" }]
   ```
4. 重新部署；上传接口与前端入口按现有代码恢复（服务层逻辑已保留）。

---

## 4. Turnstile 生产配置清单

- [ ] Cloudflare Dashboard → Turnstile → 新建 Widget，域名包含 `no996noicu.com` 与 `www.no996noicu.com`
- [ ] 将 Site Key 写入环境变量 `TURNSTILE_SITE_KEY`（公开值）
- [ ] 将 Secret 写入 Worker Secret `TURNSTILE_SECRET_KEY`
- [ ] **生产不得设置** `AUTH_TEST_MODE` 与 `TURNSTILE_BYPASS_TOKEN`
- [ ] 确认 `/api/config` 返回 `features.turnstile=true`、`features.turnstileTestMode=false`
- [ ] 登录、注册页面显示真实 Widget；Token 过期/失败时前端会清空 Token 并提示
- [ ] 服务端始终调用 `siteverify`，不接受前端“已验证”声明
- [ ] 首次部署后用真实浏览器完成一次登录与注册验证

---

## 5. 邮件服务配置清单

实现：`server/services/email.ts`（Resend HTTP API）。

- [ ] 在 Resend 验证发信域名（SPF / DKIM / DMARC），发件地址如 `noreply@no996noicu.com`
- [ ] 设置 Worker Secret `RESEND_API_KEY`
- [ ] 设置环境变量 `RESEND_FROM_EMAIL=noreply@no996noicu.com`
- [ ] 确认 `/api/config` 返回 `features.email=true`
- [ ] 验证邮箱验证邮件、重发验证、忘记密码、重置密码链路
- [ ] 未配置密钥时接口返回“未发送”状态且页面明确提示，**不得**显示发送成功
- [ ] 邮件正文包含的令牌仅出现在链接中，禁止写入日志与审计详情

---

## 6. AI Provider 配置清单

实现：`server/services/ai.ts`，OpenAI 兼容 `/chat/completions`。

- [ ] 设置 Worker Secret `AI_API_KEY`
- [ ] 设置环境变量：`AI_BASE_URL`（如 `https://api.openai.com/v1`）、`AI_MODEL`、`AI_MAX_OUTPUT_TOKENS`
- [ ] 确认 `/api/ai/status` 返回 `configured=true`，`/api/config` 返回 `features.ai=true`
- [ ] 验证功能：问题分析、相似问题（纯 D1，不依赖 AI）、方案总结、方案辅助、翻译
- [ ] 确认 AI 结果在 UI 中标记为 AI 辅助内容；AI 不得更改验证/采纳状态
- [ ] 确认限流生效（每用户每功能），超出返回 429
- [ ] 确认 `ai_usage_logs` 记录 tokens、状态、错误码，且不存储提示词正文
- [ ] 未配置或调用失败时核心问题/方案功能不受影响（503 `AI_NOT_CONFIGURED` 或 502）
- [ ] 无需配置时保持为空：系统会诚实降级，不会伪造 AI 响应

---

## 7. Worker Secrets 清单

通过 `npx wrangler secret put <NAME>` 注入（或 Dashboard → Settings → Variables and Secrets）：

| Secret | 必需 | 说明 |
|--------|------|------|
| `SESSION_SECRET` | 是 | ≥ 64 位随机十六进制（`openssl rand -hex 32`） |
| `PASSWORD_PEPPER` | 是 | ≥ 32 位随机十六进制，PBKDF2 额外保护；上线后不可更改（否则密码全部失效） |
| `TURNSTILE_SECRET_KEY` | 是（启用 Turnstile） | Cloudflare Turnstile Secret |
| `RESEND_API_KEY` | 是（启用邮件） | Resend API Key |
| `AI_API_KEY` | 否（启用 AI） | OpenAI 兼容服务 Key |

禁止提交到 Git；`.dev.vars` 已在 `.gitignore` 中。

---

## 8. 环境变量清单（vars）

| 变量 | 生产值 | 说明 |
|------|--------|------|
| `APP_NAME` | `SOLVE ONE` | 展示名 |
| `APP_ENV` | `production` | **必须**；影响 Cookie Secure 与测试绕过 |
| `APP_ORIGIN` | `https://no996noicu.com` | 邮件链接与 SEO 绝对地址 |
| `TURNSTILE_SITE_KEY` | 真实 Site Key | 公开值 |
| `AI_BASE_URL` | 如 `https://api.openai.com/v1` | 可选 |
| `AI_MODEL` | 如 `gpt-4o-mini` | 可选 |
| `AI_MAX_OUTPUT_TOKENS` | 如 `800` | 可选 |
| `CONTRIBUTION_POINTS_ENABLED` | `false` | **默认关闭**；积分规则确认后才可设为 `true` |

---

## 9. 自定义域名迁移步骤（本阶段不执行）

1. 确认 `no996noicu.com` 的 DNS 托管在 Cloudflare，且当前旧 Pages 项目仍在线。
2. Workers & Pages → `my-static-site` → Settings → Domains & Routes → Add → Custom Domain。
3. 添加 `no996noicu.com`；如需 `www`，再添加 `www.no996noicu.com`（或在 Rules 配置 301 到主域）。
4. 等待证书签发与路由生效；验证 HTTPS、Cookie `Secure`、CSRF、Turnstile。
5. 保留旧 Pages 项目与旧 DNS 记录，观察期（建议 ≥ 7 天）内不删除。
6. 观察期结束后，经明确授权再清理旧项目与冗余 DNS 记录。

注意：自定义域名绑定会改变线上流量入口，属于发布操作，须单独授权。

---

## 10. 上线前备份方案

1. **D1 全量导出**（发布 Migration 前必须执行）：

   ```bash
   npx wrangler d1 export solve-one-db --remote --output backups/solve-one-$(date +%Y%m%d-%H%M).sql
   ```

2. 备份文件保存在项目外或安全存储，不提交 Git（确认 `.gitignore` 覆盖 `backups/`）。
3. 记录本次部署的 Worker 版本 ID（`npx wrangler deployments list`）。
4. 保存当前生产 Secrets 名称清单（不保存明文）。
5. 首次上线前额外导出一次 `sqlite_master` 结构与种子数据校验结果。
6. 当前未启用 R2，无需备份对象存储；`uploads` 表保留但无新增记录。

---

## 11. 部署后健康检查

按顺序执行：

1. `GET https://no996noicu.com/api/health` → 200，`env=production`
2. `GET https://no996noicu.com/api/config` → `turnstileTestMode=false`，`features` 与预期一致，且**不含任何密钥字段**
3. `GET /robots.txt` → 包含 `Disallow: /admin`、`/settings`、`/notifications` 等私有路径
4. `GET /sitemap.xml` → 包含真实问题链接，域名正确
5. 真实浏览器：注册 → 邮箱验证 → 登录 → 发布问题 → 提交方案 → 评论 → 通知 → 采纳 → 独立验证
6. 上传接口返回 `503 UPLOADS_DISABLED`；新用户头像显示为姓名首字母；问题与方案文本发布正常
7. 管理后台：统计数字与数据库一致；隐藏/恢复内容；处理举报；查看审计
8. 六语言切换与深层链接刷新
9. `npx wrangler tail my-static-site` 观察结构化错误日志，确认无敏感字段
10. 检查 `ai_usage_logs`、`auth_rate_limits`、`audit_logs` 有真实写入

期望：健康检查全部通过；失败时立即进入回滚流程，不继续放量。

---

## 12. 故障回滚方案

### 代码回滚

```bash
npx wrangler deployments list
npx wrangler rollback <deployment-id>
```

或重新部署上一已知良好版本。

### 数据回滚

- D1 Migration 为前向迁移，**没有自动 down 脚本**。
- 若新版本仅代码问题：回滚 Worker 即可，数据库保持兼容（迁移均为增量、向后兼容）。
- 若迁移本身导致数据问题：使用第 10 节导出文件恢复到新的 D1 数据库，更新 `wrangler.jsonc` 的 `database_id` 后重新发布；禁止直接在生产库执行破坏性 SQL。
- 当前未启用 R2，无对象存储回滚需求；`uploads` 表结构保留且不会被写入。

### 应急预案

- Turnstile 故障：确认 `TURNSTILE_SECRET_KEY` 与 Widget 域名；不得在生产开启测试绕过。
- 邮件服务故障：页面显示未发送提示；恢复 Resend 后重发验证/重置邮件。
- AI 故障：核心功能不受影响；必要时清空 `AI_API_KEY` 以诚实降级。
- 数据库连接/限流异常：查看 `wrangler tail` 与 Workers Logs，按错误码定位；限流阈值集中配置。

---

## 附：发布操作授权边界

以下操作在本阶段**未执行且需单独授权**：

- 运行生产 D1 Migration
- 发布生产 Worker
- 修改正式 DNS
- 切换自定义域名
- 删除旧 Pages 项目

代码与配置已准备完毕，获得授权后按第 1–11 节顺序执行即可。
