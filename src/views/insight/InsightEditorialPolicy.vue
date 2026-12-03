<script setup lang="ts">
import { useSeo } from '@/composables/useSeo'
useSeo(() => ({ title: '编辑政策 · AI INSIGHT', path: '/insight/editorial-policy', type: 'website' }))
</script>

<template>
  <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 mb-8">编辑政策</h1>
    <div class="prose prose-slate max-w-none text-slate-700 leading-relaxed space-y-5">
      <h2 class="text-xl font-bold text-slate-900 mt-8">1. 新闻来源</h2>
      <p>AI INSIGHT 从公开可信的科技媒体、公司博客、研究机构和学术来源采集新闻。我们优先选择官方一手来源。</p>
      <h2 class="text-xl font-bold text-slate-900 mt-8">2. 事实核查</h2>
      <p>所有发布的新闻必须经过事实核查环节。AI 生成的摘要和分析仅作为草稿，必须由人工审核确认。</p>
      <h2 class="text-xl font-bold text-slate-900 mt-8">3. AI 内容处理</h2>
      <ul class="list-disc list-inside space-y-1">
        <li>AI 仅负责生成摘要、分类建议和深度分析草稿。</li>
        <li>AI 不得凭空补充新闻事实、数据或引述。</li>
        <li>AI 生成的所有内容必须标注，区分编辑观点。</li>
        <li>AI 输出永远不会自动发布。</li>
      </ul>
      <h2 class="text-xl font-bold text-slate-900 mt-8">4. 透明度</h2>
      <p>每篇文章都附有原始来源链接、发布时间和编辑信息。读者可以追溯所有信息的源头。</p>
      <h2 class="text-xl font-bold text-slate-900 mt-8">5. 更正与撤回</h2>
      <p>发现错误时我们会尽快更正或撤回文章，并保留更正记录。读者可通过联系页面反馈勘误。</p>
    </div>
  </div>
</template>
