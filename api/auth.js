import crypto from 'crypto'
import { db, hashPass, makeSalt, newToken } from './db.js'
import {
  ok,
  bad,
  readJson,
  need,
  pubUser,
  pubSelf,
  tokenOf,
  setTokenCookie,
  clearTokenCookie
} from './util.js'
import { withCenterData } from './sso.js'

/* 用户名：2-20 位，字母数字下划线或中文 */
const NAME_RE = /^[A-Za-z0-9_\u4e00-\u9fa5]{2,20}$/

function sameHash(a, b) {
  const ba = Buffer.from(String(a), 'hex')
  const bb = Buffer.from(String(b), 'hex')
  return ba.length === bb.length && ba.length > 0 && crypto.timingSafeEqual(ba, bb)
}

function issue(uid) {
  const token = newToken()
  db.prepare('INSERT INTO tokens (token, uid, at) VALUES (?, ?, ?)').run(token, uid, Date.now())
  return token
}

function byUid(uid) {
  return db.prepare('SELECT * FROM users WHERE uid = ?').get(uid)
}

/** 注册 */
export async function register(req, res) {
  const b = await readJson(req)
  const name = String(b.name || '').trim()
  const pass = String(b.pass || '')

  if (!NAME_RE.test(name)) throw bad('用户名需 2-20 位，只能用字母、数字、下划线或中文')
  if (pass.length < 6) throw bad('密码至少 6 位')
  if (db.prepare('SELECT uid FROM users WHERE name = ?').get(name)) throw bad('这个用户名已经有人用了')

  const salt = makeSalt()
  const info = db
    .prepare('INSERT INTO users (name, salt, hash, nick, joined) VALUES (?, ?, ?, ?, ?)')
    .run(name, salt, hashPass(pass, salt), name, Date.now())

  const uid = Number(info.lastInsertRowid)
  const token = issue(uid)
  setTokenCookie(req, res, token)
  ok(res, { user: pubUser(byUid(uid)) })
}

/** 登录。用户名或昵称都行 */
export async function login(req, res) {
  const b = await readJson(req)
  const name = String(b.name || '').trim()
  const pass = String(b.pass || '')
  if (!name || !pass) throw bad('请填写用户名和密码')

  const u = db.prepare('SELECT * FROM users WHERE name = ? OR nick = ?').get(name, name)
  // 用户不存在和密码错误返回同一句话，别帮人探测账号
  if (!u || !sameHash(hashPass(pass, u.salt), u.hash)) throw bad('用户名或密码不对', 401)

  setTokenCookie(req, res, issue(u.uid))
  ok(res, { user: pubUser(u) })
}

/** 退出登录：把 cookie 里那个 token 从服务端删掉，并让浏览器丢掉 cookie */
export function logout(req, res, url) {
  const t = tokenOf(req, url)
  if (t) db.prepare('DELETE FROM tokens WHERE token = ?').run(t)
  clearTokenCookie(req, res)
  ok(res)
}

/** 当前登录用户 + 统计（顶栏头像、个人主页都用它）。
 *  顺手把用户中心的资料同步过来 —— 在那边改了昵称/头像，这边跟着变。 */
export async function me(req, res, url) {
  const u = await withCenterData(need(req, url))
  ok(res, { user: pubSelf(u), stats: statsOf(u.uid) })
}

export function statsOf(uid) {
  return {
    works: db.prepare('SELECT COUNT(*) AS n FROM works WHERE uid = ?').get(uid).n,
    following: db.prepare('SELECT COUNT(*) AS n FROM follows WHERE uid = ?').get(uid).n,
    followers: db.prepare('SELECT COUNT(*) AS n FROM follows WHERE tid = ?').get(uid).n,
    likes: db.prepare('SELECT COUNT(*) AS n FROM likes WHERE uid = ?').get(uid).n,
    favs: db.prepare('SELECT COUNT(*) AS n FROM favs WHERE uid = ?').get(uid).n
  }
}
