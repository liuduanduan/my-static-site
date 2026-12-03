<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useSeo } from '@/composables/useSeo'
useSeo(() => ({ title: '联系我们 · AI INSIGHT', path: '/insight/contact', type: 'website' }))

const form = reactive({ name: '', email: '', message: '' })
const submitted = ref(false)
</script>

<template>
  <div class="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
    <h1 class="text-3xl sm:text-4xl font-bold text-slate-900 mb-4">联系我们</h1>
    <p class="text-slate-600 mb-8">投稿、合作、反馈或勘误，欢迎留言。</p>

    <div v-if="submitted" class="bg-green-50 border border-green-200 rounded-lg p-6 text-green-800">
      <h3 class="font-bold mb-2">感谢您的留言！</h3>
      <p class="text-sm">我们会尽快处理。</p>
    </div>

    <form v-else @submit.prevent="submitted = true" class="space-y-5">
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">姓名</label>
        <input v-model="form.name" required class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
      </div>
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">邮箱</label>
        <input v-model="form.email" type="email" required class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none" />
      </div>
      <div>
        <label class="block text-sm font-medium text-slate-700 mb-1">留言</label>
        <textarea v-model="form.message" required rows="5" class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"></textarea>
      </div>
      <button type="submit" class="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium">提交</button>
    </form>
  </div>
</template>
