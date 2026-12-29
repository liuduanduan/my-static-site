<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { featuredProjects } from '../data/projects'

const route = useRoute()
const project = computed(() => featuredProjects.find((item) => item.fullName.toLowerCase() === `${String(route.params.owner)}/${String(route.params.repo)}`.toLowerCase()))
watchEffect(() => {
  if (!project.value) return
  document.title = `${project.value.name}：用途介绍、项目特点与开源地址 - 开源发现`
  const description = project.value.summary.slice(0, 150)
  let meta = document.querySelector('meta[name="description"]')
  if (!meta) { meta = document.createElement('meta'); meta.setAttribute('name', 'description'); document.head.appendChild(meta) }
  meta.setAttribute('content', description)
  let canonical = document.querySelector('link[rel="canonical"]')
  if (!canonical) { canonical = document.createElement('link'); canonical.setAttribute('rel', 'canonical'); document.head.appendChild(canonical) }
  canonical.setAttribute('href', `https://no996noicu.com/projects/${project.value.fullName}/`)
})
</script>

<template>
  <main class="site-shell" style="max-width: 900px; margin: 0 auto; padding: 48px 24px;">
    <a href="/">← 返回开源发现</a>
    <article v-if="project" style="padding: 48px 0;">
      <p>{{ project.category }} · {{ project.language }}</p>
      <h1>{{ project.name }}</h1>
      <p>{{ project.fullName }}</p>
      <p>{{ project.summary }}</p>
      <h2>项目用途</h2>
      <p>{{ project.summary }}</p>
      <h2>项目标签</h2>
      <p>{{ project.tags.join(' · ') }}</p>
      <h2>许可证提示</h2>
      <p>{{ project.license }}：{{ project.licenseNote }}</p>
      <p>使用、部署或二次分发前，请以原仓库最新许可证和相关依赖许可为准。</p>
      <a :href="project.url" target="_blank" rel="noopener noreferrer">访问 GitHub 原始仓库 ↗</a>
    </article>
    <section v-else style="padding: 48px 0;">
      <h1>暂未收录这个项目</h1>
      <p>项目可能已调整或暂时不可用。</p>
      <a href="/">返回项目目录</a>
    </section>
  </main>
</template>
