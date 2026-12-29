import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'home', component: () => import('../views/HomeView.vue') },
    { path: '/projects/:owner/:repo', name: 'project-detail', component: () => import('../views/ProjectDetailView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

export default router
