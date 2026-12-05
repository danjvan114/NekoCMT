import { createRouter, createWebHistory } from 'vue-router'
import { ensure, useSession } from './session'
import AdminLayout from './layouts/AdminLayout.vue'

/* 路由就是页面：刷新、复制地址、后退键都得能用，所以状态尽量放地址里 */
const routes = [
  {
    path: '/loginpage',
    name: 'login',
    component: () => import('./views/LoginPage.vue'),
    meta: { guest: true }
  },
  {
    path: '/',
    component: AdminLayout,
    children: [
      { path: '', name: 'submissions', component: () => import('./views/SubmissionList.vue') },
      {
        path: 'submit',
        name: 'submit',
        component: () => import('./views/SubmissionForm.vue')
      },
      {
        path: 'submit/:wid',
        name: 'submit-edit',
        component: () => import('./views/SubmissionForm.vue'),
        props: true
      },
      { path: 'messages', name: 'messages', component: () => import('./views/MessagesView.vue') },
      { path: 'docs', name: 'docs', component: () => import('./views/DocsView.vue') }
    ]
  },
  { path: '/:pathMatch(.*)*', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 })
})

router.beforeEach(async (to) => {
  const { user } = useSession()
  await ensure()

  // 登录页：已登录就没必要再登
  if (to.meta.guest) return user.value ? { path: '/' } : true

  // 其余页面都要登录，登录后回到原本想去的地方
  if (!user.value) return { path: '/loginpage', query: { from: to.fullPath } }
  return true
})

export default router
