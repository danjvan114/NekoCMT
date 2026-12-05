/* 会话：一个模块级单例，顶栏、路由守卫、列表页都读同一份。
   凭证在 HttpOnly cookie 里，JS 看不到，所以只能问 /me。 */
import { ref } from 'vue'
import { api } from './api'

const user = ref(null)
const unread = ref(0)

let booting = null
let booted = false

/** 拉一次当前用户；401 视为游客。并发调用只跑一次。 */
export function ensure() {
  if (booted) return Promise.resolve(user.value)
  if (!booting) {
    booting = (async () => {
      try {
        user.value = await api.me()
      } catch {
        user.value = null
      } finally {
        booted = true
      }
      return user.value
    })()
  }
  return booting
}

/** 登录成功后调用：把会话钉住，不用再问一遍 */
export function setUser(u) {
  user.value = u || null
  booted = true
  booting = Promise.resolve(user.value)
}

export async function refreshUnread() {
  if (!user.value) {
    unread.value = 0
    return
  }
  try {
    const r = await api.messages('all', 1, 1)
    unread.value = r.unread || 0
  } catch {
    unread.value = 0
  }
}

export async function logout() {
  try {
    await api.logout()
  } catch {
    /* 服务端已经失效也无所谓 */
  }
  user.value = null
  unread.value = 0
  booted = true
}

export function useSession() {
  return { user, unread, ensure, setUser, refreshUnread, logout }
}
