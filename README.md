# Website Starter

A clean starter based on Vue 3, TypeScript, Vite, Hono and Cloudflare Workers.

## Requirements

- Node.js 20+
- npm 10+

## Local development

```bash
npm install
npm run dev
```

## Checks and build

```bash
npm run typecheck
npm run build
```

## Cloudflare

The Worker serves the built SPA through the `ASSETS` binding. The existing D1 binding is retained for future features; no application tables or migrations are included in this starter.

```bash
npm run cf:deploy:dry-run
npm run cf:deploy
```

The Worker name and D1 binding identifiers are retained to avoid changing existing Cloudflare resources. This repository cleanup does not deploy anything to Cloudflare.
