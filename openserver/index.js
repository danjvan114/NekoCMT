/**
 * KeHub 开放平台后端（openserver）
 * ------------------------------------------------------------------
 * 和主站同一个进程、同一个 SQLite 连接（node:sqlite），只是多监听一个端口：
 *   node server.js  →  8897 主站 / 8899 管理面板 / 8900 开放平台
 *
 * 鉴权沿用主站那套：浏览器带过来的 kehub_token（HttpOnly cookie，同主机不区分端口），
 * 所以开放平台前端不用再实现一遍登录，只要在主站登录过就能用。
 *
 * 建的表都以 open_ 开头，和主站表互不干扰：
 *   open_apps    应用（client_id / secret / 回调地址 / 权限）
 *   open_codes   OAuth 授权码（一次性，10 分钟）
 *   open_tokens  换出来的访问令牌（给第三方服务端调用）
 */
import http from 'http'
import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'
import { db, newWid } from '../api/db.js'
import { bad, send, readJson, need, userOf, saveFile, resolveImage } from '../api/util.js'
import * as auth from '../api/auth.js'
import { msg as msgList, read as msgRead } from '../api/misc.js'
import { cfg as ssoCfg } from '../api/sso.js'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const DIST = path.join(HERE, '..', 'openvue', 'dist')

/* ===================== 建表 ===================== */
db.exec(`
CREATE TABLE IF NOT EXISTS open_apps (
  aid       INTEGER PRIMARY KEY AUTOINCREMENT,
  uid       INTEGER NOT NULL,
  name      TEXT    NOT NULL DEFAULT '',
  intro     TEXT    NOT NULL DEFAULT '',
  homepage  TEXT    NOT NULL DEFAULT '',
  redirects TEXT    NOT NULL DEFAULT '[]',
  scopes    TEXT    NOT NULL DEFAULT '[]',
  cid       TEXT    NOT NULL UNIQUE,
  secret    TEXT    NOT NULL DEFAULT '',
  at        INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS ix_open_apps_uid ON open_apps(uid);

CREATE TABLE IF NOT EXISTS open_codes (
  code     TEXT    PRIMARY KEY,
  aid      INTEGER NOT NULL,
  uid      INTEGER NOT NULL,
  redirect TEXT    NOT NULL DEFAULT '',
  scope    TEXT    NOT NULL DEFAULT '',
  at       INTEGER NOT NULL,
  used     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS open_tokens (
  token TEXT    PRIMARY KEY,
  aid   INTEGER NOT NULL,
  uid   INTEGER NOT NULL,
  scope TEXT    NOT NULL DEFAULT '',
  at    INTEGER NOT NULL
);
`)

/* ===================== 权限点 ===================== */
export const SCOPES = [
  { key: 'profile', label: '读取基本资料', desc: '昵称、头像、签名、UID' },
  { key: 'works', label: '读取作品', desc: '你发布的作品列表与详情' },
  { key: 'likes', label: '读取互动', desc: '你的点赞与收藏' },
  { key: 'post', label: '以你的身份发布', desc: '发布作品、发表评论' }
]

const SCOPE_KEYS = SCOPES.map((s) => s.key)

/* ===================== 投递 =====================
   投递不是另一张表：直接写主站的 works，status 给 pending。
   这样管理员在 8899 的「作品审核」里看到的就是同一批数据，
   通过 / 驳回（连带驳回理由 note）立刻反映到开发者这边 —— 两边天然互通。 */
const CATS = ['game', 'anim', 'story', 'music', 'draw', 'math', 'science', 'other']

function readSub(b) {
  const title = String(b.title || '').trim().slice(0, 120)
  if (!title) throw bad('应用名不能为空')

  /* 两种投递形态：
     package = 上传完整包（有文件就落盘，没文件允许给外链下载地址）
     iframe  = 只给在线地址，详情页直接内嵌 */
  const mode = b.mode === 'iframe' ? 'iframe' : 'package'
  const kind = mode === 'iframe' ? 'web' : 'app'

  const about = String(b.about || '').trim().slice(0, 4000)
  if (!about) throw bad('请填写简介，审核要看它')

  const url = String(b.url || '').trim().slice(0, 500)
  if (url && !/^https?:\/\//i.test(url)) throw bad('地址要以 http:// 或 https:// 开头')
  if (mode === 'iframe' && !url) throw bad('iframe 模式必须填在线地址')

  return {
    title,
    mode,
    kind,
    about,
    url,
    cat: CATS.includes(b.cat) ? b.cat : 'other',
    version: String(b.version || '').trim().slice(0, 40),
    verlog: String(b.verlog || '').trim().slice(0, 4000)
  }
}

function pubSub(w) {
  return {
    wid: w.wid,
    title: w.title,
    about: w.about,
    /* 投递形态：网页作品就是 iframe 模式，其余按完整包算 */
    mode: w.kind === 'web' ? 'iframe' : 'package',
    kind: w.kind,
    cat: w.cat,
    version: w.version || '',
    verlog: w.verlog || '',
    url: w.url || '',
    file: w.file || '',
    size: w.size || 0,
    cover: w.cover || '',
    icon: w.icon || '',
    status: w.status,
    note: w.note || '',
    at: w.at
  }
}

function ownSub(uid, wid) {
  const w = db.prepare('SELECT * FROM works WHERE wid = ? AND uid = ?').get(wid, uid)
  if (!w) throw bad('投递不存在', 404)
  return w
}

/* ===================== 小工具 ===================== */
function newCid() {
  return 'kh_' + crypto.randomBytes(8).toString('hex')
}

function newSecret() {
  return 'sk_' + crypto.randomBytes(20).toString('hex')
}

function jparse(s, def) {
  try {
    const v = JSON.parse(s || '')
    return Array.isArray(v) ? v : def
  } catch {
    return def
  }
}

/** 对外结构：secret 只在「自己看自己的应用」时才回，列表接口一律不给 */
function pubApp(a, withSecret) {
  const out = {
    cid: a.cid,
    name: a.name,
    intro: a.intro,
    homepage: a.homepage,
    redirects: jparse(a.redirects, []),
    scopes: jparse(a.scopes, []),
    at: a.at
  }
  if (withSecret) out.secret = a.secret
  return out
}

function text(v, max) {
  return String(v == null ? '' : v).trim().slice(0, max)
}

/** 回调地址：只允许 http(s)，且不允许带 # 片段 */
function normRedirects(list) {
  const arr = Array.isArray(list) ? list : []
  const out = []
  for (const raw of arr) {
    const s = String(raw || '').trim()
    if (!s) continue
    let u
    try {
      u = new URL(s)
    } catch {
      throw bad(`回调地址不合法：${s}`)
    }
    if (!/^https?:$/.test(u.protocol)) throw bad(`回调地址只能是 http / https：${s}`)
    if (u.hash) throw bad(`回调地址不能带 #：${s}`)
    out.push(u.toString())
    if (out.length >= 10) break
  }
  return out
}

function normScopes(list) {
  const arr = Array.isArray(list) ? list : []
  return [...new Set(arr.map((s) => String(s)))].filter((s) => SCOPE_KEYS.includes(s))
}

function ownApp(uid, cid) {
  const a = db.prepare('SELECT * FROM open_apps WHERE cid = ? AND uid = ?').get(cid, uid)
  if (!a) throw bad('应用不存在', 404)
  return a
}

/* ===================== 接口 ===================== */
async function route(req, res, url) {
  const p = url.pathname.replace(/^\/api\/open\/?/, '')
  const m = req.method

  /* ---- 元信息：权限列表 / 接口地址 / 主站地址，前端直接渲染 ----
     主站地址由服务端按「浏览器用的主机名 + 主站端口」算出来，
     前端不再自己拼 :8897，换端口或挂反向代理都不用改前端。 */
  if (p === 'meta' && m === 'GET') {
    const here = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    const hostname = here.split(':')[0] || 'localhost'
    const proto = String(
      req.headers['x-forwarded-proto'] || (req.socket && req.socket.encrypted ? 'https' : 'http')
    )
      .split(',')[0]
      .trim()

    return send(res, 200, {
      scopes: SCOPES,
      authorize: '/api/open/oauth/authorize',
      token: '/api/open/oauth/token',
      // 主站首页（顶栏「返回主站」「账号设置」用它）
      main: `${proto}://${hostname}:${ssoCfg.port}`,
      // 开放平台自己的接口根，文档里的 curl 示例用它
      api: `${proto}://${hostname}${here.endsWith(':80') || here.endsWith(':443') ? '' : ':' + (here.split(':')[1] || '')}/api/open`
    })
  }

  /* ---- 登录：直接复用主站的实现 ----
     同一套密码校验（scrypt + salt）、同一个 cookie 名、同一张 tokens 表，
     所以在开放平台登录完，主站也是登录态，反之亦然。 */
  if (p === 'auth/login' && m === 'POST') return auth.login(req, res)
  if (p === 'auth/register' && m === 'POST') return auth.register(req, res)
  if (p === 'auth/logout' && m === 'POST') return auth.logout(req, res, url)
  if (p === 'auth/me' && m === 'GET') return auth.me(req, res, url)

  /* ---- 登录跳转参数：转发主站的 sso/config ----
     开放平台不另起一套账号密码，登录必须走主站同一个用户中心。
     callback 决定 cookie 落在哪个主机名上，必须和「用户平时打开主站用的地址」
     完全一致（cookie 不看端口，但看主机名）。请求是打到 8900/5174 的，
     所以把浏览器的 hostname 带过去，让主站按那个 hostname 推回跳地址。 */
  if (p === 'sso/config' && m === 'GET') {
    const here = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    const hostname = here.split(':')[0] || 'localhost'
    const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim()
    try {
      const r = await fetch(`http://127.0.0.1:${ssoCfg.port}/api/sso/config`, {
        headers: {
          'x-forwarded-host': `${hostname}:${ssoCfg.port}`,
          'x-forwarded-proto': proto
        }
      })
      if (!r.ok) throw new Error(`主站返回 ${r.status}`)
      return send(res, 200, await r.json())
    } catch (e) {
      throw bad(`取不到主站登录配置：${(e && e.message) || '连接失败'}`, 502)
    }
  }

  /* ---- 站内消息：主站同一套查询 / 已读逻辑 ---- */
  if (p === 'messages' && m === 'GET') return msgList(req, res, url)
  if (p === 'messages/read' && m === 'POST') return msgRead(req, res, url)

  /* ---- 当前登录用户 ---- */
  if (p === 'me' && m === 'GET') {
    const u = userOf(req, url)
    if (!u) return send(res, 401, { err: '未登录' })
    return send(res, 200, {
      uid: u.uid,
      name: u.name,
      nick: u.nick || u.name,
      avatar: u.avatar || ''
    })
  }

  /* ---- 应用列表 ---- */
  if (p === 'apps' && m === 'GET') {
    const u = need(req, url)
    const rows = db.prepare('SELECT * FROM open_apps WHERE uid = ? ORDER BY at DESC').all(u.uid)
    return send(res, 200, { list: rows.map((a) => pubApp(a, false)) })
  }

  /* ---- 新建应用 ---- */
  if (p === 'apps' && m === 'POST') {
    const u = need(req, url)
    const b = await readJson(req)
    const name = text(b.name, 40)
    if (!name) throw bad('应用名不能为空')
    const now = Date.now()
    const cid = newCid()
    const secret = newSecret()
    db.prepare(
      `INSERT INTO open_apps (uid, name, intro, homepage, redirects, scopes, cid, secret, at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      u.uid,
      name,
      text(b.intro, 200),
      text(b.homepage, 200),
      JSON.stringify(normRedirects(b.redirects)),
      JSON.stringify(normScopes(b.scopes)),
      cid,
      secret,
      now
    )
    const a = db.prepare('SELECT * FROM open_apps WHERE cid = ?').get(cid)
    return send(res, 200, { app: pubApp(a, true) })
  }

  /* ---- 单个应用：读 / 改 / 删 / 换密钥 ---- */
  const am = /^apps\/([A-Za-z0-9_]+)(\/secret)?$/.exec(p)
  if (am) {
    const u = need(req, url)
    const cid = am[1]
    const isSecret = !!am[2]

    if (m === 'GET' && !isSecret) {
      return send(res, 200, { app: pubApp(ownApp(u.uid, cid), true) })
    }

    if (m === 'PATCH' && !isSecret) {
      const a = ownApp(u.uid, cid)
      const b = await readJson(req)
      const next = {
        name: b.name === undefined ? a.name : text(b.name, 40),
        intro: b.intro === undefined ? a.intro : text(b.intro, 200),
        homepage: b.homepage === undefined ? a.homepage : text(b.homepage, 200),
        redirects: b.redirects === undefined ? jparse(a.redirects, []) : normRedirects(b.redirects),
        scopes: b.scopes === undefined ? jparse(a.scopes, []) : normScopes(b.scopes)
      }
      if (!next.name) throw bad('应用名不能为空')
      db.prepare(
        `UPDATE open_apps SET name = ?, intro = ?, homepage = ?, redirects = ?, scopes = ? WHERE aid = ?`
      ).run(
        next.name,
        next.intro,
        next.homepage,
        JSON.stringify(next.redirects),
        JSON.stringify(next.scopes),
        a.aid
      )
      return send(res, 200, { app: pubApp(db.prepare('SELECT * FROM open_apps WHERE aid = ?').get(a.aid), true) })
    }

    if (m === 'POST' && isSecret) {
      const a = ownApp(u.uid, cid)
      const secret = newSecret()
      db.prepare('UPDATE open_apps SET secret = ? WHERE aid = ?').run(secret, a.aid)
      return send(res, 200, { secret })
    }

    if (m === 'DELETE' && !isSecret) {
      const a = ownApp(u.uid, cid)
      db.prepare('DELETE FROM open_apps WHERE aid = ?').run(a.aid)
      db.prepare('DELETE FROM open_codes WHERE aid = ?').run(a.aid)
      db.prepare('DELETE FROM open_tokens WHERE aid = ?').run(a.aid)
      return send(res, 200, { ok: true })
    }
  }

  /* ---- OAuth：授权码 ---- */
  if (p === 'oauth/authorize' && m === 'GET') {
    const cidQ = url.searchParams.get('client_id') || ''
    const redirect = url.searchParams.get('redirect_uri') || ''
    const scope = url.searchParams.get('scope') || ''
    const state = url.searchParams.get('state') || ''

    const app = db.prepare('SELECT * FROM open_apps WHERE cid = ?').get(cidQ)
    if (!app) throw bad('client_id 不存在', 400)

    const allow = jparse(app.redirects, [])
    if (!allow.includes(redirect)) throw bad('redirect_uri 不在应用的白名单里', 400)

    const u = userOf(req, url)
    /* 没登录就把人往主站登录页扔：登录完回主站首页，再点一次授权即可 */
    if (!u) return send(res, 401, { err: '请先在主站登录后再授权' })

    const granted = normScopes(String(scope).split(/[\s,]+/))
      .filter((s) => jparse(app.scopes, []).includes(s))

    const code = crypto.randomBytes(20).toString('hex')
    db.prepare(
      'INSERT INTO open_codes (code, aid, uid, redirect, scope, at, used) VALUES (?, ?, ?, ?, ?, ?, 0)'
    ).run(code, app.aid, u.uid, redirect, granted.join(' '), Date.now())

    const to = new URL(redirect)
    to.searchParams.set('code', code)
    if (state) to.searchParams.set('state', state)
    res.writeHead(302, { Location: to.toString(), 'Cache-Control': 'no-store' })
    res.end()
    return
  }

  /* ---- OAuth：换令牌 ---- */
  if (p === 'oauth/token' && m === 'POST') {
    const b = await readJson(req)
    if (b.grant_type !== 'authorization_code') throw bad('只支持 authorization_code')

    const app = db.prepare('SELECT * FROM open_apps WHERE cid = ?').get(text(b.client_id, 64))
    if (!app || app.secret !== String(b.client_secret || '')) throw bad('client_id / secret 不对', 401)

    const row = db.prepare('SELECT * FROM open_codes WHERE code = ?').get(text(b.code, 128))
    if (!row || row.used || row.aid !== app.aid) throw bad('授权码无效', 400)
    if (Date.now() - row.at > 10 * 60 * 1000) throw bad('授权码已过期', 400)

    db.prepare('UPDATE open_codes SET used = 1 WHERE code = ?').run(row.code)

    const token = crypto.randomBytes(24).toString('hex')
    db.prepare('INSERT INTO open_tokens (token, aid, uid, scope, at) VALUES (?, ?, ?, ?, ?)').run(
      token,
      app.aid,
      row.uid,
      row.scope,
      Date.now()
    )
    return send(res, 200, { access_token: token, token_type: 'Bearer', scope: row.scope, uid: row.uid })
  }

  /* ---- 投递列表：我的投递，支持搜索 / 筛选 / 分页 ----
     q      关键词（应用名或简介）
     status pending / ok / rejected / offline
     mode   package / iframe（mode 不落库，按 kind 反推）
     page   从 1 开始；size 默认 10，最大 100 */
  if (p === 'submissions' && m === 'GET') {
    const u = need(req, url)
    const sp = url.searchParams
    const q = String(sp.get('q') || '')
      .trim()
      .slice(0, 60)
      .replace(/[%_]/g, ' ')
    const status = String(sp.get('status') || '').trim()
    const mode = String(sp.get('mode') || '').trim()
    const page = Math.max(1, Math.min(100000, Number(sp.get('page')) || 1))
    const size = Math.max(1, Math.min(100, Number(sp.get('size')) || 10))

    const where = ['uid = ?', "kind IN ('app', 'web')"]
    const args = [u.uid]

    if (q) {
      where.push('(title LIKE ? OR about LIKE ?)')
      args.push(`%${q}%`, `%${q}%`)
    }
    if (['pending', 'ok', 'rejected', 'offline'].includes(status)) {
      where.push('status = ?')
      args.push(status)
    }
    if (mode === 'iframe') where.push("kind = 'web'")
    if (mode === 'package') where.push("kind = 'app'")

    const clause = ' WHERE ' + where.join(' AND ')
    const total = db.prepare(`SELECT COUNT(*) AS n FROM works${clause}`).get(...args).n
    const rows = db
      .prepare(`SELECT * FROM works${clause} ORDER BY at DESC LIMIT ? OFFSET ?`)
      .all(...args, size, (page - 1) * size)

    return send(res, 200, { list: rows.map(pubSub), total, page, size })
  }

  /* ---- 新建投递 ---- */
  if (p === 'submissions' && m === 'POST') {
    const u = need(req, url)
    const b = await readJson(req, 40 * 1024 * 1024)
    const f = readSub(b)

    const wid = newWid()

    /* 图标：前端压过的 data URI，先试 CDN，失败落本地 */
    let icon = ''
    if (String(b.iconImage || '').startsWith('data:')) {
      icon = (await resolveImage({ image: b.iconImage }, `open${u.uid}`, `wicon-${wid}`)).url
    }

    /* 安装包：data URI 落盘（≤20MB，和主站投稿同一条路） */
    let file = ''
    let size = 0
    if (String(b.fileData || '').startsWith('data:')) {
      const saved = saveFile(b.fileData, `work${u.uid}`, String(b.fileName || ''))
      file = saved.url
      size = saved.size
    }

    if (!f.url && !file) throw bad(f.mode === 'iframe' ? '请填写在线地址' : '请上传完整包或填写下载地址')

    const at = Date.now()
    db.prepare(
      `INSERT INTO works (wid, uid, title, about, cover, url, kind, shots, file, size, fname, cat, tags, icon, version, verlog, status, at)
       VALUES (?, ?, ?, ?, '', ?, ?, '[]', ?, ?, ?, ?, '[]', ?, ?, ?, 'pending', ?)`
    ).run(
      wid,
      u.uid,
      f.title,
      f.about,
      f.url,
      f.kind,
      file,
      size,
      String(b.fileName || '').slice(0, 60),
      f.cat,
      icon,
      f.version,
      f.verlog,
      at
    )

    return send(res, 200, { submission: pubSub(ownSub(u.uid, wid)) })
  }

  /* ---- 单条投递：读 / 改后重新提审 / 撤回 ---- */
  const sm = /^submissions\/([A-Za-z0-9]+)$/.exec(p)
  if (sm) {
    const u = need(req, url)
    const wid = sm[1]
    const w = ownSub(u.uid, wid)

    if (m === 'GET') return send(res, 200, { submission: pubSub(w) })

    if (m === 'PATCH') {
      const b = await readJson(req, 40 * 1024 * 1024)
      const f = readSub(b)

      let icon = w.icon || ''
      if (String(b.iconImage || '').startsWith('data:')) {
        icon = (await resolveImage({ image: b.iconImage }, `open${u.uid}`, `wicon-${wid}`)).url
      }

      let file = w.file || ''
      let size = w.size || 0
      let fname = w.fname || ''
      if (String(b.fileData || '').startsWith('data:')) {
        const saved = saveFile(b.fileData, `work${u.uid}`, String(b.fileName || ''))
        file = saved.url
        size = saved.size
        fname = String(b.fileName || '').slice(0, 60)
      }

      if (!f.url && !file) throw bad(f.mode === 'iframe' ? '请填写在线地址' : '请上传完整包或填写下载地址')

      /* 改完一律回到待审：已上线的应用也一样，防止先过审再偷偷换包。
         驳回理由顺手清掉。 */
      db.prepare(
        `UPDATE works SET title = ?, about = ?, url = ?, kind = ?, cat = ?, icon = ?,
           version = ?, verlog = ?, file = ?, size = ?, fname = ?, status = 'pending',
           note = '', edited = 1, at = ? WHERE wid = ?`
      ).run(f.title, f.about, f.url, f.kind, f.cat, icon, f.version, f.verlog, file, size, fname, Date.now(), wid)

      return send(res, 200, { submission: pubSub(ownSub(u.uid, wid)) })
    }

    if (m === 'DELETE') {
      /* 删除是自己的记录，任何状态都允许 */
      db.prepare('DELETE FROM works WHERE wid = ?').run(wid)
      db.prepare('DELETE FROM versions WHERE wid = ?').run(wid)
      return send(res, 200, { ok: true })
    }
  }

  /* ---- 下架 / 重新上架 ----
     下架只是把 status 从 ok 改成 offline：主站列表按 status=ok 过滤，
     所以立刻看不见，但记录和审核结果都留着。 */
  const st = /^submissions\/([A-Za-z0-9]+)\/(offline|online)$/.exec(p)
  if (st && m === 'POST') {
    const u = need(req, url)
    const wid = st[1]
    const w = ownSub(u.uid, wid)

    if (st[2] === 'offline') {
      if (w.status !== 'ok') throw bad('只有已通过的应用才能下架')
      db.prepare("UPDATE works SET status = 'offline' WHERE wid = ?").run(wid)
    } else {
      if (w.status !== 'offline') throw bad('只有已下架的应用才能重新上架')
      db.prepare("UPDATE works SET status = 'ok' WHERE wid = ?").run(wid)
    }

    return send(res, 200, { submission: pubSub(ownSub(u.uid, wid)) })
  }

  throw bad('接口不存在', 404)
}

/* ===================== 静态前端（openvue/dist） ===================== */
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
}

function serveStatic(res, urlPath) {
  const full = path.resolve(DIST, '.' + urlPath)
  const file = full.startsWith(path.resolve(DIST) + path.sep) ? full : path.join(DIST, 'index.html')
  fs.readFile(file, (err, data) => {
    if (!err) {
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'
      })
      res.end(data)
      return
    }
    fs.readFile(path.join(DIST, 'index.html'), (e2, html) => {
      if (e2) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('openvue 还没构建：cd openvue && npm i && npm run build')
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(html)
    })
  })
}

/* ===================== 服务 ===================== */
/** 开发时开放平台前端在 5174，主站在 5173 —— 必须回显来源才允许带 cookie */
const DEV_ORIGINS = ['http://localhost:5174', 'http://127.0.0.1:5174', 'http://localhost:5173', 'http://127.0.0.1:5173']

function cors(req, res) {
  const origin = req.headers.origin || ''
  if (origin && DEV_ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization')
  res.setHeader('Access-Control-Max-Age', '86400')
}

export function createOpenServer() {
  return http.createServer(async (req, res) => {
    cors(req, res)

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)

    if (url.pathname.startsWith('/api/open')) {
      try {
        await route(req, res, url)
      } catch (e) {
        if (res.headersSent) return
        send(res, e.code || 500, { err: e.message || '服务器错误' })
        if (!e.code) console.error('[open]', e)
      }
      return
    }

    serveStatic(res, url.pathname)
  })
}

export function startOpenServer(port) {
  const s = createOpenServer()
  s.listen(port, () => console.log(`Open platform at http://localhost:${port}`))
  return s
}
