<script setup lang="ts">
import { useSeo } from '@/composables/useSeo'
useSeo(() => ({ title: '来源政策 · AI INSIGHT', path: '/insight/sources-policy', type: 'website' }))
</script>

<template>
  <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 mb-8">来源政策</h1>
    <div class="prose prose-slate max-w-none text-slate-700 leading-relaxed space-y-5">
      <h2 class="text-xl font-bold text-slate-900 mt-8">允许使用的来源类型</h2>
      <ul class="list-disc list-inside space-y-1">
        <li>官方公司博客和新闻发布</li>
        <li>学术会议和 arXiv 论文</li>
        <li>公开 RSS/Atom Feed</li>
        <li>公开 API</li>
      </ul>
      <h2 class="text-xl font-bold text-slate-900 mt-8">内容使用原则</h2>
      <ul class="list-disc list-inside space-y-1">
        <li>不转载全文，只提供摘要和来源链接</li>
        <li>引用必须标注原作者和来源</li>
        <li>遵守 robots.txt 和服务条款</li>
        <li>不绕过反爬或访问限制</li>
        <li>尊重版权声明</li>
      </ul>
      <h2 class="text-xl font-bold text-slate-900 mt-8">删除请求</h2>
      <p>如果您是内容所有者并希望我们删除特定条目，请通过联系页面提交请求，我们会在 72 小时内处理。</p>
    </div>
  </div>
</template>
