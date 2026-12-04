import { db } from './db.js'
import { ok, bad, readJson, need, userOf, pubWork, pubUser, resolveImage, WORK_SQL, num, str } from './util.js'
import { sendCenterMsg } from './sso.js'

/* ===================== 消息 ===================== */

/**
 * 内部用：给某个用户塞一条消息。
 *
 * 写两处：
 *   1. 本地 msgs 表 —— 留个底，也是本站未读角标的数据源；
 *   2. 用户中心收件箱 —— 用户实际看消息的地方（前端消息入口就跳那边）。
 * 第 2 步是 fire-and-forget：推送失败绝不拖慢、更不能弄挂主流程。
 */
export function push(uid, { type, actor = 0, prefix = '', action = '', target = '' }) {
  db.prepare(
    `INSERT INTO msgs (uid, type, actor, prefix, action, target, unread, at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`
  ).run(uid, type, actor, prefix, action, target, Date.now())

  const row = db.prepare('SELECT sso FROM users WHERE uid = ?').get(uid)
  const uuid = row && row.sso
  if (uuid) {
    // 内容拼成一句人话：前缀用【】括起来，后面直接接正文和目标
    const text = `${prefix ? `【${prefix}】` : ''}${action}${target}`
    sendCenterMsg(uuid, text).catch(() => {})
  }
}

const MSG_SQL = `
  SELECT m.*, u.nick AS nick, u.avatar AS avatar, u.badge AS badge
  FROM msgs m LEFT JOIN users u ON u.uid = m.actor`

function msgWhere(url, uid) {
  const type = str(url, 'type', 'all')
  const where = ['m.uid = ?']
  const args = [uid]

  if (type === 'unread') {
    where.push('m.unread = 1')
  } else if (type && type !== 'all') {
    where.push('m.type = ?')
    args.push(type)
  }
  return { clause: ` WHERE ${where.join(' AND ')}`, args }
}

/** 消息列表：不带 type 就是全部；type=unread 只看未读 */
export function msg(req, res, url) {
  const me = need(req, url)
  const { clause, args } = msgWhere(url, me.uid)
  const page = num(url, 'page', 1, 1, 100000)
  const size = num(url, 'size', 50, 1, 200)

  const total = db.prepare(`SELECT COUNT(*) AS n FROM msgs m${clause}`).get(...args).n
  const rows = db
    .prepare(`${MSG_SQL}${clause} ORDER BY m.at DESC LIMIT ? OFFSET ?`)
    .all(...args, size, (page - 1) * size)

  ok(res, {
    list: rows.map((m) => ({
      mid: m.mid,
      type: m.type,
      prefix: m.prefix,
      action: m.action,
      target: m.target,
      unread: !!m.unread,
      at: m.at,
      actor: m.actor
        ? { uid: m.actor, nick: m.nick || '', avatar: m.avatar || '', badge: m.badge || '' }
        : null
    })),
    total,
    page,
    size,
    unread: db.prepare('SELECT COUNT(*) AS n FROM msgs WHERE uid = ? AND unread = 1').get(me.uid).n
  })
}

/** 未读数，给顶栏角标用 */
export function notice(req, res, url) {
  const me = need(req, url)
  ok(res, {
    unread: db.prepare('SELECT COUNT(*) AS n FROM msgs WHERE uid = ? AND unread = 1').get(me.uid).n
  })
}

/** 标记已读。带 mid 只标这一条；带 type 标这一类；都不带就是全部 */
export async function read(req, res, url) {
  const me = need(req, url)
  const b = await readJson(req)
  const type = String(b.type || 'all')
  const mid = Number(b.mid) || 0

  if (mid) {
    db.prepare('UPDATE msgs SET unread = 0 WHERE mid = ? AND uid = ?').run(mid, me.uid)
  } else if (type && type !== 'all') {
    db.prepare('UPDATE msgs SET unread = 0 WHERE uid = ? AND type = ?').run(me.uid, type)
  } else {
    db.prepare('UPDATE msgs SET unread = 0 WHERE uid = ?').run(me.uid)
  }

  ok(res, {
    unread: db.prepare('SELECT COUNT(*) AS n FROM msgs WHERE uid = ? AND unread = 1').get(me.uid).n
  })
}

/** 删除消息：带 mid 删一条，只带 type 就清掉那一类 */
export function msgDel(req, res, url) {
  const me = need(req, url)
  const mid = Number(str(url, 'mid')) || 0

  if (mid) {
    db.prepare('DELETE FROM msgs WHERE mid = ? AND uid = ?').run(mid, me.uid)
  } else {
    const { clause, args } = msgWhere(url, me.uid)
    // 用同样的筛选条件删，所以先把 id 捞出来再删
    const ids = db.prepare(`SELECT m.mid FROM msgs m${clause}`).all(...args).map((r) => r.mid)
    if (ids.length) {
      const stmt = db.prepare('DELETE FROM msgs WHERE mid = ?')
      for (const id of ids) stmt.run(id)
    }
  }

  ok(res, {
    total: db.prepare('SELECT COUNT(*) AS n FROM msgs WHERE uid = ?').get(me.uid).n,
    unread: db.prepare('SELECT COUNT(*) AS n FROM msgs WHERE uid = ? AND unread = 1').get(me.uid).n
  })
}

/* ===================== 搜索 ===================== */

/** 搜作品和用户。type 可选 work / user，不传就两边都搜。
 *  kind 可选 web / app / js —— 搜索页按「作品 / 程序 / 市场资源」分 tab 时用，
 *  不传就是全部形态混在一起（老调用方行为不变）。 */
export function search(req, res, url) {
  // 搜索是公开信息（用户名 / 作品标题 / uid），不强制登录，
  // 这样未登录逛发现页也能搜到用户；me 仅用于回填当前 uid。
  const me = userOf(req, url)
  const q = str(url, 'q')
  const type = str(url, 'type', 'all')
  const page = num(url, 'page', 1, 1, 10000)
  const size = num(url, 'size', 24, 1, 60)
  const kindParam = str(url, 'kind')
  const kind = ['web', 'app', 'js'].includes(kindParam) ? kindParam : ''

  if (!q) throw bad('请输入搜索关键词')
  const like = `%${q.replace(/[%_]/g, (c) => '\\' + c)}%`

  const out = { q, kind, works: [], users: [], total: 0 }

  if (type === 'all' || type === 'work') {
    const cap = type === 'all' ? 10 : size
    // 只出过审的；带 kind 时再按形态收窄
    const where = [`w.status = 'ok'`, `w.title LIKE ? ESCAPE '\\'`]
    const args = [like]
    if (kind) {
      where.push('w.kind = ?')
      args.push(kind)
    }
    const clause = where.join(' AND ')
    const total = db.prepare(`SELECT COUNT(*) AS n FROM works w WHERE ${clause}`).get(...args).n
    const rows = db
      .prepare(
        `${WORK_SQL} WHERE ${clause} ORDER BY w.views DESC, w.at DESC LIMIT ? OFFSET ?`
      )
      .all(...args, cap, type === 'all' ? 0 : (page - 1) * cap)
    out.works = rows.map(pubWork)
    out.workTotal = total
    out.total += total
  }

  if (type === 'all' || type === 'user') {
    const cap = type === 'all' ? 5 : size
    const offset = type === 'all' ? 0 : (page - 1) * cap
    // 关键词：昵称 / 登录名模糊匹配；纯数字时额外按 uid 精确匹配（用户 uuid）
    const clauses = [`nick LIKE ? ESCAPE '\\'`, `name LIKE ? ESCAPE '\\'`]
    const uargs = [like, like]
    if (/^\d+$/.test(q)) {
      clauses.push('uid = ?')
      uargs.push(Number(q))
    }
    const userWhere = clauses.join(' OR ')
    const total = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE ${userWhere}`).get(...uargs).n
    const rows = db
      .prepare(`SELECT * FROM users WHERE ${userWhere} ORDER BY uid LIMIT ? OFFSET ?`)
      .all(...uargs, cap, offset)
    out.users = rows.map(pubUser)
    out.userTotal = total
    out.total += total
  }

  out.me = me ? me.uid : 0
  ok(res, out)
}

/* ===================== 下载记录 ===================== */

export function down(req, res, url) {
  const me = need(req, url)
  const kind = str(url, 'kind')
  const where = ['uid = ?']
  const args = [me.uid]
  if (kind && kind !== 'all') {
    where.push('kind = ?')
    args.push(kind)
  }

  const rows = db
    .prepare(`SELECT * FROM downs WHERE ${where.join(' AND ')} ORDER BY at DESC LIMIT 500`)
    .all(...args)

  ok(res, {
    list: rows.map((d) => ({
      did: d.did,
      name: d.name,
      kind: d.kind,
      state: d.state,
      size: d.size,
      at: d.at
    })),
    total: rows.length
  })
}

/** 新增一条下载记录（开始下载时调） */
export async function addDown(req, res, url) {
  const me = need(req, url)
  const b = await readJson(req)
  const name = String(b.name || '').trim().slice(0, 200)
  if (!name) throw bad('文件名不能为空')

  const info = db
    .prepare('INSERT INTO downs (uid, name, kind, state, size, at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(me.uid, name, String(b.kind || 'other').slice(0, 20), String(b.state || 'done').slice(0, 20), Number(b.size) || 0, Date.now())

  ok(res, { did: Number(info.lastInsertRowid) })
}

/** 重试：把状态改回进行中再改完（这里直接标成已完成） */
export function retry(req, res, url) {
  const me = need(req, url)
  const did = Number(str(url, 'did')) || 0
  const info = db
    .prepare(`UPDATE downs SET state = 'done' WHERE did = ? AND uid = ?`)
    .run(did, me.uid)
  if (!info.changes) throw bad('没有这条下载记录', 404)
  ok(res, { did, state: 'done' })
}

/** 删除记录：带 did 删一条，不带就清空 */
export function downDel(req, res, url) {
  const me = need(req, url)
  const did = Number(str(url, 'did')) || 0

  if (did) {
    db.prepare('DELETE FROM downs WHERE did = ? AND uid = ?').run(did, me.uid)
  } else {
    const kind = str(url, 'kind')
    if (kind && kind !== 'all') {
      db.prepare('DELETE FROM downs WHERE uid = ? AND kind = ?').run(me.uid, kind)
    } else {
      db.prepare('DELETE FROM downs WHERE uid = ?').run(me.uid)
    }
  }

  ok(res, { total: db.prepare('SELECT COUNT(*) AS n FROM downs WHERE uid = ?').get(me.uid).n })
}

/* ===================== 图片上传 =====================
   通用图片上传：优先走 CDN（前端直传，或服务端兜底），拿不到才落本地。
   返回 { url: '/files/...' }；前端把这个地址再传给投稿 / 资料保存接口。
   key 是稳定的槽位标识（如 wcover-<wid>），同一槽位重传即覆盖旧 CDN 记录。 */
export async function upload(req, res, url) {
  const me = need(req, url)
  const b = await readJson(req)
  const prefix = String((b && b.prefix) || `up${me.uid}`).slice(0, 40)
  const key = String((b && b.key) || '').slice(0, 64)
  const r = await resolveImage(b, prefix, key)
  ok(res, { url: r.url, cdn: r.cdn })
}
