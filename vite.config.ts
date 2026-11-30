import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

export default defineConfig({
  plugins: [
    vue(),
    tailwindcss(),
    cloudflare(),
    {
      // 集成测试中会在请求之间执行同步的 wrangler 查询，阻塞事件循环数秒；
      // 提高开发服务器空闲连接超时，避免复用到已被关闭的 keep-alive 连接。
      name: 'solve-one-dev-keepalive',
      configureServer(server) {
        if (server.httpServer) {
          const httpServer = server.httpServer as unknown as import('node:http').Server
          httpServer.keepAliveTimeout = 120_000
          httpServer.headersTimeout = 125_000
        }
      },
    },
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@server': fileURLToPath(new URL('./server', import.meta.url)),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
  },
  build: {
    target: 'esnext',
    sourcemap: false,
    chunkSizeWarningLimit: 1000,
  },
})
