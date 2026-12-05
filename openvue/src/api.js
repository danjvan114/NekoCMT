/* 开放平台前端接口封装
   开发时走 Vite 代理（/openapi → 8900/api/open），构建后跟 openserver 同源，
   直接打到 /api/open。两条路只差一个前缀，这里统一一下。 */
const BASE = import.meta.env.DEV ? '/openapi' : '/api/open'

async function req(path, opt = {}) {
  const res = await fetch(BASE + path, {
    credentials: 'include', // 登录凭证是 HttpOnly cookie，必须带
    headers: opt.body ? { 'Content-Type': 'application/json' } : undefined,
    ...opt
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    // 会话失效（cookie 过期 / 在别处登出）：广播一次，让布局层回登录页
    if (res.status === 401 && !path.startsWith('/auth/') && path !== '/me') {
      window.dispatchEvent(new Event('open:unauth'))
    }
    const e = new Error(data.err || `请求失败（${res.status}）`)
    e.status = res.status
    throw e
  }
  return data
}

export const api = {
  /* 登录：和主站同一套实现，cookie 也共享 */
  login: (name, pass) => req('/auth/login', { method: 'POST', body: JSON.stringify({ name, pass }) }),
  logout: () => req('/auth/logout', { method: 'POST' }),
  me: () => req('/me'),

  /* 登录跳转参数：服务端转发主站的 sso/config，前端照主站的套路拼用户中心地址 */
  ssoConfig: () => req('/sso/config'),

  /* 投递：列表支持 q / status / mode / page / size */
  list: (p = {}) => req('/submissions?' + qs(p)),
  get: (wid) => req(`/submissions/${wid}`),
  create: (b) => req('/submissions', { method: 'POST', body: JSON.stringify(b) }),
  update: (wid, b) => req(`/submissions/${wid}`, { method: 'PATCH', body: JSON.stringify(b) }),
  remove: (wid) => req(`/submissions/${wid}`, { method: 'DELETE' }),
  offline: (wid) => req(`/submissions/${wid}/offline`, { method: 'POST' }),
  online: (wid) => req(`/submissions/${wid}/online`, { method: 'POST' }),

  /* 站内消息：分页 + 类型筛选，和主站收件箱同一份数据 */
  messages: (type = 'all', page = 1, size = 20) =>
    req(`/messages?type=${encodeURIComponent(type)}&page=${page}&size=${size}`),
  readMessages: (body = { type: 'all' }) =>
    req('/messages/read', { method: 'POST', body: JSON.stringify(body) })
}

/** 主站地址：看已上线的应用、找回密码都靠它 */
export function mainSite() {
  const { protocol, hostname } = window.location
  return `${protocol}//${hostname}:8897`
}

/** 文件 → data URI（投递接口收的就是这个） */
export function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(new Error('读取文件失败'))
    r.readAsDataURL(file)
  })
}

/** 查询串：空值不进地址，省得后端当成条件 */
function qs(obj) {
  const out = []
  for (const k in obj) {
    const v = obj[k]
    if (v === '' || v === undefined || v === null) continue
    out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v))
  }
  return out.join('&')
}
