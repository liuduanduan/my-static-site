import { createRouter, createWebHistory } from 'vue-router'
import type { RouteRecordRaw } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { safeRedirect } from '@/utils/authErrors'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/pages/HomePage.vue'),
    meta: { titleKey: 'pages.home.title' },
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
  {
    path: '/discover',
    redirect: { name: 'problems' },
  },
  {
    path: '/problems',
    name: 'problems',
    component: () => import('@/pages/ProblemsPage.vue'),
    meta: { titleKey: 'problems.listTitle' },
  },
  {
    path: '/problems/:id',
    name: 'problem-detail',
    component: () => import('@/pages/ProblemDetailPage.vue'),
    meta: { titleKey: 'problems.listTitle' },
  },
  {
    path: '/solutions/:id',
    name: 'solution-detail',
    component: () => import('@/pages/SolutionDetailPage.vue'),
    meta: { titleKey: 'solutions.sectionTitle' },
  },
  {
    path: '/problems/:id/edit',
    name: 'problem-edit',
    component: () => import('@/pages/EditProblemPage.vue'),
    meta: { titleKey: 'problems.editTitle', requiresAuth: true },
  },
  {
    path: '/ask',
    name: 'ask',
    component: () => import('@/pages/AskProblemPage.vue'),
    meta: { titleKey: 'problems.createTitle', requiresAuth: true },
  },
  {
    path: '/my/problems',
    name: 'my-problems',
    component: () => import('@/pages/MyProblemsPage.vue'),
    meta: { titleKey: 'problems.myTitle', requiresAuth: true },
  },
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
  {
    path: '/contributors',
    name: 'contributors',
    component: () => import('@/pages/ContributorsPage.vue'),
    meta: { titleKey: 'contributions.title' },
  },
  {
    path: '/admin',
    name: 'admin',
    component: () => import('@/pages/AdminPage.vue'),
    meta: { titleKey: 'admin.title', requiresAuth: true, roles: ['admin', 'moderator'] },
  },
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
