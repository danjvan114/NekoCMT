import { createRouter, createWebHistory } from 'vue-router'
import { useSession, ensureSession } from '../composables/useSession'

const routes = [
  {
    // 应用外壳（顶栏 + 侧栏）作为父路由，视图作为子路由渲染进 <router-view />
    // 新增视图：往 children 里加一条即可，外壳自动复用
    path: '/',
    component: () => import('../layouts/MainLayout.vue'),
    children: [
      { path: '', name: 'home', component: () => import('../views/HomeView.vue') },
      { path: 'library', name: 'library', component: () => import('../views/LibraryView.vue') },

      // 搜索结果页：顶栏搜索框统一落到这里，按「作品 / 程序 / 市场资源 / 用户」分 tab
      { path: 'search', name: 'search', component: () => import('../views/SearchView.vue') },

      // 市场：脚本（user.js / cue.js）列表，卡片不带封面图
      { path: 'market', name: 'market', component: () => import('../views/MarketView.vue') },
      // 市场投稿：比作品投稿简单得多（只要 标题 / 简介 / 地址或文件）
      {
        path: 'market/publish',
        name: 'market-publish',
        component: () => import('../views/MarketPublishView.vue'),
        meta: { needLogin: true }
      },

      // 作品详情：不用登录也能看，所以不加 needLogin
      { path: 'work/:wid', name: 'work', component: () => import('../views/WorkDetailView.vue') },

      // 投稿 / 编辑作品。?wid=xxx 就是编辑已有作品
      { path: 'publish', name: 'publish', component: () => import('../views/PublishView.vue'), meta: { needLogin: true } },

      // 个人相关页面：入口在顶栏（铃铛 / 下载 / 星标 / 头像菜单）
      // 都要登录 —— 没登录会被守卫拦下来，直接弹登录方式选择
      { path: 'messages', name: 'messages', component: () => import('../views/MessagesView.vue'), meta: { needLogin: true } },
      { path: 'favorites', name: 'favorites', component: () => import('../views/FavoritesView.vue'), meta: { needLogin: true } },
      { path: 'downloads', name: 'downloads', component: () => import('../views/DownloadsView.vue'), meta: { needLogin: true } },
      { path: 'profile', name: 'profile', component: () => import('../views/ProfileView.vue'), meta: { needLogin: true } },
      { path: 'settings', name: 'settings', component: () => import('../views/SettingsView.vue'), meta: { needLogin: true } }
    ]
  },

  // 试玩页：/play/:wid 独立整页跑作品，不进外壳（没有顶栏侧栏）
  { path: '/play/:wid', name: 'play', component: () => import('../views/PlayView.vue') },

  // 用户中心授权后的回跳页。不带外壳，独立整页 —— 它只负责把 login 参数交给后端。
  // ⚠️ 必须排在下面那条通配之前，否则会被重定向掉。
  { path: '/login/at', name: 'login-callback', component: () => import('../views/LoginCallbackView.vue') },

  { path: '/:pathMatch(.*)*', name: 'not-found', redirect: '/' }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior() {
    return { top: 0 }
  }
})

const { isLogin, openLogin } = useSession()

router.beforeEach(async (to) => {
  if (!to.meta.needLogin) return true

  // 首次进入时会话可能还没确定，先等一次，别把已登录的人当成没登录
  await ensureSession()
  if (isLogin.value) return true

  openLogin()
  return { path: '/' }
})

export default router
