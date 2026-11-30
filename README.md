# SOLVE ONE

> Every Problem Deserves A Solution.

全球问题解决平台。用户可以发布问题，全球贡献者可以提交解决方案、评论、验证方案，最终帮助提问者真正解决问题。

**访问入口**：https://no996noicu.com

---

## 技术栈

| 层 | 技术 |
|----|------|
| 前端 | Vue 3 · Vite · TypeScript · Tailwind CSS v4 · Pinia · Vue Router · Vue I18n · Lucide |
| 后端 | Cloudflare Workers · TypeScript · Hono |
| ORM | Drizzle ORM |
| 数据库 | Cloudflare D1（SQLite） |
| 文件 | 暂不启用（零 R2 费用；上传接口返回 503，头像使用用户名首字母） |
| 认证 | 自建账号系统 · PBKDF2 · HttpOnly Cookie · CSRF · Turnstile |
| 部署 | Cloudflare Workers · Wrangler |

---

## 当前阶段

阶段 1–10 开发完成，进入上线准备（尚未执行生产部署）。

- [x] 项目初始化、六语国际化、Apple 式极简首页
- [x] 自建认证（注册 / 登录 / Session / CSRF / Turnstile / 邮箱验证 / 密码重置）
- [x] 问题系统、解决方案系统、采纳与独立验证
- [x] 评论 / 投票 / 收藏 / 通知 / 举报
- [x] 用户中心、贡献体系、排行榜
- [x] AI 辅助（未配置时诚实降级）
- [x] 管理后台、用户管理、内容审核、分类与标签管理
- [x] SEO、安全与性能优化
- [x] 取消 R2 依赖（上传功能暂时关闭，保留数据结构以便日后恢复）
- [ ] 正式上线（按 [`docs/deployment-readiness.md`](./docs/deployment-readiness.md) 执行，需单独授权）

旧版本（AI 工具目录）已归档到 [`legacy/`](./legacy/)，不影响新项目。

---

## 开发

### 环境要求

- Node.js ≥ 20
- npm ≥ 10

### 安装

```bash
npm install
```

### 配置环境变量

```bash
cp .dev.vars.example .dev.vars
# 编辑 .dev.vars，填入真实密钥（仅本地使用，不会部署）
```

### 本地开发

```bash
# 启动前后端一体 dev server
# - 前端：http://127.0.0.1:5173
# - Workers：由 @cloudflare/vite-plugin 自动启动 miniflare，同源代理 /api/*
# - D1：使用本地 SQLite 模拟
npm run dev
```

### 初始化本地 D1（首次）

```bash
# 创建 wrangler 配置中的本地数据库
npx wrangler d1 create solve-one-db --local

# 应用迁移
npm run db:migrate:local
```

### 构建

```bash
npm run build
```

### 类型检查

```bash
npm run typecheck
```

### 单元测试

```bash
npm run test:unit
```

---

## 部署到 Cloudflare

**完整上线清单见 [`docs/deployment-readiness.md`](./docs/deployment-readiness.md)**，包含 D1、Turnstile、邮件、AI、Secrets、环境变量、域名迁移、备份、健康检查与回滚。当前生产**不使用 R2**，无需创建 Bucket 或启用 R2 服务。以下为最简步骤：

### 1. 创建远程 D1 数据库

```bash
npx wrangler login
npx wrangler d1 create solve-one-db
# 把返回的 database_id 填进 wrangler.jsonc 的 d1_databases[0].database_id
```

### 2. 注入生产密钥

```bash
npx wrangler secret put SESSION_SECRET
npx wrangler secret put PASSWORD_PEPPER
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put RESEND_API_KEY
# 可选：npx wrangler secret put AI_API_KEY
```

### 3. 应用远程迁移（先备份）

```bash
npx wrangler d1 export solve-one-db --remote --output backups/pre-deploy.sql
npm run db:migrate:remote
```

### 4. 部署

```bash
npm run cf:deploy   # 已固定传入 --var APP_ENV:production
```

### 5. 绑定自定义域名

Cloudflare Dashboard → Workers & Pages → my-static-site → Settings → Domains & Routes → 添加 `no996noicu.com`（详见上线清单）。

---

## 项目结构

```
.
├── src/                  前端 Vue 3 源码
│   ├── assets/           静态资源 & 样式
│   ├── components/       通用组件
│   ├── layouts/          布局
│   ├── pages/            页面（按路由）
│   ├── router/           路由配置
│   ├── stores/           Pinia 状态
│   ├── services/         API 客户端
│   ├── composables/      组合式函数
│   ├── types/            前端类型
│   ├── utils/            工具函数
│   ├── i18n/             国际化（含 6 个语言文件）
│   ├── App.vue
│   └── main.ts
├── server/               Cloudflare Workers 源码
│   ├── routes/           Hono 路由
│   ├── middleware/       中间件（认证、CSRF、语言识别等）
│   ├── services/         业务逻辑
│   ├── validators/       Zod schema
│   ├── db/               Drizzle schema 和查询
│   ├── auth/             认证逻辑
│   ├── types/            Workers 类型
│   └── index.ts          Workers 入口
├── migrations/           D1 SQL 迁移（纳入 Git）
├── public/               静态资源
├── tests/                测试
├── docs/                 项目文档
├── legacy/               旧版（AI 工具目录）归档，仅供参考
├── wrangler.jsonc        Cloudflare Workers 配置
├── vite.config.ts        Vite 配置
├── drizzle.config.ts     Drizzle Kit 配置
└── package.json
```

---

## 国际化（i18n）

支持语言：`zh-CN`（默认）、`en`、`ja`、`ko`、`vi`、`es`

**自动识别优先级**：
1. localStorage / Cookie 中的用户偏好
2. 浏览器 `Accept-Language`
3. Cloudflare `request.cf.country`（仅辅助判断）
4. 默认 `zh-CN`

**手动切换**：导航栏切换器；个人中心可保存语言偏好到 D1。

**内容翻译原则**：用户原始内容保留原文；AI 翻译作为独立展示，标记机器翻译、不覆盖原文。

---

## 设计规范

| 元素 | 值 |
|------|-----|
| 主色 | `#2563EB` |
| 主背景 | `#FFFFFF` |
| 次背景 | `#F7F8FA` |
| 主文字 | `#111827` |
| 辅助文字 | `#6B7280` |
| 字体 | Inter + Noto Sans SC |
| 风格 | Apple 式极简国际化 |

---

## License

TBD
