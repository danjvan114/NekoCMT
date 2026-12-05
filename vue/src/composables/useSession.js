import { ref, computed } from 'vue'
import { api } from '../api'

/* ===================== 全局单例 =====================
   顶栏、个人主页、设置页都要看同一份登录态，所以状态放模块作用域，
   和 useTheme 一个路子。                                     */

const user = ref(null)
const stats = ref({ works: 0, following: 0, followers: 0, likes: 0, favs: 0 })
const unread = ref(0)
const ready = ref(false) // 首次会话拉取是否完成
const busy = ref(false)

/** 登录方式选择弹窗开着没（组件挂在 MainLayout 里） */
const loginOpen = ref(false)

/** 退出登录的二次确认弹窗（同上一套：状态放这里，弹窗挂在 MainLayout 里） */
const logoutOpen = ref(false)
/** 确认退出中，防连点 */
const logoutBusy = ref(false)

const isLogin = computed(() => !!user.value)
const displayName = computed(() => user.value?.nick || user.value?.name || '未登录')
const avatarChar = computed(() => (displayName.value || '?').trim().charAt(0).toUpperCase())
const avatarColor = computed(() => `hsl(${(hash(displayName.value) * 137.508) % 360}, 55%, 48%)`)

function hash(str) {
  let h = 0
  for (let i = 0; i < String(str).length; i++) h = (h * 31 + String(str).charCodeAt(i)) >>> 0
  return h
}

/* ===================== 动作 ===================== */

/** 拉一次当前用户 + 未读数。
 *  凭证在 HttpOnly cookie 里，JS 看不到，所以每次启动都直接问一次 /api/auth/me：
 *  没登录会 401，这里吞掉，当成游客。
 *  并发保护：启动探测和登录回跳可能同时跑，只有最后一次的结果算数，
 *  否则晚回来的游客探测会把刚登录的会话清成空。 */
let refreshSeq = 0

export async function refresh() {
  const my = ++refreshSeq
  try {
    const r = await api.me()
    if (my !== refreshSeq) return user.value
    user.value = r.user
    stats.value = r.stats
    await refreshNotice()
  } catch {
    if (my !== refreshSeq) return user.value
    user.value = null
  } finally {
    ready.value = true
  }
  return user.value
}

/** 只刷未读角标（顶栏铃铛） */
async function refreshNotice() {
  if (!user.value) {
    unread.value = 0
    return
  }
  try {
    unread.value = (await api.notice()).unread
  } catch {
    /* 角标失败不影响主流程 */
  }
}

/**
 * 点开消息入口时清掉未读角标。
 *
 * 消息实际在用户中心看，那边读完不会回传，本站只能「点开就当读了」。
 * 本地先置 0（立刻消失，不等网络），再顺手把服务端 msgs 标已读 ——
 * 不这么做的话下一次 refresh() 拉回旧未读数，角标会「复活」。
 * 服务端清理是 fire-and-forget，失败也不影响主流程。
 */
function clearUnread() {
  unread.value = 0
  if (!user.value) return
  api.readMsgs('all').catch(() => {})
}

async function login(name, pass) {
  busy.value = true
  try {
    // 服务端把 cookie 塞进响应，登录态从这里开始
    const r = await api.login(name, pass)
    user.value = r.user
    await refresh()
    return r.user
  } finally {
    busy.value = false
  }
}

async function register(name, pass) {
  busy.value = true
  try {
    const r = await api.register(name, pass)
    user.value = r.user
    await refresh()
    return r.user
  } finally {
    busy.value = false
  }
}

async function logout() {
  try {
    // 服务端删 token + 清 cookie，这一步不能省，否则下次刷新又「登录着」
    await api.logout()
  } catch {
    /* 服务端已经失效也没关系 */
  }
  user.value = null
  stats.value = { works: 0, following: 0, followers: 0, likes: 0, favs: 0 }
  unread.value = 0
}

/** 资料改动后就地更新，省一次请求 */
function patchUser(patch) {
  if (user.value) user.value = { ...user.value, ...patch }
}

/**
 * 任何请求撞上 401（token 过期 / 在别处登出）→ 会话立刻归零。
 * 不这么做的话：token 已经废了、界面还显示着登录状态，点哪儿都失败。
 */
if (typeof window !== 'undefined') {
  window.addEventListener('kehub:unauth', () => {
    user.value = null
    stats.value = { works: 0, following: 0, followers: 0, likes: 0, favs: 0 }
    unread.value = 0
  })
}

/* ===================== 用户中心（Neko SSO） ===================== */

const BACK_KEY = 'kehub.back'
/** 跳转参数问服务端要（密钥只在服务端），拿一次就缓存 */
let cfgCache = null

function ssoConfig() {
  if (!cfgCache) cfgCache = api.ssoConfig()
  return cfgCache
}

/** 丢掉缓存（比如上次拿到的回跳地址被用户中心拒了，改完配置重试） */
export function resetSsoConfig() {
  cfgCache = null
}

/* ---------- 用户中心地址（不硬编码域名） ----------
   登录 host、消息中心 host+appid 全从服务端 sso/config 拿；
   换域名只改服务端 config.json，前端一个字都不用动。 */
const center = ref({ host: '', appid: '' })

/** 预取用户中心地址（bootstrap 时 fire-and-forget 调一次） */
async function loadCenter() {
  try {
    const c = await ssoConfig()
    center.value = {
      host: String((c.msg && c.msg.host) || c.host || '').replace(/\/+$/, ''),
      appid: String((c.msg && c.msg.appid) || '')
    }
  } catch {
    /* 拿不到就保持空，打开消息时再补一次 */
  }
}

/** 拼收件箱地址；配置还没到时返回空串 */
function centerMessagesUrl() {
  const { host, appid } = center.value
  if (!host) return ''
  return `${host}/messages${appid ? `?app=${encodeURIComponent(appid)}` : ''}`
}

/**
 * 打开用户中心收件箱（新标签页），顺手清掉未读角标。
 * 正常情况地址已由 bootstrap 预取；万一还没回来，就先同步开一个占位窗口
 * 再异步补地址 —— 等 await 完再 window.open 会被浏览器当弹窗拦掉。
 */
async function openCenterMessages() {
  clearUnread()
  const url = centerMessagesUrl()
  if (url) {
    window.open(url, '_blank', 'noopener')
    return
  }
  const win = window.open('', '_blank')
  await loadCenter()
  const u2 = centerMessagesUrl()
  if (!win) {
    if (u2) window.open(u2, '_blank', 'noopener')
    return
  }
  if (u2) win.location.href = u2
  else win.close()
}

/** 标准 base64（先转 UTF-8 字节，中文不会炸） */
function b64(str) {
  const bytes = new TextEncoder().encode(str)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin)
}

/**
 * 跳到用户中心登录。
 * @param {'qr'|'at'} mode qr = 扫码，at = 账号密码。
 *   两种方式在用户中心是两个入口页，参数完全一样。
 */
export async function goLogin(mode = 'at') {
  const c = await ssoConfig()
  const path = mode === 'qr' ? c.modes.qr : c.modes.at
  const url =
    `${c.host}${path}` +
    `?backurl=${encodeURIComponent(b64(c.callback))}` +
    `&info=${encodeURIComponent(b64(JSON.stringify(c.fields || [])))}`+
    '&img=https://pan2.pgrm.top/pic/epg2.png'

  // 回来时还落回原来那一页
  try {
    sessionStorage.setItem(BACK_KEY, location.pathname + location.search)
  } catch {
    /* 隐私模式忽略 */
  }

  location.href = url
}

/** 回跳页用：取上次想去的页面 */
export function takeBackPath() {
  let p = '/'
  try {
    p = sessionStorage.getItem(BACK_KEY) || '/'
    sessionStorage.removeItem(BACK_KEY)
  } catch {
    /* 忽略 */
  }
  // 别被写坏的地址带出去
  return /^\/[^/]/.test(p) || p === '/' ? p : '/'
}

export function openLogin() {
  loginOpen.value = true
}

export function closeLogin() {
  loginOpen.value = false
}

/* 退出登录有顶栏菜单和设置页两个入口，所以确认框也做成单例：
   两边都只负责「弹出来」，真正退出和跳转由 LogoutDialog 收口。 */
export function askLogout() {
  logoutOpen.value = true
}

export function closeLogout() {
  if (logoutBusy.value) return
  logoutOpen.value = false
}

/** 确认退出：真的登出 + 回首页。返回是否成功，失败也把弹窗关掉 */
export async function confirmLogout() {
  if (logoutBusy.value) return false
  logoutBusy.value = true
  try {
    await logout()
    logoutOpen.value = false
    return true
  } finally {
    logoutBusy.value = false
  }
}

/* ===================== 启动 ===================== */

let booting = null

/**
 * 启动会话：有 token 就拉当前用户 + 未读数，没有就是未登录状态。
 * 幂等 —— App.vue 和路由守卫都会调，只会真正跑一次。
 */
export function bootstrap() {
  if (!booting) {
    booting = (async () => {
      try {
        // 用户中心地址和会话并行预取：sso/config 不需要登录，没登录也拿得到
        await Promise.allSettled([refresh(), loadCenter()])
      } finally {
        ready.value = true
      }
    })()
  }
  return booting
}

/** 路由守卫用：等首次会话确定下来再判断登录态，免得把有 token 的人当成没登录 */
export async function ensureSession() {
  if (ready.value) return
  await bootstrap()
}

export function useSession() {
  return {
    user,
    stats,
    unread,
    ready,
    busy,
    loginOpen,
    logoutOpen,
    logoutBusy,
    isLogin,
    displayName,
    avatarChar,
    avatarColor,
    login,
    register,
    logout,
    refresh,
    refreshNotice,
    clearUnread,
    centerMessagesUrl,
    openCenterMessages,
    patchUser,
    openLogin,
    closeLogin,
    askLogout,
    closeLogout,
    confirmLogout,
    goLogin
  }
}
