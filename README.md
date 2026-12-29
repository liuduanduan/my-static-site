# 开源发现

一个面向中文用户的优质开源项目发现平台。

## 产品目标

- 首批整理 30 个值得了解的 GitHub 项目。
- 每天通过 Cloudflare Cron Trigger 自动发现 5 个近期高热度项目。
- 每个项目展示中文用途介绍、GitHub 原始地址、Star 热度、主要语言和许可证提示。
- 对许可证不明确的项目只做原创介绍和链接，不复制代码、文档或数据。

## 技术栈

- Vue 3 + TypeScript + Vite
- Hono + Cloudflare Workers
- Cloudflare D1
- GitHub REST API（公开仓库搜索）

## 每日采集

Cron 表达式：`0 1 * * *`（UTC），即北京时间每天 09:00。

采集逻辑优先查找近 14 天创建、Star 数大于 50 的非 Fork 仓库；不足 5 个时回退到近期活跃仓库。每天最多展示 5 个项目，D1 负责去重和记录采集日期。

构建时会为 88 个项目生成独立静态 HTML 页面，并自动生成包含全部项目地址的 sitemap.xml，便于搜索引擎逐页抓取。\n\n## 本地开发

```bash
npm install
npm run dev
```

## 检查与部署

```bash
npm run typecheck
npm run build
npx wrangler deploy --dry-run
```

正式部署需使用已授权的 Cloudflare 账号。

## 版权与来源

项目介绍文字由本站重新撰写。项目名称、代码、文档、商标和数据权利归各自作者或权利人所有。项目许可证以原仓库当前声明为准；本站的许可证摘要仅供初步识别，不构成法律意见。
