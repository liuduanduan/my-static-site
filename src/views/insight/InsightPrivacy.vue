<script setup lang="ts">
import { useSeo } from '@/composables/useSeo'
useSeo(() => ({ title: '隐私政策 · AI INSIGHT', path: '/insight/privacy', type: 'website' }))
</script>

<template>
  <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 mb-8">隐私政策</h1>
    <div class="prose prose-slate max-w-none text-slate-700 leading-relaxed space-y-5">
      <h2 class="text-xl font-bold text-slate-900 mt-8">数据收集</h2>
      <p>我们收集匿名访问统计信息（页面浏览、来源 URL）用于了解内容受欢迎程度。</p>
      <h2 class="text-xl font-bold text-slate-900 mt-8">Cookie 使用</h2>
      <p>网站使用必要的 Cookie 保持登录状态和偏好设置。</p>
      <h2 class="text-xl font-bold text-slate-900 mt-8">数据存储</h2>
      <p>所有数据存储在 Cloudflare Workers 基础设施上，不经过任何第三方中间服务。</p>
      <h2 class="text-xl font-bold text-slate-900 mt-8">AI API Key 安全</h2>
      <p>AI 服务商的 API Key 仅存储在 Cloudflare Worker Secrets 中，永远不会暴露到前端浏览器。</p>
      <h2 class="text-xl font-bold text-slate-900 mt-8">联系我们</h2>
      <p>如需了解更多隐私相关问题，请通过联系页面与我们沟通。</p>
    </div>
  </div>
</template>
