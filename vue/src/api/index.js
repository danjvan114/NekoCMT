/**
 * 前端接口客户端。
 * - 所有接口都在 /api 下，开发时由 vite 代理到 server.js(8897)
 * - 服务端成功直接返回数据本身；失败是 { err } + 非 2xx，这里统一抛 ApiError
 * - token 放 localStorage，请求时带 Authorization: Bearer
 */

const TOKEN_KEY = 'kehub.token'

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function setToken(t) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    /* 隐私模式下 localStorage 会抛，忽略即可 */
  }
}

export class ApiError extends Error {
  constructor(message, code) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

/* 把对象拼成查询串，空值直接丢掉 */
function qs(query) {
  if (!query) return ''
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === '') continue
    p.set(k, String(v))
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}

async function request(path, { method = 'GET', body, query } = {}) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(`/api/${path}${qs(query)}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  } catch {
    throw new ApiError('连不上服务器', 0)
  }

  const text = await res.text()
  let data = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = null
    }
  }

  if (!res.ok) {
    // 登录过期：清掉本地 token，并广播一声让会话状态一起归零。
    // 只清 localStorage 不够 —— 内存里还留着 user，界面会「假装还登录着」。
    if (res.status === 401) {
      setToken('')
      try {
        window.dispatchEvent(new Event('kehub:unauth'))
      } catch {
        /* 非浏览器环境忽略 */
      }
    }
    throw new ApiError((data && data.err) || `请求失败（${res.status}）`, res.status)
  }
  return data
}

/**
 * 带上传进度回调的 POST。普通 request() 用的是 fetch，拿不到上传进度；
 * 这里用 XMLHttpRequest，upload.onprogress 能拿到 0~100 的百分比，
 * 给头像 / 头图 / 封面这类「选图即上传」的地方显示进度条。
 * 返回值和 request() 一致（成功是数据本身）。
 */
export function postProgress(path, body, onProgress) {
  return new Promise((resolve, reject) => {
    const token = getToken()
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/${path}`)
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('Content-Type', 'application/json')

    if (typeof onProgress === 'function') {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }

    xhr.onload = () => {
      let data = null
      if (xhr.responseText) {
        try {
          data = JSON.parse(xhr.responseText)
        } catch {
          data = null
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data)
      } else {
        if (xhr.status === 401) {
          setToken('')
          try {
            window.dispatchEvent(new Event('kehub:unauth'))
          } catch {
            /* ignore */
          }
        }
        reject(new ApiError((data && data.err) || `请求失败（${xhr.status}）`, xhr.status))
      }
    }
    xhr.onerror = () => reject(new ApiError('连不上服务器', 0))
    xhr.send(JSON.stringify(body))
  })
}

/* ===================== 图片上传（优先 CDN） =====================
   流程：前端把图直接 POST 到 CDN（编程猫七牛云对象存储）→ 拿到 url →
   把 url 报给本站接口记账；之后本站 /files/<key> 会 302 到那个 url。
   直传不通（跨域 / 网络）时回落到 postProgress，把 data URI 交给服务端：
   服务端会再试一次 CDN，仍失败才存本地。 */
const CDN_URL = 'https://api.pgaot.com/user/up_cat_file'

/** 把 blob 以 multipart 直传 CDN，返回解析后的 JSON；onP 收 0~100 */
function cdnPost(blob, onP) {
  return new Promise((resolve, reject) => {
    const t = String(blob.type || '').toLowerCase()
    const ext = t.includes('png')
      ? 'png'
      : t.includes('jpeg') || t.includes('jpg')
        ? 'jpg'
        : t.includes('webp')
          ? 'webp'
          : t.includes('gif')
            ? 'gif'
            : t.includes('svg')
              ? 'svg'
              : 'png'
    const fd = new FormData()
    fd.append('file', blob, `up-${Date.now().toString(36)}.${ext}`)
    fd.append('path', 'bcx')

    const xhr = new XMLHttpRequest()
    xhr.open('POST', CDN_URL)
    if (typeof onP === 'function') {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onP(Math.round((e.loaded / e.total) * 100))
      }
    }
    xhr.onload = () => {
      try {
        resolve(JSON.parse(xhr.responseText))
      } catch {
        reject(new ApiError('CDN 返回异常', 0))
      }
    }
    xhr.onerror = () => reject(new ApiError('CDN 连接失败', 0))
    xhr.send(fd)
  })
}

/**
 * 统一上传入口。image 是压缩后的 data URI。
 * 1) 直传 CDN → 成功就把 url 交给 path 接口记账（服务端写 cdn 映射）；
 * 2) 直传失败 → 走 postProgress，把 data URI 交给服务端兜底。
 * extra 里可以带 { prefix, key }：key 是稳定槽位标识，重传即覆盖旧 CDN 记录。
 */
async function pushImage(path, image, onP, extra = {}) {
  let cdnUrl = ''
  try {
    const blob = await (await fetch(image)).blob()
    const j = await cdnPost(blob, onP)
    if (j && j.code === 200 && j.url) cdnUrl = String(j.url)
  } catch {
    /* 直传不通，交给服务端兜底 */
  }
  if (cdnUrl) return request(path, { method: 'POST', body: { url: cdnUrl, ...extra } })
  return postProgress(path, { image, ...extra }, onP)
}

/* ===================== 市场脚本上传 =====================
   脚本可能是 10MB，走 base64 会膨胀成 13MB+，所以直接把文件字节丢进 body，
   文件名放查询串。服务端只认 user.js / cue.js。 */

/** 市场允许的文件名（和 api/util.js 的 MARKET_NAMES 保持一致） */
export const MARKET_NAMES = ['user.js', 'cue.js']
/** 市场文件大小上限：10MB */
export const MARKET_MAX = 10 * 1024 * 1024

export function mktUpload(file, onProgress) {
  return new Promise((resolve, reject) => {
    const token = getToken()
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `/api/mkt/file?name=${encodeURIComponent(file.name)}`)
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')

    if (typeof onProgress === 'function') {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
      }
    }

    xhr.onload = () => {
      let data = null
      if (xhr.responseText) {
        try {
          data = JSON.parse(xhr.responseText)
        } catch {
          data = null
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data)
      } else {
        if (xhr.status === 401) {
          setToken('')
          try {
            window.dispatchEvent(new Event('kehub:unauth'))
          } catch {
            /* ignore */
          }
        }
        reject(new ApiError((data && data.err) || `上传失败（${xhr.status}）`, xhr.status))
      }
    }
    xhr.onerror = () => reject(new ApiError('连不上服务器', 0))
    xhr.send(file)
  })
}

/* ===================== 接口 ===================== */
export const api = {
  /* 元信息 */
  meta: () => request('meta'),

  /* 会话 */
  register: (name, pass) => request('auth/register', { method: 'POST', body: { name, pass } }),
  login: (name, pass) => request('auth/login', { method: 'POST', body: { name, pass } }),
  logout: () => request('auth/logout', { method: 'POST' }),
  me: () => request('auth/me'),

  /* 用户中心（Neko SSO）
     把当前地址报给服务端，让它算出正确的回跳地址（开发时 vite 代理会改 Host） */
  ssoConfig: () => request('sso/config', { query: { origin: location.origin } }),
  ssoDecode: (login) => request('sso/decode', { method: 'POST', body: { login } }),

  /* 用户 / 个人主页 */
  user: (uid) => request('user', { query: { uid } }),
  saveUser: (patch) => request('user/save', { method: 'POST', body: patch }),
  // 无进度回调的旧签名；内部同样走「直传 CDN → 失败回落服务端」，保持一致
  setAvatar: (image) => pushImage('user/avatar', image),
  setCover: (image) => pushImage('user/cover', image),
  follow: (uid) => request('user/follow', { method: 'POST', query: { uid } }),
  relations: (type = 'following', uid) => request('user/list', { query: { type, uid } }),

  /* 作品 */
  work: (wid) => request('work', { query: { wid } }),
  works: (query) => request('work', { query }),
  versions: (wid) => request('work/versions', { query: { wid } }),
  createWork: (data) => request('work/create', { method: 'POST', body: data }),
  saveWork: (data) => request('work/save', { method: 'POST', body: data }),
  delWork: (wid) => request('work/del', { method: 'POST', query: { wid } }),
  like: (wid) => request('work/like', { method: 'POST', query: { wid } }),
  fav: (wid) => request('work/fav', { method: 'POST', query: { wid } }),
  view: (wid) => request('work/view', { method: 'POST', query: { wid } }),
  comments: (wid) => request('work/comment', { query: { wid } }),
  addComment: (wid, text) => request('work/comment', { method: 'POST', body: { wid, text } }),
  likeComment: (cid) => request('work/clike', { method: 'POST', query: { cid } }),

  /* 举报 */
  report: (wid, reason, detail) =>
    request('report/create', { method: 'POST', body: { wid, reason, detail } }),

  /* 市场（脚本市场）：数据仍在 works 里，kind='js'，列表带 mkt=1 区分 */
  mktWorks: (query) => request('work', { query: { ...query, mkt: 1 } }),
  createMkt: (data) => request('work/create', { method: 'POST', body: { ...data, kind: 'js' } }),

  /* 消息 */
  msgs: (query) => request('msg', { query }),
  readMsgs: (type = 'all', mid = 0) => request('msg/read', { method: 'POST', body: { type, mid } }),
  delMsgs: (query) => request('msg/del', { method: 'POST', query }),
  notice: () => request('notice'),

  /* 搜索。type = all|work|user；kind = web|app|js（搜索页分 tab 用，不传就全部形态）；
     size 只在「只要 total 不要列表」时传 1，省带宽 */
  search: (q, type = 'all', page = 1, kind = '', size) =>
    request('search', { query: { q, type, page, kind, size } }),

  /* 下载记录 */
  downs: (kind) => request('down', { query: { kind } }),
  addDown: (data) => request('down/add', { method: 'POST', body: data }),
  retryDown: (did) => request('down/retry', { method: 'POST', query: { did } }),
  delDown: (query) => request('down/del', { method: 'POST', query }),

  /* 带进度的上传（头像 / 头图 / 封面）。onP 收到 0~100；优先直传 CDN，失败回落本地 */
  setAvatarP: (image, onP) => pushImage('user/avatar', image, onP),
  setCoverP: (image, onP) => pushImage('user/cover', image, onP),
  uploadP: (image, onP, prefix, key) => pushImage('upload', image, onP, { prefix, key })
}

/* ===================== 上传辅助 ===================== */

/** File → data URI */
export function fileToDataUri(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(String(fr.result))
    fr.onerror = () => reject(new ApiError('读取文件失败', 0))
    fr.readAsDataURL(file)
  })
}

/**
 * 图片压缩后再转 data URI。
 * 头像/头图/封面都走它，免得几 MB 的原图直接砸到接口上。
 * 压不动（比如 svg）就原样返回。
 */
export async function shrinkImage(file, max = 1024, quality = 0.85) {
  const raw = await fileToDataUri(file)
  if (!/^data:image\//.test(raw) || raw.startsWith('data:image/svg')) return raw

  const img = await new Promise((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new ApiError('图片解析失败', 0))
    el.src = raw
  })

  const scale = Math.min(1, max / Math.max(img.width, img.height))
  if (scale === 1 && file.size <= 512 * 1024) return raw

  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.round(img.width * scale))
  cv.height = Math.max(1, Math.round(img.height * scale))
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height)

  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
  return cv.toDataURL(type, quality)
}
