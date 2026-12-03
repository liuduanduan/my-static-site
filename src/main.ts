import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { createI18nInstance } from './i18n'
import { useLocaleStore } from './stores/locale'
import './assets/styles/main.css'

async function bootstrap() {
  const app = createApp(App)
  const pinia = createPinia()
  app.use(pinia)

  // 初始化语言状态（在挂载前完成，避免闪烁）
  const localeStore = useLocaleStore(pinia)
  await localeStore.initLocale()

  const i18n = createI18nInstance(localeStore.currentLocale)
  app.use(i18n)
  app.use(router)

  // 同步 html lang 属性
  document.documentElement.lang = localeStore.currentLocale

  app.mount('#app')
}

bootstrap().catch((err) => {
  console.error('[AI INSIGHT] Bootstrap failed:', err)
})
