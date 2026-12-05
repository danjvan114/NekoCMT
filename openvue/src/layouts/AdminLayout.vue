<template>
  <div class="app">
    <!-- 左侧菜单 -->
    <aside class="side">
      <div class="brand">
        KeHub
        <span>开放平台</span>
      </div>

      <ul class="menu">
        <li>
          <RouterLink to="/" :class="{ on: isList }">我的投递</RouterLink>
        </li>
        <li>
          <RouterLink to="/messages" :class="{ on: isMsg }">
            站内消息
            <i v-if="unread" class="badge">{{ unread > 99 ? '99+' : unread }}</i>
          </RouterLink>
        </li>
        <li>
          <RouterLink to="/docs" :class="{ on: isDocs }">接入文档</RouterLink>
        </li>
      </ul>

      <div class="side-foot">
        <a :href="main + '/'" target="_blank" rel="noopener">返回主站</a>
        <a :href="main + '/settings'" target="_blank" rel="noopener">账号设置</a>
      </div>
    </aside>

    <!-- 右侧主体 -->
    <div class="main">
      <div class="top">
        <div class="crumb">开放平台 / {{ title }}</div>

        <div class="who">
          <img v-if="user && user.avatar" :src="user.avatar" alt="" />
          <span>{{ user ? user.nick || user.name : '' }}</span>
          <a href="javascript:;" @click="onLogout">退出登录</a>
        </div>
      </div>

      <div class="content">
        <RouterView />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { mainSite } from '../api'
import { useSession } from '../session'

const main = mainSite()
const route = useRoute()
const router = useRouter()
const { user, unread, refreshUnread, logout, setUser } = useSession()

const TITLES = {
  submissions: '我的投递',
  submit: '投递应用',
  'submit-edit': '修改投递',
  messages: '站内消息',
  docs: '接入文档'
}

const title = computed(() => TITLES[route.name] || '我的投递')
const isList = computed(() => route.name === 'submissions' || route.name === 'submit' || route.name === 'submit-edit')
const isMsg = computed(() => route.name === 'messages')
const isDocs = computed(() => route.name === 'docs')

async function onLogout() {
  await logout()
  router.replace('/loginpage')
}

/** 任何接口回过头来说没登录（cookie 过期 / 在别处登出），立刻回登录页 */
function onUnauth() {
  setUser(null)
  router.replace({ path: '/loginpage', query: { from: route.fullPath } })
}

onMounted(() => {
  refreshUnread()
  window.addEventListener('open:unauth', onUnauth)
})

onBeforeUnmount(() => window.removeEventListener('open:unauth', onUnauth))
</script>

<style scoped>
.app {
  min-height: 100vh;
}

/* ---------- 左栏 ---------- */
.side {
  position: fixed;
  top: 0;
  left: 0;
  bottom: 0;
  width: 200px;
  background: var(--c-side);
  overflow-y: auto;
}

.brand {
  height: 50px;
  line-height: 50px;
  padding: 0 16px;
  background: var(--c-side-dark);
  color: #fff;
  font-size: 15px;
  font-weight: 600;
}

.brand span {
  margin-left: 4px;
  color: #8a97a8;
  font-size: 12px;
  font-weight: 400;
}

.menu {
  margin: 0;
  padding: 8px 0;
  list-style: none;
}

.menu a {
  display: block;
  padding: 0 16px;
  height: 40px;
  line-height: 40px;
  color: var(--c-side-text);
  text-decoration: none;
  font-size: 13px;
}

.menu a:hover {
  background: #263445;
  color: #fff;
  text-decoration: none;
}

.menu a.on {
  background: #1f2d3d;
  color: #fff;
  box-shadow: inset 3px 0 0 var(--c-primary);
}

.badge {
  display: inline-block;
  margin-left: 6px;
  padding: 0 5px;
  height: 16px;
  line-height: 16px;
  border-radius: 8px;
  background: #f56c6c;
  color: #fff;
  font-size: 11px;
  font-style: normal;
  vertical-align: 1px;
}

.side-foot {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 10px 16px;
  border-top: 1px solid #3a4b5f;
}

.side-foot a {
  display: block;
  height: 26px;
  line-height: 26px;
  color: #8a97a8;
  font-size: 12px;
}

.side-foot a:hover {
  color: #fff;
}

/* ---------- 右栏 ---------- */
.main {
  margin-left: 200px;
}

.top {
  height: 50px;
  padding: 0 20px;
  display: flex;
  align-items: center;
  background: #fff;
  border-bottom: 1px solid var(--c-border-l);
}

.crumb {
  color: var(--c-sub);
}

.who {
  margin-left: auto;
  display: flex;
  align-items: center;
}

.who img {
  width: 24px;
  height: 24px;
  margin-right: 8px;
  border-radius: 2px;
  object-fit: cover;
}

.who span {
  margin-right: 14px;
  color: var(--c-sub);
}

.who a {
  color: var(--c-dim);
  font-size: 12px;
}

.content {
  padding: 16px 20px 40px;
}
</style>
