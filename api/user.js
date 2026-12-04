import { db } from './db.js'
import { ok, bad, readJson, need, userOf, pubUser, pubSelf, resolveImage, str } from './util.js'
import { statsOf } from './auth.js'
import { withCenterData } from './sso.js'

function byUid(uid) {
  return db.prepare('SELECT * FROM users WHERE uid = ?').get(uid)
}

/**
 * 个人主页数据。
 * - 带 uid：**不用登录也能看**（作品详情页要展示作者资料）
 * - 不带 uid：看自己的，需要登录
 * - 看自己时顺手把用户中心的资料同步过来
 */
export async function user(req, res, url) {
  const me = userOf(req, url)
  const uid = Number(str(url, 'uid')) || (me && me.uid) || 0
  if (!uid) throw bad('缺少 uid')

  let u = byUid(uid)
  if (!u) throw bad('没有这个用户', 404)

  const isMe = !!me && uid === me.uid
  if (isMe) u = await withCenterData(u)

  ok(res, {
    // 看自己才带邮箱（用户中心带回来的，不给别人看）
    user: isMe ? pubSelf(u) : pubUser(u),
    stats: statsOf(uid),
    isMe,
    // 我有没有关注他（看自己 / 未登录都是 false）
    followed: !!me && !isMe && !!db.prepare('SELECT 1 AS x FROM follows WHERE uid = ? AND tid = ?').get(me.uid, uid)
  })
}

/**
 * 保存个人资料：签名 / 主页正文 / 头图。
 * 绑了用户中心的账号，昵称由那边说了算 —— 传上来也直接丢掉，
 * 免得出现「这里改完，下次登录又被覆盖」的诡异现象。
 */
export async function save(req, res, url) {
  const me = need(req, url)
  const b = await readJson(req)

  const pick = (key, fallback, max) =>
    b[key] === undefined ? fallback : String(b[key] ?? '').trim().slice(0, max)

  const nick = me.sso ? me.nick : pick('nick', me.nick, 24)
  const sign = pick('sign', me.sign, 80)
  const intro = b.intro === undefined ? me.intro : String(b.intro).slice(0, 4000)
  const cover = pick('cover', me.cover, 300)

  if (!nick) throw bad('昵称不能为空')

  const introAt = intro === me.intro ? me.introAt : Date.now()

  db.prepare('UPDATE users SET nick = ?, sign = ?, intro = ?, cover = ?, introAt = ? WHERE uid = ?')
    .run(nick, sign, intro, cover, introAt, me.uid)

  ok(res, { user: pubSelf(byUid(me.uid)) })
}

/** 关注 / 取关（同一个接口来回切）。不能关注自己 */
export function follow(req, res, url) {
  const me = need(req, url)
  const tid = Number(str(url, 'uid')) || 0
  if (!tid) throw bad('缺少 uid')
  if (tid === me.uid) throw bad('不能关注自己')
  if (!byUid(tid)) throw bad('没有这个用户', 404)

  const has = db.prepare('SELECT 1 AS x FROM follows WHERE uid = ? AND tid = ?').get(me.uid, tid)
  if (has) {
    db.prepare('DELETE FROM follows WHERE uid = ? AND tid = ?').run(me.uid, tid)
  } else {
    db.prepare('INSERT INTO follows (uid, tid, at) VALUES (?, ?, ?)').run(me.uid, tid, Date.now())
  }

  ok(res, { followed: !has, stats: statsOf(me.uid), target: statsOf(tid) })
}

/**
 * 关注列表 / 粉丝列表。
 * type=following（默认）→ 我关注的人；type=followers → 关注我的人
 */
export function list(req, res, url) {
  const me = need(req, url)
  const uid = Number(str(url, 'uid')) || me.uid
  const mine = str(url, 'type', 'following') === 'following'

  const sql = mine
    ? `SELECT u.* FROM follows f JOIN users u ON u.uid = f.tid WHERE f.uid = ? ORDER BY f.at DESC LIMIT 300`
    : `SELECT u.* FROM follows f JOIN users u ON u.uid = f.uid WHERE f.tid = ? ORDER BY f.at DESC LIMIT 300`

  const rows = db.prepare(sql).all(uid)
  ok(res, { list: rows.map(pubUser), total: rows.length, type: mine ? 'following' : 'followers' })
}

/* 头像和头图逻辑一样：优先传到 CDN（前端直传或服务端兜底），拿不到才落本地，
   再把地址写回用户。区别是头像归用户中心管（绑了 SSO 的账号本地改不了），头图是本平台自己的。
   key 用 `${field}-${uid}`：同一个人始终同一槽位，重传即覆盖旧 CDN 记录。 */
function setImage(field) {
  return async (req, res, url) => {
    const me = need(req, url)
    if (field === 'avatar' && me.sso) throw bad('头像由用户中心管理，请到用户中心修改', 403)

    const b = await readJson(req)
    const r = await resolveImage(b, `${field}${me.uid}`, `${field}-${me.uid}`)
    db.prepare(`UPDATE users SET ${field} = ? WHERE uid = ?`).run(r.url, me.uid)
    ok(res, { [field]: r.url, user: pubSelf(byUid(me.uid)) })
  }
}

export const avatar = setImage('avatar')
export const cover = setImage('cover')
