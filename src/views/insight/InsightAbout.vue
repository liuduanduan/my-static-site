<script setup lang="ts">
import { useSeo } from '@/composables/useSeo'
useSeo(() => ({ title: '关于我们 · AI INSIGHT', path: '/insight/about', type: 'website' }))
</script>

<template>
  <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 mb-8">关于 AI INSIGHT</h1>
    <div class="prose prose-slate max-w-none text-slate-700 leading-relaxed space-y-5">
      <p><strong>AI INSIGHT</strong> 是一个面向全球 AI 从业者、研究者和行业观察者的专业科技媒体门户。</p>
      <p>我们追踪人工智能领域的最新新闻、模型发布、行业动态与深度研究，致力于为中文读者带来及时、准确、有价值的 AI 资讯。</p>
      <h2 class="text-xl font-bold text-slate-900 mt-8">我们覆盖的方向</h2>
      <ul class="list-disc list-inside space-y-1">
        <li>AI 模型发布与性能对比</li>
        <li>大语言模型 (LLM) 与 AI Coding</li>
        <li>多模态 AI、AI Agents、AI Chips</li>
        <li>AI 产业动态与融资信息</li>
        <li>AI 学术论文与研究进展</li>
        <li>AI 安全、伦理与监管</li>
      </ul>
      <h2 class="text-xl font-bold text-slate-900 mt-8">我们的原则</h2>
      <ul class="list-disc list-inside space-y-1">
        <li><strong>事实第一</strong>：所有新闻必须有明确来源，标注原始链接。</li>
        <li><strong>AI 是工具</strong>：AI 生成的摘要和草稿必须经过人工审核，不得自动发布。</li>
        <li><strong>区分来源</strong>：原始事实、来源观点、AI 分析和编辑观点明确区分。</li>
        <li><strong>尊重版权</strong>：不转载第三方文章全文，只提供摘要和来源链接。</li>
      </ul>
    </div>
  </div>
</template>
