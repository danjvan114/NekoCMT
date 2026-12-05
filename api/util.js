import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { db, FILES, MARKET } from './db.js'

/* ===================== 响应 ===================== */
/** 造一个带状态码的错误，路由里直接 throw，由分发器统一转成响应 */
export function bad(msg, code = 400) {
  return Object.assign(new Error(msg), { code })
}

export function send(res, code, obj) {
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  })
  res.end(JSON.stringify(obj))
}

/** 成功：直接把资源返回，前端拿到的就是数据本身 */
export function ok(res, data) {
  send(res, 200, data === undefined ? { ok: true } : data)
}

export function fail(res, code, msg) {
  send(res, code, { err: msg })
}

/* ===================== 请求体 ===================== */
export function readBody(req, limit = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (c) => {
      size += c.length
      if (size > limit) {
        reject(Object.assign(new Error('请求体过大'), { code: 413 }))
        req.destroy()
        return
      }
      chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

export async function readJson(req, limit) {
  const buf = await readBody(req, limit)
  if (!buf.length) return {}
  try {
    return JSON.parse(buf.toString('utf8'))
  } catch {
    throw Object.assign(new Error('请求体不是合法 JSON'), { code: 400 })
  }
}

/* ===================== 鉴权 ===================== */
/* 登录凭证只走 HttpOnly cookie：前端 JavaScript 读不到，XSS 也偷不走。
   名字带前缀是为了以后真跟别的服务同域时不撞。 */
export const COOKIE_NAME = 'kehub_token'
/** 30 天。tokens 表里没有过期字段，cookie 过期只是不再发送，服务端行留着无妨 */
const COOKIE_MAX_AGE = 30 * 24 * 3600

function cookiesOf(req) {
  const raw = req.headers.cookie || ''
  if (!raw) return {}
  const out = {}
  for (const part of raw.split(';')) {
    const i = part.indexOf('=')
    if (i < 0) continue
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim())
  }
  return out
}

function isHttps(req) {
  return (
    req.socket?.encrypted === true ||
    String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim() === 'https'
  )
}

/** 发登录 cookie。secure 只在真 HTTPS 下加，否则本地 http 调试会因为 secure 被浏览器丢掉 */
export function setTokenCookie(req, res, token) {
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${COOKIE_MAX_AGE}`
  ]
  if (isHttps(req)) attrs.push('Secure')
  res.setHeader('Set-Cookie', attrs.join('; '))
}

/** 退出登录：让浏览器立刻丢掉这个 cookie */
export function clearTokenCookie(req, res) {
  const attrs = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0']
  if (isHttps(req)) attrs.push('Secure')
  res.setHeader('Set-Cookie', attrs.join('; '))
}

/**
 * 从请求里取 token。
 * 顺序：cookie（正常浏览器）→ Authorization: Bearer（脚本 / 开放接口）→ ?token=
 * 后两种留着是为了不把已有的自动化调用打断。
 */
export function tokenOf(req, url) {
  const c = cookiesOf(req)[COOKIE_NAME]
  if (c) return c
  const h = req.headers.authorization || ''
  const m = /^Bearer\s+(.+)$/i.exec(h)
  if (m) return m[1].trim()
  return url.searchParams.get('token') || ''
}

/** 返回当前用户行，未登录返回 null */
export function userOf(req, url) {
  const t = tokenOf(req, url)
  if (!t) return null
  const row = db.prepare('SELECT uid FROM tokens WHERE token = ?').get(t)
  if (!row) return null
  return db.prepare('SELECT * FROM users WHERE uid = ?').get(row.uid) || null
}

/** 需要登录的接口用这个，未登录直接抛 401 */
export function need(req, url) {
  const u = userOf(req, url)
  if (!u) throw Object.assign(new Error('未登录或登录已过期'), { code: 401 })
  return u
}

/** 需要登录 + 只能动自己的东西 */
export function needSelf(req, url, uid) {
  const u = need(req, url)
  if (Number(uid) !== u.uid) throw Object.assign(new Error('没有权限'), { code: 403 })
  return u
}

/* ===================== 对外字段 ===================== */
/**
 * 绑了用户中心（SSO）的账号，这几个字段由用户中心说了算，本地一律不许改：
 * 每次登录 / 拉会话都会用那边的值覆盖回来，本地改了也白改。
 * 签名、头图、主页正文、徽章是本平台自己的东西，照旧可以改。
 */
export const SSO_FIELDS = ['nick', 'avatar', 'mail']

/** 用户对外结构，别把 salt / hash 泄出去 */
export function pubUser(u) {
  if (!u) return null
  return {
    uid: u.uid,
    name: u.name,
    nick: u.nick || u.name,
    sign: u.sign,
    avatar: u.avatar,
    cover: u.cover,
    badge: u.badge,
    intro: u.intro,
    introAt: u.introAt,
    joined: u.joined,
    // 有没有绑用户中心。绑了的话昵称 / 头像以用户中心为准
    sso: !!u.sso
  }
}

/**
 * 自己的资料：比对外结构多几个只有本人该看到的字段。
 * 邮箱是用户中心带回来的，不该出现在别人的页面上，所以只走这条。
 */
export function pubSelf(u) {
  if (!u) return null
  return { ...pubUser(u), mail: u.mail || '' }
}

/** 作品对外结构：字段名和 NkCard 的 normalize() 对齐 */
export function pubWork(w) {
  if (!w) return null
  let tags = []
  try {
    tags = JSON.parse(w.tags || '[]')
  } catch {
    tags = []
  }
  let shots = []
  try {
    shots = JSON.parse(w.shots || '[]')
  } catch {
    shots = []
  }
  return {
    wid: w.wid,
    title: w.title,
    about: w.about || '',
    image: w.cover,
    // 作品地址：详情页的大图会换成加载它的 iframe
    url: w.url || '',
    // web = 网页作品（内嵌 iframe）/ app = 程序（应用商店排版）/ js = 市场脚本（只下载）
    kind: w.kind === 'app' ? 'app' : w.kind === 'js' ? 'js' : 'web',
    shots: Array.isArray(shots) ? shots.filter(Boolean) : [],
    file: w.file,
    size: w.size,
    // 市场脚本的原始文件名（user.js / cue.js）
    fname: w.fname || '',
    cat: w.cat,
    tags,
    sender: w.nick || w.uname || '',
    senderAvatar: w.avatar || '',
    icon: w.icon || '',
    uid: w.uid,
    publishedAt: w.at,
    edited: !!w.edited,
    // 审核状态：pending 待审 / ok 已通过 / rejected 已驳回 / offline 已下架。
    // 前台列表只出 ok，所以前端只在自己主页 / 详情页见得到非 ok 的值
    status:
      w.status === 'pending' || w.status === 'rejected' || w.status === 'offline' ? w.status : 'ok',
    // 驳回理由（只有作者看得到自己的）
    note: w.note || '',
    version: w.version || '',
    verlog: w.verlog || '',
    views: w.views,
    likes: w.likes,
    favs: w.favs,
    comments: w.cmts
  }
}

/** 取作品时连带作者信息，统一走这个查询 */
export const WORK_SQL = `
  SELECT w.*, u.nick AS nick, u.avatar AS avatar
  FROM works w LEFT JOIN users u ON u.uid = w.uid`

/* ===================== 文件落盘 ===================== */
const EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg'
}

/* 作品本体可能是任意类型，按 MIME 猜扩展名，猜不到就用原文件名的后缀 */
const FILE_EXT = {
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/pdf': 'pdf',
  'application/json': 'json',
  'application/octet-stream': 'bin',
  'text/html': 'html',
  'text/plain': 'txt',
  'text/javascript': 'js',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

function write(buf, prefix, ext) {
  const name = `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.${ext}`
  fs.writeFileSync(path.join(FILES, name), buf)
  return `/files/${name}`
}

function parseDataUri(dataUri) {
  const m = /^data:([^;]*);base64,([\s\S]+)$/.exec(String(dataUri || ''))
  if (!m) return null
  return { mime: m[1].toLowerCase(), buf: Buffer.from(m[2], 'base64') }
}

/**
 * 把图片 data URI 存成文件，返回可访问的 /files/xxx 路径。
 * 前端用 canvas 压过再传，所以这里限制 4MB 足够。
 */
export function saveImage(dataUri, prefix) {
  const d = parseDataUri(dataUri)
  if (!d) throw bad('图片格式不对，需要 data URI')

  const ext = EXT[d.mime]
  if (!ext) throw bad('只支持 png / jpg / webp / gif / svg')
  if (!d.buf.length) throw bad('图片是空的')
  if (d.buf.length > 4 * 1024 * 1024) throw bad('图片不能超过 4MB')

  return write(d.buf, prefix, ext)
}

/** 作品文件：不限类型，但限大小 */
export function saveFile(dataUri, prefix, fileName = '') {
  const d = parseDataUri(dataUri)
  if (!d) throw bad('文件格式不对，需要 data URI')
  if (!d.buf.length) throw bad('文件是空的')
  if (d.buf.length > 20 * 1024 * 1024) throw bad('文件不能超过 20MB')

  const fromName = (path.extname(fileName) || '').replace('.', '').toLowerCase()
  const ext = FILE_EXT[d.mime] || (/^[a-z0-9]{1,8}$/.test(fromName) ? fromName : 'bin')

  return { url: write(d.buf, prefix, ext), size: d.buf.length }
}

/* ===================== 市场脚本落盘 =====================
   市场只收 user.js / cue.js（单文件脚本，不是 zip 包）。
   单独存到 DATA/market，对外 /market/<文件名> 一律强制下载。 */

/** 市场允许的文件名（大小写不敏感，只认这两个） */
export const MARKET_NAMES = ['user.js', 'cue.js']
/** 市场文件大小上限：10MB */
export const MARKET_MAX = 10 * 1024 * 1024

/**
 * 把市场脚本写进 MARKET 目录。
 * 返回 { url, name, size }：name 是原始文件名（下载时按它命名），
 * url 是 /market/<磁盘文件名>（磁盘名带随机后缀，避免互相覆盖）。
 */
export function saveMarketFile(buf, name) {
  const base = path.basename(String(name || '')).toLowerCase()
  if (!MARKET_NAMES.includes(base)) throw bad('文件名必须是 user.js 或 cue.js')
  if (!buf || !buf.length) throw bad('文件是空的')
  if (buf.length > MARKET_MAX) throw bad('文件不能超过 10MB')

  const disk = `${base.replace(/\.js$/, '')}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}.js`
  fs.writeFileSync(path.join(MARKET, disk), buf)
  return { url: `/market/${disk}`, name: base, size: buf.length }
}

/* ===================== 图片 CDN =====================
   前端优先把图直传到 CDN，拿回 url 报给这里记账；直传不通时走服务端兜底。
   /files/<ckey> 被请求时若命中 cdn 表就 302 到 CDN，否则回退读本地文件。 */

/** 编程猫七牛云对象存储（POST multipart：file + path） */
const CDN_UPLOAD = 'https://api.pgaot.com/user/up_cat_file'

/** 取一条 CDN 映射（没有就返回空串） */
export function cdnOf(ckey) {
  if (!ckey) return ''
  const row = db.prepare('SELECT url FROM cdn WHERE ckey = ?').get(ckey)
  return row ? row.url : ''
}

/** 记 / 覆盖一条 CDN 映射（同一 ckey 重传即覆盖） */
export function saveCdn(ckey, url) {
  db.prepare(
    `INSERT INTO cdn (ckey, url, at) VALUES (?, ?, ?)
     ON CONFLICT(ckey) DO UPDATE SET url = excluded.url, at = excluded.at`
  ).run(ckey, String(url), Date.now())
}

/** ckey 只留安全字符；没给就按 prefix + 时间戳 + 随机生成 */
export function cdnKey(ckey, prefix) {
  const k = String(ckey || '').replace(/[^A-Za-z0-9._-]/g, '').slice(0, 64)
  return k || `${prefix || 'img'}-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`
}

/**
 * 服务端兜底上传：把 data URI 直接推到 CDN。成功返回 url，失败/超限返回空串。
 * 只在「前端直传不通」时才会走到这里，所以失败不抛错，交给调用方回退本地。
 */
export async function serverUploadToCdn(dataUri) {
  const d = parseDataUri(dataUri)
  if (!d || !d.buf.length || d.buf.length > 4 * 1024 * 1024) return ''
  const ext = EXT[d.mime] || 'png'
  const fd = new FormData()
  fd.append('file', new Blob([d.buf], { type: d.mime || 'image/png' }), `up.${ext}`)
  fd.append('path', 'bcx')
  const r = await fetch(CDN_UPLOAD, { method: 'POST', body: fd })
  const j = await r.json().catch(() => null)
  return j && j.code === 200 && j.url ? String(j.url) : ''
}

/**
 * 统一把「上传请求体」解析成一个可用的图片地址：
 *   b.url   → 前端已直传 CDN，记账即可
 *   b.image → data URI：先试服务端传 CDN，不行再存本地
 * 返回 { url, cdn }；url 一律是 /files/... 形式（CDN 命中时由服务端重定向）。
 */
export async function resolveImage(b, prefix, ckey) {
  const cdnUrl = String((b && b.url) || '').trim()
  const k = cdnKey(ckey, prefix)

  if (/^https?:\/\//i.test(cdnUrl)) {
    saveCdn(k, cdnUrl)
    return { url: `/files/${k}`, cdn: true }
  }

  const image = String((b && b.image) || '')
  if (!image.startsWith('data:')) throw bad('需要 data URI 图片或 CDN url')

  try {
    const up = await serverUploadToCdn(image)
    if (up) {
      saveCdn(k, up)
      return { url: `/files/${k}`, cdn: true }
    }
  } catch {
    /* 服务端也传不上去（比如没外网），落到本地 */
  }

  return { url: saveImage(image, prefix), cdn: false }
}

/* ===================== 杂项 ===================== */
/** 取整数查询参数，带范围夹取 */
export function num(url, key, def, min, max) {
  const raw = url.searchParams.get(key)
  const v = raw === null || raw === '' ? def : Number(raw)
  if (!Number.isFinite(v)) return def
  let n = Math.trunc(v)
  if (min !== undefined && n < min) n = min
  if (max !== undefined && n > max) n = max
  return n
}

export function str(url, key, def = '') {
  const v = url.searchParams.get(key)
  return v === null ? def : String(v).trim()
}
