import { db } from './db.js'
import { ok, fail, bad, readJson, pubWork, num, str } from './util.js'
import { push } from './misc.js'
import { removeWork } from './work.js'
import { cfg } from './sso.js'

/**
 * 管理员面板的接口。
 *
 * 跑在独立端口（默认 8899，见 admin.js / config.json 的 adminPort），
 * 按需求「独立端口开放、无需密码」，这里不做任何鉴权。
 * 所以：这个端口只在本机用，别往公网暴露。
 */

const STATUS = ['pending', 'ok', 'rejected']

/** 作品要连作者的用户名一起拿出来（pubWork 只带昵称） */
const ADMIN_WORK_SQL = `
  SELECT w.*, u.nick AS nick, u.name AS uname, u.avatar AS avatar
  FROM works w LEFT JOIN users u ON u.uid = w.uid`

function oneWork(wid) {
  return db.prepare(`${ADMIN_WORK_SQL} WHERE w.wid = ?`).get(wid)
}

/** 转成前端要的样子：pubWork + 用户名 */
function adminWork(w) {
  return { ...pubWork(w), uname: w.uname || '' }
}

/** LIKE 的通配符要转义，用户搜进来的 % _ \ 都得当普通字符 */
function likeOf(q) {
  return `%${String(q).replace(/[%_\\]/g, (c) => '\\' + c)}%`
}

/**
 * 收集要操作的 wid：单个走 wid，批量走 wids[]。
 * 去重 + 去空，免得前端重复勾选时重复处理。
 */
function widList(b) {
  const raw = Array.isArray(b.wids) ? b.wids : b.wid ? [b.wid] : []
  return [...new Set(raw.map((w) => String(w || '').trim()).filter(Boolean))]
}

/**
 * 把一整批写操作塞进一个事务。
 * 不包的话每条 DELETE / INSERT 都是一次独立提交（各自 fsync），
 * 批量删 30 多件作品要 200+ 次同步，实测能到 1~2 秒、肉眼可见地卡。
 */
function inTx(fn) {
  db.exec('BEGIN')
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  } catch (e) {
    try {
      db.exec('ROLLBACK')
    } catch {}
    throw e
  }
}

/* ===================== 概览 ===================== */

export function stats(req, res) {
  const n = (sql) => db.prepare(sql).get().n
  ok(res, {
    // 接口版本。前端会拿它比对：对不上就说明 node 进程还是旧代码，页面直接提示重启。
    // 改了管理端接口的形状就 +1，别忘了同步 admin/index.html 里的 REV。
    rev: 4,
    works: n('SELECT COUNT(*) AS n FROM works'),
    pending: n(`SELECT COUNT(*) AS n FROM works WHERE status = 'pending'`),
    rejected: n(`SELECT COUNT(*) AS n FROM works WHERE status = 'rejected'`),
    users: n('SELECT COUNT(*) AS n FROM users'),
    cmts: n('SELECT COUNT(*) AS n FROM cmts'),
    msgs: n('SELECT COUNT(*) AS n FROM msgs'),
    reports: n('SELECT COUNT(*) AS n FROM reports WHERE read = 0'),
    // 前台端口，页面上「去前台看看」那个链接要用
    sitePort: Number(cfg.port) || 8897
  })
}

/* ===================== 1. 作品发布审核 ===================== */

/** 作品列表。status = pending（默认）/ ok / rejected / all */
export function works(req, res, url) {
  const status = str(url, 'status', 'pending')
  const q = str(url, 'q')
  const cat = str(url, 'cat')
  const page = num(url, 'page', 1, 1, 100000)
  const size = num(url, 'size', 20, 1, 100)

  const where = []
  const args = []

  if (STATUS.includes(status)) {
    where.push('w.status = ?')
    args.push(status)
  }
  if (q) {
    where.push(`w.title LIKE ? ESCAPE '\\'`)
    args.push(likeOf(q))
  }
  if (cat && cat !== 'all') {
    where.push('w.cat = ?')
    args.push(cat)
  }

  const clause = where.length ? ` WHERE ${where.join(' AND ')}` : ''
  const total = db.prepare(`SELECT COUNT(*) AS n FROM works w${clause}`).get(...args).n
  const rows = db
    .prepare(`${ADMIN_WORK_SQL}${clause} ORDER BY w.at DESC LIMIT ? OFFSET ?`)
    .all(...args, size, (page - 1) * size)

  ok(res, {
    list: rows.map(adminWork),
    total,
    page,
    size,
    pages: Math.max(1, Math.ceil(total / size)),
    // 顶部那几个数字，省得页面再请求一次
    counts: {
      pending: db.prepare(`SELECT COUNT(*) AS n FROM works WHERE status = 'pending'`).get().n,
      ok: db.prepare(`SELECT COUNT(*) AS n FROM works WHERE status = 'ok'`).get().n,
      rejected: db.prepare(`SELECT COUNT(*) AS n FROM works WHERE status = 'rejected'`).get().n,
      all: db.prepare('SELECT COUNT(*) AS n FROM works').get().n
    }
  })
}

/**
 * 通过 / 驳回。支持单条（wid）和批量（wids[]）。
 * 驳回可以带理由，理由会写进 note，并通过收件箱告诉作者 —— 不然作者只能干等。
 */
export async function audit(req, res) {
  const b = await readJson(req)
  const status = String(b.status || '')
  if (!STATUS.includes(status)) throw bad('状态只能是 pending / ok / rejected')

  const wids = widList(b)
  if (!wids.length) throw bad('没有选中作品')

  const note = status === 'rejected' ? String(b.note || '').trim().slice(0, 300) : ''

  const done = inTx(() => {
    const out = []
    for (const wid of wids) {
      const w = oneWork(wid)
      if (!w) continue
      db.prepare('UPDATE works SET status = ?, note = ? WHERE wid = ?').run(status, note, wid)

      // 顺手给作者塞一条站内通知
      if (status === 'ok') {
        push(w.uid, {
          type: 'system',
          prefix: '作品审核',
          action: '你的作品已通过审核：',
          target: `《${w.title}》`
        })
      } else if (status === 'rejected') {
        push(w.uid, {
          type: 'system',
          prefix: '作品审核',
          action: note ? `你的作品未通过审核（${note}）：` : '你的作品未通过审核：',
          target: `《${w.title}》`
        })
      }
      out.push(wid)
    }
    return out
  })

  if (!done.length) throw bad('选中的作品都不存在', 404)
  ok(res, { updated: done.length, wids: done, status, note })
}

/* ===================== 2. 作品删除管理 ===================== */

/** 管理员删作品。支持单条（wid）和批量（wids[]）。清理逻辑和作者自删共用 work.js 的 removeWork */
export async function del(req, res) {
  const b = await readJson(req)
  const wids = widList(b)
  if (!wids.length) throw bad('没有选中作品')

  const items = inTx(() => {
    const out = []
    for (const wid of wids) {
      const w = oneWork(wid)
      if (!w) continue
      removeWork(wid)
      push(w.uid, {
        type: 'system',
        prefix: '作品管理',
        action: '你的作品已被管理员删除：',
        target: `《${w.title}》`
      })
      out.push({ wid, title: w.title, uid: w.uid })
    }
    return out
  })

  if (!items.length) throw bad('选中的作品都不存在', 404)
  ok(res, { deleted: items.length, items })
}

/* ===================== 3. 用户管理 ===================== */

/** 用户列表：带上作品数 / 粉丝数这些，好判断这人是谁、删掉会影响什么 */
export function users(req, res, url) {
  const q = str(url, 'q')
  const page = num(url, 'page', 1, 1, 100000)
  const size = num(url, 'size', 20, 1, 200)

  const clause = q ? ` WHERE u.name LIKE ? ESCAPE '\\' OR u.nick LIKE ? ESCAPE '\\'` : ''
  const args = q ? [likeOf(q), likeOf(q)] : []

  const total = db.prepare(`SELECT COUNT(*) AS n FROM users u${clause}`).get(...args).n
  const rows = db
    .prepare(
      `SELECT u.uid, u.name, u.nick, u.avatar, u.mail, u.joined, u.sso,
              (SELECT COUNT(*) FROM works   w WHERE w.uid = u.uid) AS works,
              (SELECT COUNT(*) FROM follows f WHERE f.uid = u.uid) AS following,
              (SELECT COUNT(*) FROM follows f WHERE f.tid = u.uid) AS followers,
              (SELECT COUNT(*) FROM cmts    c WHERE c.uid = u.uid) AS cmts,
              (SELECT COUNT(*) FROM msgs    m WHERE m.uid = u.uid) AS msgs
       FROM users u${clause} ORDER BY u.uid LIMIT ? OFFSET ?`
    )
    .all(...args, size, (page - 1) * size)

  ok(res, {
    list: rows.map((u) => ({
      uid: u.uid,
      name: u.name,
      nick: u.nick || u.name,
      avatar: u.avatar || '',
      mail: u.mail || '',
      joined: u.joined,
      sso: !!u.sso,
      works: u.works,
      following: u.following,
      followers: u.followers,
      cmts: u.cmts,
      msgs: u.msgs
    })),
    total,
    page,
    size,
    pages: Math.max(1, Math.ceil(total / size))
  })
}

/**
 * 抹掉一个用户：账号、会话、他发的作品、他的点赞/收藏/评论/关注、收件箱，
 * 以及他触发的那些通知。全程在一个事务里，中途出错就整体回滚。
 *
 * 注意两个「计数回填」：删别人的点赞/收藏/评论时，要把对方作品上的
 * likes / favs / cmts 减回去，否则那些数字会永远虚高。
 */
export function purgeUser(uid) {
  // 1. 他自己的作品：连带别人给它的点赞/收藏/评论一起清（复用前台那份逻辑）
  for (const r of db.prepare('SELECT wid FROM works WHERE uid = ?').all(uid)) removeWork(r.wid)

  // 2. 他给别人作品点的赞 / 收的藏 —— 删行的同时把作品的计数减回去
  for (const r of db.prepare('SELECT wid FROM likes WHERE uid = ?').all(uid)) {
    db.prepare('UPDATE works SET likes = MAX(0, likes - 1) WHERE wid = ?').run(r.wid)
  }
  db.prepare('DELETE FROM likes WHERE uid = ?').run(uid)

  for (const r of db.prepare('SELECT wid FROM favs WHERE uid = ?').all(uid)) {
    db.prepare('UPDATE works SET favs = MAX(0, favs - 1) WHERE wid = ?').run(r.wid)
  }
  db.prepare('DELETE FROM favs WHERE uid = ?').run(uid)

  // 3. 他给评论点的赞 → 评论的赞数减回去
  for (const r of db.prepare('SELECT cid FROM clikes WHERE uid = ?').all(uid)) {
    db.prepare('UPDATE cmts SET likes = MAX(0, likes - 1) WHERE cid = ?').run(r.cid)
  }
  db.prepare('DELETE FROM clikes WHERE uid = ?').run(uid)

  // 4. 他发的评论：先减对方作品的评论数，再删评论；
  //    别人给这些评论点的赞也要先清（clikes 靠 cid 关联，评论没了就成孤儿）
  for (const r of db.prepare('SELECT wid FROM cmts WHERE uid = ?').all(uid)) {
    db.prepare('UPDATE works SET cmts = MAX(0, cmts - 1) WHERE wid = ?').run(r.wid)
  }
  db.prepare('DELETE FROM clikes WHERE cid IN (SELECT cid FROM cmts WHERE uid = ?)').run(uid)
  db.prepare('DELETE FROM cmts WHERE uid = ?').run(uid)

  // 5. 关注关系：两个方向都要断（他关注的、关注他的）
  db.prepare('DELETE FROM follows WHERE uid = ? OR tid = ?').run(uid, uid)

  // 6. 收件箱，以及「他触发的」通知 —— actor 指向一个不存在的用户时，
  //    前台消息页那条会渲染成没有主语的半句话，所以一并清掉
  db.prepare('DELETE FROM msgs WHERE uid = ? OR actor = ?').run(uid, uid)

  // 7. 下载记录 / 会话
  db.prepare('DELETE FROM downs WHERE uid = ?').run(uid)
  db.prepare('DELETE FROM tokens WHERE uid = ?').run(uid)

  // 8. 账号本身
  db.prepare('DELETE FROM users WHERE uid = ?').run(uid)
}

/** 删除用户（单个 uid / 批量 uids[]），连人带内容一起抹掉，不可恢复 */
export async function userDel(req, res) {
  const b = await readJson(req)
  const raw = Array.isArray(b.uids) ? b.uids : b.uid ? [b.uid] : []
  const want = [...new Set(raw.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))]
  if (!want.length) throw bad('没有选中用户')

  const exists = db.prepare('SELECT uid FROM users WHERE uid = ?')
  const uids = want.filter((uid) => exists.get(uid))
  if (!uids.length) throw bad('选中的用户都不存在', 404)

  // 防手滑：全选 + 删除 就会把整个站清空，这里拦住
  const total = db.prepare('SELECT COUNT(*) AS n FROM users').get().n
  if (uids.length >= total) throw bad(`还剩 ${total} 个用户，至少要留一个，不能全删光`, 400)

  const items = inTx(() =>
    uids.map((uid) => {
      const u = db.prepare('SELECT uid, name, nick FROM users WHERE uid = ?').get(uid)
      purgeUser(uid)
      return { uid, name: u.name, nick: u.nick || u.name }
    })
  )

  ok(res, { deleted: items.length, items })
}

/* ===================== 4. 发布信息 ===================== */

/**
 * 发一条站内消息。
 * to = 'all' 全员，或 to = 'pick' + uids: [1, 2, 3] 指定人。
 * 字段对应收件箱里的渲染：「前缀 + 正文 + 附加」，和 MessagesView 的模板一致。
 */
export async function send(req, res) {
  const b = await readJson(req)
  const action = String(b.action || '').trim().slice(0, 300)
  if (!action) throw bad('正文不能为空')

  const type = String(b.type || 'system').trim().slice(0, 20) || 'system'
  const prefix = String(b.prefix || '').trim().slice(0, 40)
  const target = String(b.target || '').trim().slice(0, 80)

  let uids
  if (b.to === 'all') {
    uids = db.prepare('SELECT uid FROM users').all().map((r) => r.uid)
  } else {
    const raw = Array.isArray(b.uids) ? b.uids : [b.uids]
    const want = [...new Set(raw.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0))]
    if (!want.length) throw bad('没有选收件人')
    // 只发真实存在的账号，避免凭空造出收不到的消息
    const stmt = db.prepare('SELECT uid FROM users WHERE uid = ?')
    uids = want.filter((uid) => stmt.get(uid))
    if (!uids.length) throw bad('选中的用户都不存在')
  }

  if (!uids.length) throw bad('没有收件人')

  for (const uid of uids) push(uid, { type, prefix, action, target })
  ok(res, { sent: uids.length, type, prefix, action, target })
}

/* ===================== 5. 举报管理 ===================== */

/**
 * 举报列表。status = open（默认，未读/未处理）/ read / all。
 * 支持按作品标题搜索、分页。返回时连同作品标题/状态/形态、举报人昵称一起。
 */
export function reports(req, res, url) {
  const status = str(url, 'status', 'open')
  const q = str(url, 'q')
  const page = num(url, 'page', 1, 1, 100000)
  const size = num(url, 'size', 20, 1, 100)

  const where = []
  const args = []
  if (status === 'open' || status === 'read') {
    where.push('r.read = ?')
    args.push(status === 'read' ? 1 : 0)
  }
  if (q) {
    where.push('w.title LIKE ? ESCAPE ' + "'\\'")
    args.push(likeOf(q))
  }

  const clause = where.length ? ` WHERE ${where.join(' AND ')}` : ''
  const total = db
    .prepare(`SELECT COUNT(*) AS n FROM reports r LEFT JOIN works w ON w.wid = r.wid${clause}`)
    .get(...args).n
  const rows = db
    .prepare(
      `SELECT r.*, w.title AS wtitle, w.status AS wstatus, w.kind AS wkind, u.nick AS rn
       FROM reports r
       LEFT JOIN works w ON w.wid = r.wid
       LEFT JOIN users u ON u.uid = r.uid
       ${clause} ORDER BY r.at DESC LIMIT ? OFFSET ?`
    )
    .all(...args, size, (page - 1) * size)

  ok(res, {
    list: rows.map((r) => ({
      rid: r.rid,
      wid: r.wid,
      wtitle: r.wtitle || '（作品已删除）',
      wstatus: r.wstatus || '',
      wkind: r.wkind || 'web',
      reporter: r.rn || (r.uid ? '用户' + r.uid : '匿名'),
      reason: r.reason,
      detail: r.detail || '',
      read: !!r.read,
      at: r.at
    })),
    total,
    page,
    size,
    pages: Math.max(1, Math.ceil(total / size)),
    counts: {
      open: db.prepare('SELECT COUNT(*) AS n FROM reports WHERE read = 0').get().n,
      read: db.prepare('SELECT COUNT(*) AS n FROM reports WHERE read = 1').get().n,
      all: db.prepare('SELECT COUNT(*) AS n FROM reports').get().n
    }
  })
}

/** 收集要操作的 rid：单个 rid，或批量 rids[]。去重 + 去空。 */
function ridList(b) {
  const raw = Array.isArray(b.rids) ? b.rids : b.rid ? [b.rid] : []
  return [...new Set(raw.map((r) => Number(r)).filter((r) => Number.isInteger(r) && r > 0))]
}

/** 标记已读（清掉举报收件箱里的红点） */
export async function reportRead(req, res) {
  const b = await readJson(req)
  const rids = ridList(b)
  if (!rids.length) throw bad('没有选中举报')
  const stmt = db.prepare('UPDATE reports SET read = 1 WHERE rid = ?')
  inTx(() => {
    for (const rid of rids) stmt.run(rid)
  })
  ok(res, {
    updated: rids.length,
    open: db.prepare('SELECT COUNT(*) AS n FROM reports WHERE read = 0').get().n
  })
}

/** 删除举报（从收件箱里移除，不动作品本身） */
export async function reportDel(req, res) {
  const b = await readJson(req)
  const rids = ridList(b)
  if (!rids.length) throw bad('没有选中举报')
  const stmt = db.prepare('DELETE FROM reports WHERE rid = ?')
  inTx(() => {
    for (const rid of rids) stmt.run(rid)
  })
  ok(res, { deleted: rids.length })
}

/* ===================== 路由 ===================== */

const ROUTES = {
  stats,
  works,
  audit, //     POST 通过 / 驳回
  del, //       POST 删除作品
  users, //     GET  用户列表（带统计）
  'user/del': userDel, // POST 删除用户（连人带内容一起抹掉）
  send, //      POST 发布信息
  reports, //   GET  举报列表
  'report/read': reportRead, // POST 标记已读（清理举报收件箱）
  'report/del': reportDel //   POST 删除举报
}

export function isAdminApi(pathname) {
  return pathname === '/api' || pathname.startsWith('/api/')
}

/** 和管理端路由表同一套分发逻辑（错误统一转 JSON，不让它把服务搞崩） */
export async function handleAdmin(req, res, url) {
  const name = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '')
  const fn = ROUTES[name]

  if (!fn) {
    fail(res, 404, `没有这个管理接口：${name || '(空)'}`)
    return
  }
  if (req.method !== 'GET' && req.method !== 'POST') {
    fail(res, 405, `${name} 不支持 ${req.method}`)
    return
  }

  try {
    await fn(req, res, url)
  } catch (e) {
    if (res.writableEnded) return
    const code = e && e.code ? e.code : 500
    if (code >= 500) console.error(`[admin] ${name}`, e)
    fail(res, code, (e && e.message) || '服务器出错了')
  }
}
