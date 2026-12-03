<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import Navbar from '@/components/layout/Navbar.vue'
import Footer from '@/components/layout/Footer.vue'
import InsightHeader from '@/components/insight/InsightHeader.vue'
import InsightFooter from '@/components/insight/InsightFooter.vue'

const route = useRoute()

const isInsight = computed(() => route.path.startsWith('/insight'))
</script>

<template>
  <div class="min-h-screen flex flex-col bg-[var(--color-bg)]">
    <InsightHeader v-if="isInsight" />
    <Navbar v-else />
    <main class="flex-1">
      <slot />
    </main>
    <InsightFooter v-if="isInsight" />
    <Footer v-else />
  </div>
</template>
