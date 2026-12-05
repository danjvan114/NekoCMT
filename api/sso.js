/**
 * 接入 Neko 用户中心（SSO）。
 *
 * 流程：前端跳用户中心 → 用户授权 → 302 回本站 /login/at?login=密文
 *      → 前端把 login 交给本模块解密 → 建/找本地账号 → 发本站自己的 token。
 *
 * 密文是三层：base64(AES-256-CBC(base64(JSON{login: base64(JSON 用户信息), time}))）。
 * 解密细节见 EPGTV/01-接入指南.md、02-登录流程详解.md。
 */
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'
import { db, makeSalt, hashPass, newToken } from './db.js'
import { ok, bad, readJson, pubUser, setTokenCookie } from './util.js'

const ROOT = path.join(fileURLToPath(new URL('.', import.meta.url)), '..')
const CFG_PATH = path.join(ROOT, 'config.json')

const DEFAULT_FIELDS = ['username', 'uuid', 'token', 'nickname', 'email', 'avatar', 'bio']

/* ===================== 配置 ===================== */
function loadConfig() {
  let raw = {}
  try {
    raw = JSON.parse(fs.readFileSync(CFG_PATH, 'utf8'))
  } catch {
    /* 没有 config.json 也能跑，只是登录会报「没配好」 */
  }
  const s = raw.sso || {}
  const m = raw.msg || {}
  const pick = (env, v, def = '') => String(process.env[env] || v || def).trim()
  const host = pick('SSO_HOST', s.host, 'https://user.pgrm.top').replace(/\/+$/, '')

  return {
    port: Number(process.env.PORT || raw.port) || 8897,
    host,
    // 留空则按请求来源自动推（见 originOf），填了就以填的为准 —— 必须与白名单一致
    callback: pick('SSO_CALLBACK', s.callback),
    fields: Array.isArray(s.fields) && s.fields.length ? s.fields.map(String) : DEFAULT_FIELDS,
    key: Buffer.from(pick('SSO_KEY', s.key), 'hex'),
    iv: Buffer.from(pick('SSO_IV', s.iv), 'hex'),
    // 站内通知推到用户中心收件箱用的「应用级」凭证（X-App-Id / X-App-Key）
    msg: {
      host: pick('MSG_HOST', m.host, host).replace(/\/+$/, ''),
      appid: pick('MSG_APPID', m.appid),
      key: pick('MSG_KEY', m.key),
      mode: Number.isFinite(Number(m.mode)) ? Number(m.mode) : 0
    }
  }
}

export const cfg = loadConfig()

/* ===================== 解密 ===================== */

/**
 * 把用户中心回调的 login 参数解开，返回里面的用户信息。
 * 任何一步不对都抛 400（解密失败 / 超时 / 状态异常），别把细节漏给前端。
 */
export function decryptLogin(cipher) {
  if (cfg.key.length !== 32) throw bad('服务端 AES 密钥没配好（需要 64 位 hex）', 500)
  if (cfg.iv.length !== 16) throw bad('服务端 AES 偏移没配好（需要 32 位 hex）', 500)

  let layer2Base64
  try {
    const d = crypto.createDecipheriv('aes-256-cbc', cfg.key, cfg.iv)
    layer2Base64 = d.update(String(cipher), 'base64', 'utf8') + d.final('utf8')
  } catch {
    // 密钥/偏移不对，或者密文被改过，都会走到这
    throw bad('登录信息解密失败，请重新登录')
  }

  let layer2
  try {
    layer2 = JSON.parse(Buffer.from(layer2Base64, 'base64').toString('utf8'))
  } catch {
    throw bad('登录信息格式不对，请重新登录')
  }

  // time = 密文生成时刻 + 5 分钟，过了就不能再用（防重放）
  const expire = Number(layer2 && layer2.time) || 0
  if (expire < Date.now()) throw bad('登录信息已过期，请重新登录')

  let info
  try {
    info = JSON.parse(Buffer.from(String(layer2.login || ''), 'base64').toString('utf8'))
  } catch {
    throw bad('登录信息格式不对，请重新登录')
  }
  if (!info || info.msg !== '200') throw bad(`用户中心返回异常（${(info && info.msg) || '空'}）`)

  return info
}

/* ===================== 本地账号 ===================== */

/** 用户中心的 username 不一定符合本站的用户名规则，洗一遍 */
function safeName(info) {
  const raw = String(info.username || info.login_name || '').trim()
  const kept = raw.replace(/[^A-Za-z0-9_\u4e00-\u9fa5]/g, '').slice(0, 20)
  if (kept.length >= 2) return kept
  return 'neko' + String(info.uuid || '').replace(/-/g, '').slice(0, 8)
}

/** 撞名了就加数字后缀，保证 users.name 唯一 */
function freeName(info) {
  const base = safeName(info)
  for (let i = 1; i < 100; i++) {
    const name = i === 1 ? base : `${base}${i}`.slice(0, 24)
    const row = db.prepare('SELECT sso FROM users WHERE name = ?').get(name)
    if (!row || row.sso === info.uuid) return name
  }
  throw bad('用户名冲突，换一个用户中心账号试试', 500)
}

/**
 * 按 uuid 找本地账号，没有就建一个。
 * 已有账号只补空字段 —— 用户自己改过的昵称/头像/简介不能被用户中心覆盖。
 */
function findOrCreate(info) {
  const uuid = String(info.uuid || '').trim()
  if (!uuid) throw bad('用户中心没有返回 uuid')

  const stok = String(info.token || '')
  let u = db.prepare('SELECT * FROM users WHERE sso = ?').get(uuid)

  /* 没绑过这个 uuid，但本地已经有一个「同名且还没绑用户中心」的账号 → 直接接管。
     不这么做的话，用户中心叫 danjvan114、本地种子账号也叫 danjvan114，
     就会多出一个 danjvan1142 的空账号，而他原来的作品全留在老账号上。
     方向是安全的：只会让用户中心的账号接管本地账号，不会反过来。 */
  if (!u) {
    const same = db.prepare("SELECT * FROM users WHERE name = ? AND sso = ''").get(safeName(info))
    if (same) {
      db.prepare('UPDATE users SET sso = ? WHERE uid = ?').run(uuid, same.uid)
      u = db.prepare('SELECT * FROM users WHERE uid = ?').get(same.uid)
    }
  }

  if (u) {
    const sets = []
    const args = []
    const fill = (col, val) => {
      if (val && !u[col]) {
        sets.push(`${col} = ?`)
        args.push(String(val))
      }
    }
    fill('nick', info.nickname)
    fill('avatar', info.avatar)
    fill('intro', info.bio)
    fill('mail', info.email)

    // APP Token 每次都刷成最新的
    if (stok && stok !== u.stok) {
      sets.push('stok = ?')
      args.push(stok)
    }
    if (sets.length) {
      args.push(u.uid)
      db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE uid = ?`).run(...args)
    }
    return db.prepare('SELECT * FROM users WHERE uid = ?').get(u.uid)
  }

  /* 新建：本地密码是随机串，谁也不知道 —— 只能走用户中心登录 */
  const salt = makeSalt()
  const info2 = db
    .prepare(
      `INSERT INTO users (name, salt, hash, nick, avatar, intro, mail, sso, stok, joined)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      freeName(info),
      salt,
      hashPass(crypto.randomBytes(24).toString('hex'), salt),
      String(info.nickname || info.username || '').slice(0, 40),
      String(info.avatar || ''),
      String(info.bio || '').slice(0, 4000),
      String(info.email || ''),
      uuid,
      stok,
      Date.now()
    )

  return db.prepare('SELECT * FROM users WHERE uid = ?').get(Number(info2.lastInsertRowid))
}

/* ===================== 用户中心的开放接口 =====================
   APP Token 是「用户 + 应用」维度的，所以只能拿它自己那份资料。
   我们只在登录回调里拿到过它，存在 users.stok。                     */

/** 调一个开放接口。任何异常都返回 null —— 用户中心挂了不能连累本地 */
async function openApi(path, stok) {
  if (!stok) return null
  try {
    const r = await fetch(`${cfg.host}${path}`, {
      headers: { Authorization: `Bearer ${stok}` },
      signal: AbortSignal.timeout(6000)
    })
    const body = await r.json().catch(() => null)
    if (!body) return null
    // 成功：{ code:200, data:{...} }；失败也带 code
    const code = Number(body.code || r.status)
    if (code !== 200) return { ok: false, code, msg: body.msg || '' }
    return { ok: true, data: body.data || body }
  } catch {
    return null
  }
}

/** GET /api/open/userinfo —— 拿这个 token 主人的资料 */
export function openUserinfo(stok) {
  return openApi('/api/open/userinfo', stok)
}

/** GET /api/open/token/check —— 巡检 token 还有效没 */
export function openTokenCheck(stok) {
  return openApi('/api/open/token/check', stok)
}

/**
 * 把一条通知推进用户中心里这个账号的收件箱（站外收件箱，用户实际看消息的地方）。
 *
 * ⚠️ 认证方式和上面几个开放接口**不一样**：这里是「应用级」凭证
 * （X-App-Id + X-App-Key），不针对某个用户，所以只能靠 target_uuid 指定收件人。
 *
 * 全程不抛错 —— 没配 key / 这个人没绑用户中心 / 用户中心挂了，都只当没发成功。
 * 通知是附加动作，绝不能因此让本地接口报错。
 */
export async function sendCenterMsg(targetUuid, content) {
  const { host, appid, key, mode } = cfg.msg
  const uuid = String(targetUuid || '').trim()
  const text = String(content || '').trim().slice(0, 1000)
  if (!appid || !key || !uuid || !text) return false

  try {
    const r = await fetch(`${host}/api/msg/send`, {
      method: 'POST',
      headers: {
        'X-App-Id': appid,
        'X-App-Key': key,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ target_uuid: uuid, content: text, mode }),
      signal: AbortSignal.timeout(8000)
    })
    const j = await r.json().catch(() => null)
    // 成功：{ code:200, msg:'发送成功', msg_id:'...' }
    return !!(j && Number(j.code) === 200)
  } catch {
    return false
  }
}

/* 资料同步的缓存：同一个用户 5 分钟内只问用户中心一次 */
const syncCache = new Map() // uid -> { at, data }
const SYNC_TTL = 5 * 60 * 1000

/**
 * 把用户中心的资料同步到本地。
 *
 * 分工（重要）：
 *   用户中心权威 → 昵称 / 头像 / 邮箱  —— 每次同步覆盖（空值不覆盖）
 *   本地自己的   → 个性签名 / 头图 / 主页正文 / 徽章
 * 这样用户中心改了昵称头像这边跟着变，而本地编辑过的东西也不会被冲掉。
 *
 * 返回拿到的资料（没拿到就是 null），调用方不用管失败 —— 绝不能因为
 * 用户中心不通就让本地接口报错。
 */
export async function syncFromCenter(u) {
  if (!u || !u.sso || !u.stok) return null

  const hit = syncCache.get(u.uid)
  if (hit && Date.now() - hit.at < SYNC_TTL) return hit.data

  const r = await openUserinfo(u.stok)
  if (!r) return null

  if (!r.ok) {
    // token 被用户中心作废了（用户在那边刷新/退出过）→ 清掉，下次登录会重新发
    if (r.code === 401 || r.code === 403) {
      db.prepare('UPDATE users SET stok = ? WHERE uid = ?').run('', u.uid)
      syncCache.delete(u.uid)
    }
    return null
  }

  const d = r.data || {}
  const sets = []
  const args = []
  const take = (col, val, max) => {
    const v = String(val || '').trim().slice(0, max)
    if (v && v !== u[col]) {
      sets.push(`${col} = ?`)
      args.push(v)
    }
  }
  take('nick', d.nickname, 40)
  take('avatar', d.avatar, 300)
  take('mail', d.email, 120)

  if (sets.length) {
    args.push(u.uid)
    db.prepare(`UPDATE users SET ${sets.join(', ')} WHERE uid = ?`).run(...args)
  }

  syncCache.set(u.uid, { at: Date.now(), data: d })
  return d
}

/** 拿同步后的最新用户行（同步没成功就返回原样） */
export async function withCenterData(u) {
  const d = await syncFromCenter(u)
  if (!d) return u
  return db.prepare('SELECT * FROM users WHERE uid = ?').get(u.uid) || u
}

/* ===================== 接口 ===================== */

/**
 * 请求来源。按可信度依次：
 *   1. 前端自己报的 ?origin=（浏览器最清楚自己在哪个地址）
 *   2. Origin 请求头
 *   3. Host 请求头
 * 为什么要前端报：开发时 vite 会代理 /api 并改写 Host，
 * 按 Host 推出来的是后端端口（8898），不是浏览器实际访问的 5199。
 */
function originOf(req, url) {
  const q = String((url && url.searchParams.get('origin')) || '').trim()
  if (/^https?:\/\/[^\s/]+$/.test(q)) return q.replace(/\/+$/, '')

  const o = String(req.headers.origin || '')
  if (/^https?:\/\//.test(o)) return o.replace(/\/+$/, '')

  const proto =
    String(req.headers['x-forwarded-proto'] || '')
      .split(',')[0]
      .trim() || (req.socket && req.socket.encrypted ? 'https' : 'http')
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${cfg.port}`
  return `${proto}://${host}`
}

/**
 * GET sso/config —— 前端拿跳转参数用，不含密钥。
 * callback 就是回跳地址，必须和用户中心后台的白名单对得上，
 * 对不上用户中心会直接回 403（回调地址未授权）。
 */
export function config(req, res, url) {
  ok(res, {
    host: cfg.host,
    callback: cfg.callback || `${originOf(req, url)}/login/at`,
    fields: cfg.fields,
    // 两种登录方式只是用户中心那边的入口页不同，参数一模一样
    modes: { qr: '/app/qlogin', at: '/app/at' },
    // 消息中心：host 可能与登录 host 不同（config.json 的 msg.host 可单独配）。
    // 前端据此拼收件箱地址，从而不在前端硬编码域名 —— 换域名只改 config.json。
    msg: { host: cfg.msg.host, appid: cfg.msg.appid }
  })
}

/** POST sso/decode —— body { login }，解出用户信息并换成本站 token */
export async function decode(req, res) {
  const b = await readJson(req)
  const login = String(b.login || '').trim()
  if (!login) throw bad('缺少 login 参数')

  const info = decryptLogin(login)
  const u = findOrCreate(info)

  const token = newToken()
  db.prepare('INSERT INTO tokens (token, uid, at) VALUES (?, ?, ?)').run(token, u.uid, Date.now())

  // 凭证只放在 HttpOnly cookie 里，响应体不再回 token
  setTokenCookie(req, res, token)
  ok(res, { user: pubUser(u) })
}
