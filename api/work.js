import { db, newWid } from './db.js'
import {
  ok,
  bad,
  readBody,
  readJson,
  need,
  userOf,
  pubWork,
  resolveImage,
  saveFile,
  saveMarketFile,
  MARKET_MAX,
  WORK_SQL,
  num,
  str
} from './util.js'

/** 分类 key，和前端 LibraryView 的 CATS 对应 */
const CATS = ['game', 'anim', 'story', 'music', 'draw', 'math', 'science', 'other']

/** 作品形态：
 *  web = 网页作品（详情页内嵌 iframe）
 *  app = 程序（应用商店排版）
 *  js  = 市场脚本（只下载，不内嵌；表单也简单得多） */
const KINDS = ['web', 'app', 'js']

const SORTS = {
  new: 'w.at DESC',
  old: 'w.at ASC',
  hot: 'w.views DESC, w.at DESC',
  like: 'w.likes DESC, w.at DESC'
}

function one(wid) {
  return db.prepare(`${WORK_SQL} WHERE w.wid = ?`).get(wid)
}

/**
 * 取一件「当前访问者有权碰」的作品，和详情页 `work()` 一个口径：
 * 没过审（pending / rejected）的只有作者本人能操作。
 *
 * ⚠️ 互动类接口以前只判 `if (!one(wid))`（存在性），漏了状态 ——
 * 结果只要知道 wid（管理端是不鉴权的，wid 很容易流出去），
 * 路人就能给还没过审的作品点赞、收藏、评论、刷浏览量，
 * 评论还会给作者推一条站内通知；详情页明明对他 404。
 * 统一走这里，报错也用详情页那句，别让人探测出作品是否存在。
 */
function visible(wid, me) {
  const w = one(wid)
  if (!w) throw bad('作品不存在或已删除', 404)
  if (w.status !== 'ok' && !(me && me.uid === w.uid)) throw bad('作品不存在或已删除', 404)
  return w
}

function flags(uid, wid) {
  if (!uid) return { liked: false, faved: false }
  return {
    liked: !!db.prepare('SELECT 1 AS x FROM likes WHERE uid = ? AND wid = ?').get(uid, wid),
    faved: !!db.prepare('SELECT 1 AS x FROM favs WHERE uid = ? AND wid = ?').get(uid, wid)
  }
}

/**
 * 作品。
 * 带 wid 参数 → 返回单条（wid 组件就靠它）
 * 不带 → 返回列表，支持 cat / uid / sort / page / size / fav / kind 过滤
 * （kind = web | app | js，个人主页和搜索页按它分 tab；不传走 mkt 老口径）
 */
export function work(req, res, url) {
  const wid = str(url, 'wid')
  const me = userOf(req, url)

  if (wid) {
    const w = one(wid)
    if (!w) throw bad('作品不存在或已删除', 404)
    // 没过审的作品只有作者本人看得到（作者要能看到自己投的东西去哪了）
    const mine = !!me && me.uid === w.uid
    if (w.status !== 'ok' && !mine) throw bad('作品不存在或已删除', 404)
    ok(res, { ...pubWork(w), ...flags(me && me.uid, wid) })
    return
  }

  const cat = str(url, 'cat')
  const q = str(url, 'q')
  const uid = Number(str(url, 'uid')) || 0
  const onlyFav = str(url, 'fav') === '1'
  // mkt=1 是市场（只出脚本）；默认是内容库（把市场脚本排除掉，两边互不串场）
  const mkt = str(url, 'mkt') === '1'
  // kind 显式指定时以它为准：web=作品 / app=程序 / js=市场脚本。
  // 个人主页、搜索页按这三种形态分 tab，全靠这个参数。
  // 不传就退回老口径（mkt=1 只出 js，否则出 web+app），老调用方不用改。
  const kindParam = str(url, 'kind')
  const kind = KINDS.includes(kindParam) ? kindParam : ''
  const sort = SORTS[str(url, 'sort', 'new')] ? str(url, 'sort', 'new') : 'new'
  const page = num(url, 'page', 1, 1, 100000)
  const size = num(url, 'size', 24, 1, 60)

  const where = []
  const args = []

  // 市场 / 内容库互斥；显式给了 kind 就精确匹配那一种
  if (kind) {
    where.push('w.kind = ?')
    args.push(kind)
  } else {
    where.push(mkt ? `w.kind = 'js'` : `w.kind <> 'js'`)
  }

  // 前台只出已过审的；唯独「自己看自己的主页」时把自己的待审 / 驳回作品也带出来
  if (!(uid && me && me.uid === uid)) where.push(`w.status = 'ok'`)

  if (cat && cat !== 'all') {
    where.push('w.cat = ?')
    args.push(cat)
  }
  if (q) {
    // % 和 _ 是 LIKE 的通配符，用户输进来的要转义
    where.push(`w.title LIKE ? ESCAPE '\\'`)
    args.push(`%${q.replace(/[%_\\]/g, (c) => '\\' + c)}%`)
  }
  if (uid) {
    where.push('w.uid = ?')
    args.push(uid)
  }
  if (onlyFav) {
    const self = need(req, url)
    where.push('EXISTS (SELECT 1 FROM favs f WHERE f.wid = w.wid AND f.uid = ?)')
    args.push(self.uid)
  }

  const clause = where.length ? ` WHERE ${where.join(' AND ')}` : ''
  const total = db.prepare(`SELECT COUNT(*) AS n FROM works w${clause}`).get(...args).n
  const rows = db
    .prepare(`${WORK_SQL}${clause} ORDER BY ${SORTS[sort]} LIMIT ? OFFSET ?`)
    .all(...args, size, (page - 1) * size)

  ok(res, {
    list: rows.map(pubWork),
    total,
    page,
    size,
    pages: Math.max(1, Math.ceil(total / size))
  })
}

/**
 * 程序作品的版本历史。返回被后续更新顶掉的旧版本（最新的在前）。
 * 口径和详情页一致：未过审的作品只有作者本人看得到，路人一律 404。
 */
export function versions(req, res, url) {
  const wid = str(url, 'wid')
  if (!wid) throw bad('缺少 wid')
  visible(wid, userOf(req, url))

  const rows = db
    .prepare('SELECT vid, version, url, note, at FROM versions WHERE wid = ? ORDER BY at DESC, vid DESC')
    .all(wid)

  ok(res, {
    list: rows.map((r) => ({ vid: r.vid, version: r.version, url: r.url, note: r.note, at: r.at })),
    total: rows.length
  })
}

/**
 * 投稿表单的字段校验。新建和编辑共用，免得两处规则跑偏。
 * 关键点：地址必须是 http(s)。kind=web 时它直接进 iframe 的 src；
 * kind=app 时只是下载链接，详情页不内嵌，文案跟着类型走。
 */
function readForm(b) {
  const title = String(b.title || '').trim().slice(0, 120)
  if (!title) throw bad('标题不能为空')

  const kind = KINDS.includes(b.kind) ? b.kind : 'web'

  // 标签：三种形态共用一套校验。市场脚本以前被写死成 []，
  // 结果扩展投稿带过来的「扩展 / Scratch / CUE」标签全被丢掉 —— 这里提到前面来。
  const tags = Array.isArray(b.tags)
    ? b.tags
        .slice(0, 8)
        .map((t) => ({
          name: String((t && t.name) || '').slice(0, 20),
          color: String((t && t.color) || '').slice(0, 20)
        }))
        .filter((t) => t.name)
    : []

  // 市场脚本：表单只有 标题 + 简介 + （下载地址 或 上传的脚本文件）。
  // 分类 / 封面 / 截图 / 版本号这些一概不参与，省得前端还得多填。
  if (kind === 'js') {
    const about = String(b.about || '').trim().slice(0, 4000)
    if (!about) throw bad('请填写简介')
    const url = String(b.url || '').trim().slice(0, 500)
    if (url && !/^https?:\/\//i.test(url)) throw bad('下载地址要以 http:// 或 https:// 开头')
    return { title, url, kind, about, cat: 'other', shots: [], tags, version: '', verlog: '' }
  }

  const what = kind === 'app' ? '下载地址' : '作品地址'

  const url = String(b.url || '').trim().slice(0, 500)
  if (url && !/^https?:\/\//i.test(url)) throw bad(`${what}要以 http:// 或 https:// 开头`)

  const about = String(b.about || '').trim().slice(0, 4000)
  const cat = CATS.includes(b.cat) ? b.cat : 'other'

  // 截图只收地址（app 排版里的「屏幕截图」）
  const shots = Array.isArray(b.shots)
    ? b.shots.map((s) => String(s || '').trim().slice(0, 500)).filter(Boolean).slice(0, 8)
    : []

  // 版本号 + 更新内容（程序作品的「更新历史」用；网页作品填了也不展示）
  const version = String(b.version || '').trim().slice(0, 40)
  const verlog = String(b.verlog || '').trim().slice(0, 4000)

  return { title, url, kind, about, cat, shots, tags, version, verlog }
}

/** 落一条版本历史（版本号 + 当时的下载地址 + 更新内容 + 时间）。
 *  完全相同的记录只留一条：首次发布会先落一条当前版本，之后第一次更新
 *  又会把「上一版」归档进来 —— 不去重就会出现两条一模一样的历史。 */
function pushVersion(wid, version, url, note, at) {
  const v = version || ''
  const u = url || ''
  const n = note || ''
  const dup = db
    .prepare('SELECT vid FROM versions WHERE wid = ? AND version = ? AND url = ? AND note = ?')
    .get(wid, v, u, n)
  if (dup) return
  db.prepare('INSERT INTO versions (wid, version, url, note, at) VALUES (?, ?, ?, ?, ?)').run(
    wid,
    v,
    u,
    n,
    at || Date.now()
  )
}

/** 市场脚本上传：原始字节直接进 body（不走 base64，10MB 文件不用膨胀成 13MB）。
 *  文件名放查询串 ?name=user.js，只认 user.js / cue.js。 */
export async function mktFile(req, res, url) {
  need(req, url)
  const name = str(url, 'name')
  const buf = await readBody(req, MARKET_MAX + 64 * 1024)
  ok(res, saveMarketFile(buf, name))
}

/** 只接受本站市场/上传目录下的地址，别让人把任意 URL 塞进 file 字段 */
function marketFileUrl(v) {
  const s = String(v || '').trim().slice(0, 300)
  if (!s) return ''
  if (!/^\/(market|files)\//.test(s)) throw bad('上传文件地址不合法')
  return s
}

/** 新建 / 投稿作品。封面可以带 data URI 过来，也可以只给地址 */
export async function create(req, res, url) {
  const me = need(req, url)
  const b = await readJson(req)
  const f = readForm(b)

  const wid = newWid()

  // 封面：前端正常会先直传 CDN、这里只收到 /files 地址（b.cover）；老客户端仍可能
  // 直接塞 data URI（b.coverImage），那样也先由服务端试一次 CDN，失败才落本地。
  // ckey 固定用 wcover-<wid>，同一作品重传即覆盖旧记录。
  let cover = String(b.cover || '').slice(0, 300)
  if (String(b.coverImage || '').startsWith('data:')) {
    cover = (await resolveImage({ image: b.coverImage }, `cover${me.uid}`, `wcover-${wid}`)).url
  }

  // 应用商店头图（程序详情页左上角大图标），和列表封面分开存
  let icon = String(b.icon || '').slice(0, 300)
  if (String(b.iconImage || '').startsWith('data:')) {
    icon = (await resolveImage({ image: b.iconImage }, `icon${me.uid}`, `wicon-${wid}`)).url
  }

  // 文件：
  //  - 市场脚本（kind=js）：前端先把脚本传到 /api/mkt/file，这里只收 /market/xxx 地址
  //  - 老路子：直接把文件本体以 data URI 塞进来
  let file = ''
  let size = 0
  let fname = ''
  if (f.kind === 'js') {
    file = marketFileUrl(b.file)
    fname = String(b.fname || '').trim().slice(0, 60)
    size = Math.max(0, Math.min(Number(b.size) || 0, MARKET_MAX))
  } else if (String(b.fileData || '').startsWith('data:')) {
    const saved = saveFile(b.fileData, `work${me.uid}`, String(b.fileName || ''))
    file = saved.url
    size = saved.size
  }

  if (!f.url && !file) {
    throw bad(
      f.kind === 'js' ? '请填写下载地址或上传脚本文件' : f.kind === 'app' ? '请填写下载地址' : '请填写作品地址'
    )
  }

  db.prepare(
    `INSERT INTO works (wid, uid, title, about, cover, url, kind, shots, file, size, fname, cat, tags, icon, version, verlog, status, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
  ).run(
    wid,
    me.uid,
    f.title,
    f.about,
    cover,
    f.url,
    f.kind,
    JSON.stringify(f.shots),
    file,
    size,
    fname,
    f.cat,
    JSON.stringify(f.tags),
    icon,
    f.version,
    f.verlog,
    Date.now()
  )

  // 首次发布：程序作品把当前版本落一条历史，这样「历史记录」一上来就不是空的
  if (f.kind === 'app') pushVersion(wid, f.version || '1.0.0', f.url, f.verlog, Date.now())

  ok(res, pubWork(one(wid)))
}

/** 编辑作品信息（只有作者本人能改）。改完打上 edited 标记 */
export async function save(req, res, url) {
  const me = need(req, url)
  const b = await readJson(req)

  const wid = String(b.wid || '').trim()
  const w = one(wid)
  if (!w) throw bad('作品不存在', 404)
  if (w.uid !== me.uid) throw bad('只能改自己的作品', 403)

  const f = readForm(b)

  // 封面：传了新图就用新的，只给地址就换地址，都没给就保持原样
  let cover = w.cover
  if (String(b.coverImage || '').startsWith('data:')) {
    cover = (await resolveImage({ image: b.coverImage }, `cover${me.uid}`, `wcover-${wid}`)).url
  } else if (b.cover !== undefined) {
    cover = String(b.cover || '').slice(0, 300)
  }

  // 应用商店头图：同上
  let icon = w.icon
  if (String(b.iconImage || '').startsWith('data:')) {
    icon = (await resolveImage({ image: b.iconImage }, `icon${me.uid}`, `wicon-${wid}`)).url
  } else if (b.icon !== undefined) {
    icon = String(b.icon || '').slice(0, 300)
  }

  // 市场脚本：换脚本文件（传了 b.file 就整体替换，传空串就清掉）
  let file = w.file
  let size = w.size || 0
  let fname = w.fname || ''
  if (f.kind === 'js' && b.file !== undefined) {
    const u = marketFileUrl(b.file)
    file = u
    fname = u ? String(b.fname || '').trim().slice(0, 60) : ''
    size = u ? Math.max(0, Math.min(Number(b.size) || 0, MARKET_MAX)) : 0
  }

  if (!f.url && !file) {
    throw bad(
      f.kind === 'js' ? '请填写下载地址或上传脚本文件' : f.kind === 'app' ? '请填写下载地址' : '请填写作品地址'
    )
  }

  // 被驳回的改完自动回到待审（重新排队）；已通过的就不打扰了
  const status = w.status === 'rejected' ? 'pending' : w.status

  // 是否留一条历史：勾选了「保留上一次记录并更新」且 版本号 / 下载链接 / 更新内容 任一项有变动
  const keepHistory = !!b.keepHistory && f.kind === 'app'
  const verChanged =
    (f.version || '') !== (w.version || '') ||
    (f.url || '') !== (w.url || '') ||
    (f.verlog || '') !== (w.verlog || '')
  if (keepHistory && verChanged) {
    // 把被这次更新顶掉的旧版本存进历史
    pushVersion(wid, w.version || '1.0.0', w.url, w.verlog, Date.now())
  }

  db.prepare(
    `UPDATE works SET title = ?, about = ?, cover = ?, url = ?, kind = ?, shots = ?, file = ?, size = ?, fname = ?,
            cat = ?, tags = ?, icon = ?, version = ?, verlog = ?,
            edited = 1, status = ?, note = CASE WHEN ? = 'pending' THEN '' ELSE note END
     WHERE wid = ?`
  ).run(
    f.title,
    f.about,
    cover,
    f.url,
    f.kind,
    JSON.stringify(f.shots),
    file,
    size,
    fname,
    f.cat,
    JSON.stringify(f.tags),
    icon,
    f.version,
    f.verlog,
    status,
    status,
    wid
  )

  ok(res, pubWork(one(wid)))
}

/**
 * 删掉一件作品，连带清掉点赞 / 收藏 / 评论 / 评论点赞。
 * 作者删自己的走 del()，管理员删任意作品走 api/admin.js，两边共用这一份。
 */
export function removeWork(wid) {
  db.prepare('DELETE FROM works WHERE wid = ?').run(wid)
  db.prepare('DELETE FROM likes WHERE wid = ?').run(wid)
  db.prepare('DELETE FROM favs WHERE wid = ?').run(wid)
  // 评论的点赞要先清（它靠 cid 关联，评论删了就找不到主了）
  db.prepare('DELETE FROM clikes WHERE cid IN (SELECT cid FROM cmts WHERE wid = ?)').run(wid)
  db.prepare('DELETE FROM cmts WHERE wid = ?').run(wid)
  // 作品被删，关于它的举报也一并清掉（否则收件箱会挂着不存在的作品）
  db.prepare('DELETE FROM reports WHERE wid = ?').run(wid)
}

/** 删除自己的作品 */
export function del(req, res, url) {
  const me = need(req, url)
  const wid = str(url, 'wid')
  const w = one(wid)
  if (!w) throw bad('作品不存在', 404)
  if (w.uid !== me.uid) throw bad('只能删除自己的作品', 403)

  removeWork(wid)
  ok(res)
}

/**
 * 举报作品。不需要登录（匿名也能报，uid 记 0）。
 * 已登录用户对同一件「还没处理」的作品只留一条，避免连点把收件箱刷爆。
 */
export async function report(req, res, url) {
  const b = await readJson(req)
  const wid = String(b.wid || '').trim()
  const reason = String(b.reason || '').trim().slice(0, 200)
  if (!wid) throw bad('缺少作品 id')
  if (!reason) throw bad('请选择举报理由')

  const w = db.prepare('SELECT wid FROM works WHERE wid = ?').get(wid)
  if (!w) throw bad('作品不存在或已删除', 404)

  const me = userOf(req, url)
  const uid = me ? me.uid : 0
  const detail = String(b.detail || '').trim().slice(0, 500)

  // 已登录用户：同一件作品的未处理举报只留一条（更新理由 / 时间即可）
  if (uid) {
    const dup = db.prepare('SELECT rid FROM reports WHERE wid = ? AND uid = ? AND read = 0').get(wid, uid)
    if (dup) {
      db.prepare('UPDATE reports SET reason = ?, detail = ?, at = ? WHERE rid = ?')
        .run(reason, detail, Date.now(), dup.rid)
      ok(res, { rid: dup.rid, dup: true })
      return
    }
  }

  const info = db
    .prepare('INSERT INTO reports (wid, uid, reason, detail, at) VALUES (?, ?, ?, ?, ?)')
    .run(wid, uid, reason, detail, Date.now())
  ok(res, { rid: Number(info.lastInsertRowid) })
}

/** 点赞 / 取消点赞（同一个接口来回切） */
export function like(req, res, url) {
  const me = need(req, url)
  const wid = str(url, 'wid')
  visible(wid, me)

  const has = db.prepare('SELECT 1 AS x FROM likes WHERE uid = ? AND wid = ?').get(me.uid, wid)
  if (has) {
    db.prepare('DELETE FROM likes WHERE uid = ? AND wid = ?').run(me.uid, wid)
    db.prepare('UPDATE works SET likes = MAX(0, likes - 1) WHERE wid = ?').run(wid)
  } else {
    db.prepare('INSERT INTO likes (uid, wid, at) VALUES (?, ?, ?)').run(me.uid, wid, Date.now())
    db.prepare('UPDATE works SET likes = likes + 1 WHERE wid = ?').run(wid)
  }

  ok(res, { liked: !has, likes: one(wid).likes })
}

/** 收藏 / 取消收藏 */
export function fav(req, res, url) {
  const me = need(req, url)
  const wid = str(url, 'wid')
  visible(wid, me)

  const has = db.prepare('SELECT 1 AS x FROM favs WHERE uid = ? AND wid = ?').get(me.uid, wid)
  if (has) {
    db.prepare('DELETE FROM favs WHERE uid = ? AND wid = ?').run(me.uid, wid)
    db.prepare('UPDATE works SET favs = MAX(0, favs - 1) WHERE wid = ?').run(wid)
  } else {
    db.prepare('INSERT INTO favs (uid, wid, at) VALUES (?, ?, ?)').run(me.uid, wid, Date.now())
    db.prepare('UPDATE works SET favs = favs + 1 WHERE wid = ?').run(wid)
  }

  ok(res, { faved: !has, favs: one(wid).favs })
}

/** 记一次浏览。不用登录，所以没做去重 */
export function view(req, res, url) {
  const wid = str(url, 'wid')
  // 没过审的作品只有作者本人刷得到浏览量，否则知道 wid 就能把待审作品的数据刷上去
  visible(wid, userOf(req, url))
  db.prepare('UPDATE works SET views = views + 1 WHERE wid = ?').run(wid)
  ok(res, { views: one(wid).views })
}

/** 评论列表 */
export function comment(req, res, url) {
  const wid = str(url, 'wid')
  if (!wid) throw bad('缺少 wid')

  const me = userOf(req, url)
  // 否则路人能读走未过审作品下面的评论内容
  visible(wid, me)

  const rows = db
    .prepare(
      `SELECT c.cid, c.wid, c.uid, c.text, c.likes, c.at,
              u.nick AS nick, u.avatar AS avatar
       FROM cmts c LEFT JOIN users u ON u.uid = c.uid
       WHERE c.wid = ? ORDER BY c.at DESC LIMIT 200`
    )
    .all(wid)

  ok(res, {
    list: rows.map((c) => ({
      cid: c.cid,
      wid: c.wid,
      uid: c.uid,
      text: c.text,
      likes: c.likes,
      at: c.at,
      sender: c.nick || '',
      senderAvatar: c.avatar || '',
      // 我赞过没有（未登录一律 false）
      liked: !!me && !!db.prepare('SELECT 1 AS x FROM clikes WHERE uid = ? AND cid = ?').get(me.uid, c.cid)
    })),
    total: rows.length
  })
}

/** 给评论点赞 / 取消（同接口来回切） */
export function likeComment(req, res, url) {
  const me = need(req, url)
  const cid = Number(str(url, 'cid')) || 0
  if (!cid) throw bad('缺少 cid')
  const c = db.prepare('SELECT wid FROM cmts WHERE cid = ?').get(cid)
  if (!c) throw bad('评论不存在', 404)
  // 评论本身有主，但它挂的作品可能没过审 —— 一样要挡
  visible(c.wid, me)

  const has = db.prepare('SELECT 1 AS x FROM clikes WHERE uid = ? AND cid = ?').get(me.uid, cid)
  if (has) {
    db.prepare('DELETE FROM clikes WHERE uid = ? AND cid = ?').run(me.uid, cid)
    db.prepare('UPDATE cmts SET likes = MAX(0, likes - 1) WHERE cid = ?').run(cid)
  } else {
    db.prepare('INSERT INTO clikes (uid, cid, at) VALUES (?, ?, ?)').run(me.uid, cid, Date.now())
    db.prepare('UPDATE cmts SET likes = likes + 1 WHERE cid = ?').run(cid)
  }

  const row = db.prepare('SELECT likes FROM cmts WHERE cid = ?').get(cid)
  ok(res, { liked: !has, likes: row.likes })
}

/** 发评论 */
export async function addComment(req, res, url) {
  const me = need(req, url)
  const b = await readJson(req)
  const wid = String(b.wid || '').trim()
  const text = String(b.text || '').trim().slice(0, 500)

  if (!text) throw bad('评论不能为空')
  // 不给未过审的作品评论 —— 否则路人能往作者收件箱里塞通知，作品过审后评论还会一起露出来
  visible(wid, me)

  db.prepare('INSERT INTO cmts (wid, uid, text, at) VALUES (?, ?, ?, ?)').run(
    wid,
    me.uid,
    text,
    Date.now()
  )
  db.prepare('UPDATE works SET cmts = cmts + 1 WHERE wid = ?').run(wid)

  ok(res, { comments: one(wid).cmts })
}
