<template>
  <header class="topbar">
    <!-- 左：品牌 -->
    <div class="brand">
      <img class="brand-mark" :src="logo" alt="Neko Community" />
      <span class="brand-name">Neko Community</span>
    </div>

    <!-- 右：搜索框 + 操作区 -->
    <div class="right">
      <form class="search-wrap" @submit.prevent="submitSearch">
        <mi-input
          v-model="q"
          class="search"
          placeholder="搜索游戏、用户名称或 UID..."
          @enter="submitSearch"
        >
          <template #suffix>
            <Icon name="search" />
          </template>
        </mi-input>
      </form>

      <div class="actions">
        <!-- 浅色 / 深色切换 -->
        <mi-btn
          variant="ghost"
          shape="circle"
          :aria-label="isDark ? '切换到浅色' : '切换到深色'"
          @click="toggleTheme"
        >
          <template #icon><Icon :name="isDark ? 'sun' : 'moon'" /></template>
        </mi-btn>

        <!-- 通知（带未读角标）：点击打开用户中心收件箱 -->
        <mi-btn
          variant="ghost"
          shape="circle"
          aria-label="通知中心"
          :indicator="unread > 0 ? (unread > 99 ? '99+' : unread) : false"
          @click="openCenterMessages"
        >
          <template #icon><Icon name="bell" /></template>
        </mi-btn>

        <!-- 头像：已登录 → 点开下拉菜单；未登录 → 弹「扫码 / 密码」选择框。
             未登录时 menu 是 disabled，不会自己弹，点击由 .avatar 接手 -->
        <mi-menu
          class="account"
          :items="accountItems"
          align="end"
          width="208px"
          :disabled="!isLogin"
          @select="onAccount"
        >
          <template #trigger>
            <button class="avatar" :class="{ guest: !isLogin }" type="button" aria-label="我的账号" @click="onAvatar">
              <img v-if="isLogin && user.avatar" :src="user.avatar" alt="" />
              <template v-else-if="isLogin">{{ avatarChar }}</template>
              <Icon v-else class="avatar-ic" name="user" />
            </button>
          </template>

          <template #item="{ item }">
            <Icon class="menu-ic" :name="item.icon" />
            <span class="menu-label">{{ item.label }}</span>
          </template>
        </mi-menu>
      </div>
    </div>
  </header>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import logo from '../logo.png'
import { useTheme } from '../composables/useTheme'
import { useSession } from '../composables/useSession'

const router = useRouter()

/* 主题是全局单例：设置页改主题这里会立刻跟着变 */
const { isDark, setTheme } = useTheme()

/* 个人下载入口默认隐藏：只有控制台执行 dwsw() 才显示（临时调试用） */
const dlVisible = ref(false)
onMounted(() => {
  window.dwsw = () => {
    dlVisible.value = true
    console.log('[Neko] 个人下载入口已显示')
  }
})

/* 登录态也是全局单例：头像、未读角标都跟着它走 */
const { user, unread, avatarChar, isLogin, openLogin, askLogout, openCenterMessages } = useSession()

/** 点头像：没登录就弹登录方式选择（登录了交给 mi-menu 自己展开） */
function onAvatar() {
  if (!isLogin.value) openLogin()
}

function toggleTheme() {
  setTheme(isDark.value ? 'light' : 'dark')
}

function go(path) {
  if (router.currentRoute.value.path !== path) router.push(path)
}

/* ---------- 头像菜单 ---------- */
const accountItems = computed(() => {
  const list = [
    { key: 'publish', label: '投稿', icon: 'upload' },
    { key: 'profile', label: '个人主页', icon: 'user' },
    { key: 'favorites', label: '我的收藏', icon: 'star' }
  ]
  if (dlVisible.value) list.push({ key: 'downloads', label: '我的下载', icon: 'download' })
  list.push({ key: 'settings', label: '设置', icon: 'gear' })
  list.push({ key: 'sep', divider: true })
  list.push({ key: 'logout', label: '退出登录', icon: 'logout', danger: true })
  return list
})

function onAccount(item) {
  if (item.key === 'logout') {
    askLogout()
    return
  }
  go('/' + item.key)
}

/* 全局搜索落到独立的搜索结果页（/search），那边再按 作品 / 程序 / 市场资源 / 用户 分 tab */
const q = ref('')

function submitSearch() {
  const kw = q.value.trim()
  if (!kw) return
  router.push({ path: '/search', query: { q: kw } })
}
</script>

<style scoped>
/* 整页宽度的顶栏，独立组件：任何视图复用同一份。
   颜色全部走 --mi-* 令牌，跟随主题切换 */
.topbar {
  flex: none;
  height: 64px;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 16px;
  background: var(--mi-color-surface);
  border-bottom: 1px solid var(--mi-color-outline-variant);
  font-family: var(--mi-font);
}

/* ---------- 左：品牌 ---------- */
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: none;
}

.brand-mark {
  width: 30px;
  height: 30px;
  flex: none;
  display: block;
  border-radius: 10px;
  overflow: hidden;
  object-fit: cover;
  background: var(--mi-color-surface-container);
  user-select: none;
}

.brand-name {
  font-size: 16px;
  font-weight: 600;
  color: var(--mi-color-on-surface);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- 右：搜索框 + 操作区 ---------- */
.right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.search-wrap {
  flex: 0 1 340px;
  min-width: 240px;
}

.search {
  width: 100%;
}

/* ---------- 操作区 ---------- */
.actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

/* 顶栏按钮统一 42px 高，圆形按钮 42px 见方 */
.actions :deep(.mi-btn) {
  height: 42px;
}
.actions :deep(.mi-btn--circle) {
  width: 42px;
}
/* 按钮内图标比正文大一号，顶栏才不显得碎 */
.actions :deep(.mi-btn__icon) {
  font-size: 20px;
}

/* ---------- 头像 ---------- */
.avatar {
  width: 36px;
  height: 36px;
  flex: none;
  margin-left: 6px;
  display: grid;
  place-items: center;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
  font-size: 15px;
  font-weight: 600;
  font-family: inherit;
  line-height: 1;
  cursor: pointer;
  user-select: none;
  overflow: hidden;
}

.avatar img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 未登录：不用主色，看着就是个「登录入口」而不是某个人 */
.avatar.guest {
  background: var(--mi-color-surface-high);
  color: var(--mi-color-on-surface-variant);
}

.avatar-ic {
  font-size: 19px;
}

/* 菜单项：图标 + 文字（文字撑满，超长省略） */
.menu-ic {
  font-size: 18px;
  flex: none;
  color: var(--mi-color-on-surface-variant);
}

.menu-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
