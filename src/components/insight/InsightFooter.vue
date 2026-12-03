<script setup lang="ts">
const year = new Date().getFullYear()
</script>

<template>
  <footer class="mt-16 border-t border-gray-200 bg-slate-900 text-slate-300">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div class="grid grid-cols-2 md:grid-cols-4 gap-8">
        <div class="col-span-2 md:col-span-1">
          <div class="flex items-center gap-2 mb-3">
            <div class="w-8 h-8 bg-white rounded-md flex items-center justify-center text-slate-900 font-bold text-xs">
              AI
            </div>
            <span class="text-white font-bold text-lg tracking-tight">INSIGHT</span>
          </div>
          <p class="text-sm text-slate-400 leading-relaxed">
            面向全球 AI 从业者的专业科技媒体。模型动态、行业洞察、深度解读。
          </p>
        </div>

        <div>
          <h4 class="text-white font-semibold text-sm mb-3">Sections</h4>
          <ul class="space-y-2 text-sm">
            <li><RouterLink to="/insight/categories/news/zh-CN" class="hover:text-white transition">News</RouterLink></li>
            <li><RouterLink to="/insight/categories/model-dynamics/zh-CN" class="hover:text-white transition">Models</RouterLink></li>
            <li><RouterLink to="/insight/categories/industry/zh-CN" class="hover:text-white transition">Industry</RouterLink></li>
            <li><RouterLink to="/insight/categories/deep-dive/zh-CN" class="hover:text-white transition">Deep Dive</RouterLink></li>
            <li><RouterLink to="/insight/topics" class="hover:text-white transition">Topics</RouterLink></li>
          </ul>
        </div>

        <div>
          <h4 class="text-white font-semibold text-sm mb-3">Company</h4>
          <ul class="space-y-2 text-sm">
            <li><RouterLink to="/insight/about" class="hover:text-white transition">About</RouterLink></li>
            <li><RouterLink to="/insight/contact" class="hover:text-white transition">Contact</RouterLink></li>
            <li><RouterLink to="/insight/editorial-policy" class="hover:text-white transition">Editorial Policy</RouterLink></li>
            <li><RouterLink to="/insight/sources-policy" class="hover:text-white transition">Sources Policy</RouterLink></li>
          </ul>
        </div>

        <div>
          <h4 class="text-white font-semibold text-sm mb-3">Legal</h4>
          <ul class="space-y-2 text-sm">
            <li><RouterLink to="/insight/privacy" class="hover:text-white transition">Privacy</RouterLink></li>
            <li><a href="/insight/rss.xml" class="hover:text-white transition">RSS</a></li>
            <li><a href="https://creativecommons.org/" class="hover:text-white transition" target="_blank" rel="noopener">Licensing</a></li>
          </ul>
        </div>
      </div>

      <div class="mt-10 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
        <span>© {{ year }} AI INSIGHT. All rights reserved.</span>
        <span>no996noicu.com</span>
      </div>
    </div>
  </footer>
</template>
