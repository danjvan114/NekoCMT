<template>
  <header class="topbar">
    <!-- 左：品牌 -->
    <div class="brand">
      <img class="brand-mark" :src="logo" alt="Neko Community" />
      <span class="brand-name">Neko Community</span>
    </div>

    <!-- 右：搜索框 + 操作区 -->
    <div class="right">
      <!-- 回车搜索：mdui-text-field 在聚焦时按回车会去提交**所在的表单**
           （见组件 onKeyDown），所以外面套一层 form 才是它的正解；
           直接 @keydown.enter 监听宿主是收不到的。 -->
      <form class="search-wrap" @submit.prevent="submitSearch">
        <mdui-text-field
          v-model="q"
          class="search"
          variant="outlined"
          placeholder="搜索游戏、用户名称或 UID..."
          enterkeyhint="search"
        >
          <Icon slot="end-icon" name="search" />
        </mdui-text-field>
      </form>

      <div class="actions">
        <!-- 商店 -->
        <mdui-button variant="text" class="store" @click="go('/library')">
          <Icon slot="icon" name="bag" />
          商店
        </mdui-button>

        <!-- 浅色 / 深色切换 -->
        <mdui-button-icon
          class="ib"
          :aria-label="isDark ? '切换到浅色' : '切换到深色'"
          @click="toggleTheme"
        >
          <Icon :name="isDark ? 'sun' : 'moon'" />
        </mdui-button-icon>

        <!-- 下载（默认隐藏，控制台执行 dwsw() 才显示） -->
        <mdui-button-icon v-if="dlVisible" class="ib" aria-label="下载" @click="go('/downloads')">
          <Icon name="download" />
        </mdui-button-icon>

        <!-- 星标（我的收藏） -->
        <mdui-button-icon class="ib" aria-label="我的收藏" @click="go('/favorites')">
          <Icon name="star" />
        </mdui-button-icon>

        <!-- 通知（带未读角标）：点击打开用户中心收件箱 -->
        <mdui-button-icon class="ib notify" aria-label="通知中心" @click="openCenterMessages">
          <Icon name="bell" />
          <span v-if="unread > 0" class="badge">{{ unread > 99 ? '99+' : unread }}</span>
        </mdui-button-icon>

        <!-- 头像：已登录 → 点开下拉菜单；未登录 → 弹「扫码 / 密码」选择框。
             没登录时把 dropdown 设成 disabled，它就不会自己弹出来了，
             点击由 .avatar 上的 @click 接手 -->
        <mdui-dropdown class="account" placement="bottom-end" :disabled="!isLogin">
          <button slot="trigger" class="avatar" :class="{ guest: !isLogin }" type="button" aria-label="我的账号" @click="onAvatar">
            <img v-if="isLogin && user.avatar" :src="user.avatar" alt="" />
            <template v-else-if="isLogin">{{ avatarChar }}</template>
            <Icon v-else class="avatar-ic" name="user" />
          </button>

          <mdui-menu class="account-menu">
            <!-- 投稿放在最上面：这是要登录之后才有的动作，得让人一眼看到 -->
            <mdui-menu-item @click="go('/publish')">
              投稿
              <Icon class="mi" slot="icon" name="upload" />
            </mdui-menu-item>

            <mdui-menu-item @click="go('/profile')">
              个人主页
              <Icon class="mi" slot="icon" name="user" />
            </mdui-menu-item>

            <mdui-menu-item @click="go('/favorites')">
              我的收藏
              <Icon class="mi" slot="icon" name="star" />
            </mdui-menu-item>

            <mdui-menu-item v-if="dlVisible" @click="go('/downloads')">
              我的下载
              <Icon class="mi" slot="icon" name="download" />
            </mdui-menu-item>

            <mdui-menu-item @click="go('/settings')">
              设置
              <Icon class="mi" slot="icon" name="gear" />
            </mdui-menu-item>

            <mdui-divider></mdui-divider>

            <mdui-menu-item @click="askLogout">
              退出登录
              <Icon class="mi" slot="icon" name="logout" />
            </mdui-menu-item>
          </mdui-menu>
        </mdui-dropdown>
      </div>
    </div>
  </header>
</template>

<script setup>
import { ref, onMounted } from 'vue'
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

/* 点击铃铛：打开用户中心收件箱（新标签页）+ 清未读角标。
   地址由服务端配置给出（openCenterMessages 内部处理），前端不写死域名。
   本站通知（审核结果 / 管理端公告）由后端推到那边，本地 msgs 表只作底账。 */

/* 登录态也是全局单例：头像、未读角标都跟着它走 */
const { user, unread, avatarChar, isLogin, openLogin, askLogout, openCenterMessages } = useSession()

/** 点头像：没登录就弹登录方式选择（登录了 dropdown 自己会开，这里不用管） */
function onAvatar() {
  if (!isLogin.value) openLogin()
}

function toggleTheme() {
  setTheme(isDark.value ? 'light' : 'dark')
}

function go(path) {
  if (router.currentRoute.value.path !== path) router.push(path)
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
   全部走 mdui 设计令牌，跟随 setColorScheme / 浅深色切换 */
.topbar {
  flex: none;
  height: 64px;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 0 16px;
  background: rgb(var(--mdui-color-surface));
  border-bottom: 1px solid rgb(var(--mdui-color-outline-variant));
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
  background: rgb(var(--mdui-color-surface-container));
  user-select: none;
}

.brand-name {
  font-size: 16px;
  font-weight: 600;
  color: rgb(var(--mdui-color-on-surface));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ---------- 右：搜索框 + 操作区 ---------- */
.right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

/* 搜索框（mdui 输入框）。flex 尺寸给外层 form，输入框撑满 */
.search-wrap {
  flex: 0 1 340px;
  min-width: 340px;
}

.search {
  width: 100%;
}

/* mdui 组件的样式在 shadow DOM 里，只能通过 ::part() 定制内部元素。
   container 控制整体高度/圆角 */
.search::part(container) {
  height: 42px;
  border-radius: 10px;
}

/* ---------- 操作区 ---------- */
.actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

/* 顶栏的按钮统一 42px 高。
   mdui-button / mdui-button-icon 的内层 button 是 height:100%，所以设宿主高度即可 */
.actions mdui-button,
.actions mdui-button-icon {
  height: 42px;
  font-size: 22px;
}

/* 图标按钮要 42px 见方；圆角走组件级变量 */
.actions mdui-button-icon {
  width: 42px;
  --shape-corner: 50%;
}

/* 商店按钮：图标 + 文字 */
.actions .store {
  --shape-corner: 21px;
  font-size: 15px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* 未读角标：压图标按钮的右上角，所以要给宿主一个定位上下文 */
.notify {
  position: relative;
}

.badge {
  position: absolute;
  top: 3px;
  right: 3px;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  border: 2px solid rgb(var(--mdui-color-surface));
  background: rgb(var(--mdui-color-error));
  color: rgb(var(--mdui-color-on-error));
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
}

/* ---------- 头像 + 下拉菜单 ---------- */
/* mdui-dropdown 的 :host 是 display:contents，所以 .avatar 依旧是 .actions 的 flex item；
   面板是 position:fixed，因此不会被 .layout 的 overflow:hidden 裁掉 */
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
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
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
  background: rgb(var(--mdui-color-surface-container-highest));
  color: rgb(var(--mdui-color-on-surface-variant));
}

.avatar-ic {
  font-size: 19px;
}

/* 菜单圆角：组件默认 --shape-corner 是 --mdui-shape-corner-extra-small（4px）。
   它是组件自己的 CSS 变量（不带 mdui- 前缀），直接覆盖即可 */
.account-menu {
  --shape-corner: 14px;
  width: 208px;
}

/* 菜单项左侧图标 */
.mi {
  font-size: 20px;
}
</style>
