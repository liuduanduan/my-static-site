import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { safeRedirect } from '@/utils/authErrors'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/views/insight/InsightHome.vue'),
    meta: { titleKey: 'insight.homeTitle' },
  },
  {
    path: '/login',
    name: 'login',
    component: () => import('@/pages/LoginPage.vue'),
    meta: { titleKey: 'auth.signInTitle', guestOnly: true },
  },
  {
    path: '/register',
    name: 'register',
    component: () => import('@/pages/RegisterPage.vue'),
    meta: { titleKey: 'auth.signUpTitle', guestOnly: true },
  },
  {
    path: '/forgot-password',
    name: 'forgot-password',
    component: () => import('@/pages/ForgotPasswordPage.vue'),
    meta: { titleKey: 'auth.forgotTitle', guestOnly: true },
  },
  {
    path: '/reset-password',
    name: 'reset-password',
    component: () => import('@/pages/ResetPasswordPage.vue'),
    meta: { titleKey: 'auth.resetTitle', guestOnly: true },
  },
  {
    path: '/verify-email',
    name: 'verify-email',
    component: () => import('@/pages/VerifyEmailPage.vue'),
    meta: { titleKey: 'auth.verifyTitle' },
  },
  // ============ 旧 SOLVE ONE 业务路由 → redirect 到 AI INSIGHT ============
  { path: '/discover', redirect: '/insight' },
  { path: '/discover/problems', redirect: '/insight' },
  { path: '/discover/problems/:slug', redirect: '/insight' },
  { path: '/discover/categories/:slug', redirect: '/insight' },
  { path: '/discover/sources', redirect: '/insight' },
  { path: '/discover/sources/:id', redirect: '/insight' },
  { path: '/problems', redirect: '/insight' },
  { path: '/problems/:id', redirect: '/insight' },
  { path: '/problems/:id/edit', redirect: '/insight' },
  { path: '/solutions/:id', redirect: '/insight' },
  { path: '/ask', redirect: '/insight' },
  { path: '/my/problems', redirect: '/insight' },
  { path: '/contributors', redirect: '/insight' },
  // ============ AI INSIGHT 公开页面（保留不动） ============
  { path: '/insight', name: 'insight-home', component: () => import('@/views/insight/InsightHome.vue'), meta: { titleKey: 'insight.homeTitle' } },
  { path: '/insight/articles/:lang/:slug', name: 'insight-article', component: () => import('@/views/insight/InsightArticleDetail.vue'), meta: { titleKey: 'insight.articleTitle' } },
  { path: '/insight/categories/:slug/:lang', name: 'insight-category', component: () => import('@/views/insight/InsightCategory.vue'), meta: { titleKey: 'insight.categoryTitle' } },
  { path: '/insight/topics', name: 'insight-topics', component: () => import('@/views/insight/InsightTopicsList.vue'), meta: { titleKey: 'insight.topicsTitle' } },
  { path: '/insight/topics/:slug/:lang', name: 'insight-topic', component: () => import('@/views/insight/InsightTopicDetail.vue'), meta: { titleKey: 'insight.topicTitle' } },
  { path: '/insight/authors/:slug', name: 'insight-author', component: () => import('@/views/insight/InsightAuthor.vue'), meta: { titleKey: 'insight.authorTitle' } },
  { path: '/insight/search', name: 'insight-search', component: () => import('@/views/insight/InsightSearch.vue'), meta: { titleKey: 'insight.searchTitle' } },
  { path: '/insight/about', name: 'insight-about', component: () => import('@/views/insight/InsightAbout.vue'), meta: { titleKey: 'insight.aboutTitle' } },
  { path: '/insight/contact', name: 'insight-contact', component: () => import('@/views/insight/InsightContact.vue'), meta: { titleKey: 'insight.contactTitle' } },
  { path: '/insight/editorial-policy', name: 'insight-editorial', component: () => import('@/views/insight/InsightEditorialPolicy.vue'), meta: { titleKey: 'insight.editorialTitle' } },
  { path: '/insight/sources-policy', name: 'insight-sources-policy', component: () => import('@/views/insight/InsightSourcesPolicy.vue'), meta: { titleKey: 'insight.sourcesPolicyTitle' } },
  { path: '/insight/privacy', name: 'insight-privacy', component: () => import('@/views/insight/InsightPrivacy.vue'), meta: { titleKey: 'insight.privacyTitle' } },
  // ============ 用户中心（保留） ============
  {
    path: '/users/:username',
    name: 'user-profile',
    component: () => import('@/pages/UserProfilePage.vue'),
    meta: { titleKey: 'profile.title' },
  },
  {
    path: '/settings',
    name: 'settings',
    component: () => import('@/pages/SettingsPage.vue'),
    meta: { titleKey: 'settings.title', requiresAuth: true },
  },
  {
    path: '/notifications',
    name: 'notifications',
    component: () => import('@/pages/NotificationsPage.vue'),
    meta: { titleKey: 'notifications.title', requiresAuth: true },
  },
  {
    path: '/bookmarks',
    name: 'bookmarks',
    component: () => import('@/pages/BookmarksPage.vue'),
    meta: { titleKey: 'bookmarks.title', requiresAuth: true },
  },
  // ============ 管理后台（保留） ============
  {
    path: '/admin',
    name: 'admin',
    component: () => import('@/pages/AdminPage.vue'),
    meta: { titleKey: 'admin.title', requiresAuth: true, roles: ['admin', 'moderator'] },
  },
  {
    path: '/admin/insight',
    name: 'admin-insight',
    component: () => import('@/views/admin/AdminInsightDashboard.vue'),
    meta: { titleKey: 'admin.insightTitle', requiresAuth: true, roles: ['admin'] },
  },
  // ============ SPA 404 fallback ============
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/pages/NotFoundPage.vue'),
    meta: { titleKey: 'notFound.title', noindex: true },
  },
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

router.beforeEach(async (to) => {
  const auth = useAuthStore()
  await auth.ensureLoaded()

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  const roles = to.meta.roles as string[] | undefined
  if (roles && (!auth.user || !roles.includes(auth.user.role))) {
    return { name: 'home' }
  }
  if (to.meta.guestOnly && auth.isAuthenticated) {
    return safeRedirect(to.query.redirect) ?? { name: 'home' }
  }
  return true
})

export default router
