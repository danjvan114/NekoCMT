import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { fileURLToPath } from 'url'
import { DatabaseSync } from 'node:sqlite'

/* ===================== 路径 ===================== */
const ROOT = path.join(fileURLToPath(new URL('.', import.meta.url)), '..')

/** 数据目录（数据库 + 上传文件都在这，整个删掉即可重置）
 *  想跑一个不碰正式数据的临时实例：KEHUB_DATA=临时目录 PORT=8898 node server.js */
export const DATA = path.resolve(ROOT, process.env.KEHUB_DATA || 'data')
/** 上传文件的落盘目录，对外通过 /files 访问 */
export const FILES = path.join(DATA, 'files')
/** 市场上传目录（脚本市场专用：只放 user.js / cue.js，和作品图片分开存），
 *  对外通过 /market/<文件名> 访问，一律强制下载 */
export const MARKET = path.join(DATA, 'market')

fs.mkdirSync(FILES, { recursive: true })
fs.mkdirSync(MARKET, { recursive: true })

/* ===================== 连接 ===================== */
export const db = new DatabaseSync(path.join(DATA, 'kehub.db'))

db.exec('PRAGMA journal_mode = WAL')
db.exec('PRAGMA foreign_keys = ON')

/* ===================== 建表 =====================
   字段一律短名（uid / wid / at），够用就行。
   at 统一是毫秒时间戳。                              */
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  uid     INTEGER PRIMARY KEY AUTOINCREMENT,
  name    TEXT    NOT NULL UNIQUE,
  salt    TEXT    NOT NULL,
  hash    TEXT    NOT NULL,
  nick    TEXT    NOT NULL DEFAULT '',
  sign    TEXT    NOT NULL DEFAULT '',
  avatar  TEXT    NOT NULL DEFAULT '',
  cover   TEXT    NOT NULL DEFAULT '',
  badge   TEXT    NOT NULL DEFAULT '',
  intro   TEXT    NOT NULL DEFAULT '',
  introAt INTEGER NOT NULL DEFAULT 0,
  joined  INTEGER NOT NULL DEFAULT 0,
  -- 下面是接入用户中心（Neko SSO）用的：
  sso     TEXT    NOT NULL DEFAULT '',  -- 用户中心的 uuid，换用户名也不会变
  mail    TEXT    NOT NULL DEFAULT '',  -- 邮箱（用户中心带回来的）
  stok    TEXT    NOT NULL DEFAULT ''   -- 用户中心的 APP Token（3 天），留给开放 API 用
);

CREATE TABLE IF NOT EXISTS tokens (
  token TEXT    PRIMARY KEY,
  uid   INTEGER NOT NULL,
  at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS works (
  wid    TEXT    PRIMARY KEY,
  uid    INTEGER NOT NULL,
  title  TEXT    NOT NULL DEFAULT '',
  -- 作品简介（desc 是 SQL 关键字，换个名字省事）
  about  TEXT    NOT NULL DEFAULT '',
  cover  TEXT    NOT NULL DEFAULT '',
  -- 投稿时填的作品地址：详情页的大图会换成加载这个地址的 iframe
  url    TEXT    NOT NULL DEFAULT '',
  -- web = 网页作品（详情页内嵌 iframe）；app = 程序（走应用商店那套排版）
  kind   TEXT    NOT NULL DEFAULT 'web',
  -- 截图数组（JSON），应用商店排版里的「屏幕截图」用它
  shots  TEXT    NOT NULL DEFAULT '[]',
  file   TEXT    NOT NULL DEFAULT '',
  size   INTEGER NOT NULL DEFAULT 0,
  -- 原始文件名（市场脚本用：user.js / cue.js），下载时按它命名
  fname  TEXT    NOT NULL DEFAULT '',
  cat    TEXT    NOT NULL DEFAULT 'other',
  tags   TEXT    NOT NULL DEFAULT '[]',
  views  INTEGER NOT NULL DEFAULT 0,
  likes  INTEGER NOT NULL DEFAULT 0,
  favs   INTEGER NOT NULL DEFAULT 0,
  cmts   INTEGER NOT NULL DEFAULT 0,
  edited INTEGER NOT NULL DEFAULT 0,
  -- 审核状态：pending 待审 / ok 已通过 / rejected 已驳回。前台只展示 ok
  status TEXT    NOT NULL DEFAULT 'ok',
  -- 审核备注（驳回理由），只有作者和管理员看得到
  note   TEXT    NOT NULL DEFAULT '',
  at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_works_uid ON works(uid);
CREATE INDEX IF NOT EXISTS ix_works_cat ON works(cat);
CREATE INDEX IF NOT EXISTS ix_works_at  ON works(at);

CREATE TABLE IF NOT EXISTS likes (
  uid INTEGER NOT NULL,
  wid TEXT    NOT NULL,
  at  INTEGER NOT NULL,
  PRIMARY KEY (uid, wid)
);

CREATE TABLE IF NOT EXISTS favs (
  uid INTEGER NOT NULL,
  wid TEXT    NOT NULL,
  at  INTEGER NOT NULL,
  PRIMARY KEY (uid, wid)
);

CREATE TABLE IF NOT EXISTS follows (
  uid INTEGER NOT NULL,
  tid INTEGER NOT NULL,
  at  INTEGER NOT NULL,
  PRIMARY KEY (uid, tid)
);

CREATE TABLE IF NOT EXISTS cmts (
  cid   INTEGER PRIMARY KEY AUTOINCREMENT,
  wid   TEXT    NOT NULL,
  uid   INTEGER NOT NULL,
  text  TEXT    NOT NULL,
  -- 评论被赞数（详情页「热评」排序靠它，没有真实数据就排不出热评）
  likes INTEGER NOT NULL DEFAULT 0,
  at    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_cmts_wid ON cmts(wid, at);

-- 谁赞过哪条评论（决定点赞按钮是不是亮着）
CREATE TABLE IF NOT EXISTS clikes (
  uid INTEGER NOT NULL,
  cid INTEGER NOT NULL,
  at  INTEGER NOT NULL,
  PRIMARY KEY (uid, cid)
);

CREATE TABLE IF NOT EXISTS msgs (
  mid    INTEGER PRIMARY KEY AUTOINCREMENT,
  uid    INTEGER NOT NULL,
  type   TEXT    NOT NULL,
  actor  INTEGER NOT NULL DEFAULT 0,
  prefix TEXT    NOT NULL DEFAULT '',
  action TEXT    NOT NULL DEFAULT '',
  target TEXT    NOT NULL DEFAULT '',
  unread INTEGER NOT NULL DEFAULT 1,
  at     INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_msgs_uid ON msgs(uid, at);

CREATE TABLE IF NOT EXISTS downs (
  did   INTEGER PRIMARY KEY AUTOINCREMENT,
  uid   INTEGER NOT NULL,
  name  TEXT    NOT NULL,
  kind  TEXT    NOT NULL DEFAULT 'other',
  state TEXT    NOT NULL DEFAULT 'done',
  size  INTEGER NOT NULL DEFAULT 0,
  at    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_downs_uid ON downs(uid, at);

CREATE TABLE IF NOT EXISTS reports (
  rid    INTEGER PRIMARY KEY AUTOINCREMENT,
  wid    TEXT    NOT NULL,           -- 被举报的作品
  uid    INTEGER NOT NULL DEFAULT 0,  -- 举报人，0 = 匿名
  reason TEXT    NOT NULL DEFAULT '', -- 举报理由
  detail TEXT    NOT NULL DEFAULT '', -- 补充说明（可空）
  at     INTEGER NOT NULL,            -- 举报时间（毫秒）
  read   INTEGER NOT NULL DEFAULT 0   -- 0 = 未读（还在举报收件箱里）/ 1 = 已读或已处理
);

CREATE INDEX IF NOT EXISTS ix_reports_read ON reports(read);
CREATE INDEX IF NOT EXISTS ix_reports_wid  ON reports(wid);

CREATE TABLE IF NOT EXISTS versions (
  vid     INTEGER PRIMARY KEY AUTOINCREMENT,
  wid     TEXT    NOT NULL,            -- 属于哪件作品
  version TEXT    NOT NULL DEFAULT '', -- 版本号（如 1.2.0）
  url     TEXT    NOT NULL DEFAULT '', -- 那次发布时的下载地址
  note    TEXT    NOT NULL DEFAULT '', -- 那次更新的更新内容
  at      INTEGER NOT NULL             -- 该版本发布（或被替换）的时间（毫秒）
);

CREATE INDEX IF NOT EXISTS ix_versions_wid ON versions(wid, at);

-- 图片 CDN 映射：/files/<ckey> 命中这里就 302 重定向到 CDN，否则回退读本地文件。
-- 同一张图（头像 / 封面 / 图标）复用同一个 ckey，重新上传即覆盖旧记录。
CREATE TABLE IF NOT EXISTS cdn (
  ckey TEXT    PRIMARY KEY,
  url  TEXT    NOT NULL,
  at   INTEGER NOT NULL
);
`)

/* ===================== 小迁移 =====================
   老库缺的列在这里补上；新库建表时已经有，这两步是空操作。 */
function addColumns(table, cols) {
  const has = db
    .prepare(`PRAGMA table_info(${table})`)
    .all()
    .map((c) => c.name)
  for (const [name, ddl] of cols) {
    if (!has.includes(name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`)
  }
}

{
  // 接用户中心之前建的库没有这三列
  addColumns('users', [
    ['sso', "sso TEXT NOT NULL DEFAULT ''"],
    ['mail', "mail TEXT NOT NULL DEFAULT ''"],
    ['stok', "stok TEXT NOT NULL DEFAULT ''"]
  ])
  // 作品简介是后加的
  addColumns('works', [
    ['about', "about TEXT NOT NULL DEFAULT ''"],
    // 投稿改成填 iframe 地址之后加的
    ['url', "url TEXT NOT NULL DEFAULT ''"],
    ['kind', "kind TEXT NOT NULL DEFAULT 'web'"],
    ['shots', "shots TEXT NOT NULL DEFAULT '[]'"],
  // 管理员面板的「作品发布审核」加的。老库里的作品一律按已通过算
  ['status', "status TEXT NOT NULL DEFAULT 'ok'"],
  ['note', "note TEXT NOT NULL DEFAULT ''"],
  // 应用商店头图（程序详情页左上角的大图标），和列表封面 cover 分开
  ['icon', "icon TEXT NOT NULL DEFAULT ''"],
  // 版本号 + 更新内容（程序作品的「更新历史」用）
  ['version', "version TEXT NOT NULL DEFAULT ''"],
  ['verlog', "verlog TEXT NOT NULL DEFAULT ''"],
  // 市场脚本的原始文件名（user.js / cue.js）
  ['fname', "fname TEXT NOT NULL DEFAULT ''"]
  ])
  // 评论点赞数也是后加的
  addColumns('cmts', [['likes', 'likes INTEGER NOT NULL DEFAULT 0']])

  // 审核状态是后加的列，索引得等列补上再建（否则老库执行会报 no such column）
  db.exec(`CREATE INDEX IF NOT EXISTS ix_works_status ON works(status)`)

  // 一个 uuid 只能对上一个本地账号；空串（本地注册的号）不参与唯一约束
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS ix_users_sso ON users(sso) WHERE sso <> ''`)
}

/* ===================== 密码 ===================== */
/** 加盐哈希。scrypt 是 node 内置的，不用引依赖 */
export function hashPass(pass, salt) {
  return crypto.scryptSync(String(pass), salt, 32).toString('hex')
}

export function makeSalt() {
  return crypto.randomBytes(12).toString('hex')
}

export function newToken() {
  return crypto.randomBytes(24).toString('hex')
}

/** 短 id：8 位小写字母数字，够 36^8 空间，够用了 */
export function newWid() {
  return crypto.randomBytes(6).toString('hex')
}

/* ===================== 种子数据 =====================
   只在 users 表为空时灌一次，内容对齐前端原来的演示数据，
   接上接口后界面看到的还是同一批东西。                     */
const PICS = [2, 3, 4, 5, 6, 7].map((n) => `https://pan2.pgrm.top/pic/epg${n}.png`)

const SEED_WORKS = [
  { t: '[转载] Paint That Flag!', c: 'game', v: 14, l: 0, m: 2, d: 6 },
  { t: '[转载] Paint the Maze', c: 'game', v: 9, l: 1, m: 1, d: 6 },
  { t: '[转载] Gacha Life-Dress up // v1.5', c: 'anim', v: 4, l: 1, m: 2, d: 8, e: 1 },
  { t: '[转载] McDonald Clicker', c: 'game', v: 10, l: 1, m: 1, d: 8 },
  { t: '[转载] Getting Over It v1.4（掘地求生 单机原版）', c: 'game', v: 46, l: 4, m: 4, d: 8, e: 1 },
  { t: '[转载] Spike Surge (MMO)', c: 'game', v: 8, l: 1, m: 3, d: 8 },
  { t: '[转载] 3D graphing calculator', c: 'math', v: 9, l: 1, m: 1, d: 9 },
  { t: '[转载] Pi pen art π v1.3', c: 'draw', v: 6, l: 1, m: 1, d: 9, e: 1 },
  { t: '[转载] Solar System Sandbox v1.0.5', c: 'science', v: 8, l: 1, m: 1, d: 9 },
  { t: '[转载] Windows 11 Scratch Edition', c: 'other', v: 68, l: 2, m: 5, d: 9 },
  { t: '精灵战争', c: 'game', v: 132, l: 18, m: 9, d: 1 },
  { t: '喵喵餐厅3.0-副本-副本-副本-副本', c: 'story', v: 77, l: 9, m: 12, d: 3 },
  { t: '像素冒险：失落的王冠', c: 'game', v: 54, l: 7, m: 4, d: 2 },
  { t: '弹幕射击 · 星海', c: 'game', v: 41, l: 6, m: 3, d: 4 },
  { t: '钢琴模拟器（88 键）', c: 'music', v: 96, l: 14, m: 6, d: 5 },
  { t: '2048 数学版', c: 'math', v: 33, l: 5, m: 2, d: 5 },
  { t: '物理弹球沙盒', c: 'science', v: 61, l: 8, m: 5, d: 7 },
  { t: '城市建造者 v0.9', c: 'game', v: 28, l: 3, m: 2, d: 7 },
  { t: '像素画板 PixelPaint', c: 'draw', v: 45, l: 9, m: 3, d: 10 },
  { t: '我的世界 2D 克隆', c: 'game', v: 88, l: 12, m: 7, d: 11 },
  { t: '节奏盒子 音乐混音', c: 'music', v: 119, l: 21, m: 8, d: 12 },
  { t: '小猫快跑（跑酷）', c: 'game', v: 36, l: 4, m: 2, d: 13 },
  { t: '太阳系模拟器', c: 'science', v: 52, l: 7, m: 3, d: 14 },
  { t: '文字冒险：雨夜列车', c: 'story', v: 73, l: 11, m: 9, d: 15 },
  { t: '函数图像绘制器', c: 'math', v: 25, l: 3, m: 1, d: 16 },
  { t: '赛博朋克 视觉小说', c: 'story', v: 64, l: 9, m: 6, d: 17 },
  { t: '贪吃蛇 大作战', c: 'game', v: 92, l: 13, m: 5, d: 18 },
  { t: '水彩风格 生成器', c: 'draw', v: 39, l: 6, m: 2, d: 19 },
  { t: '方块钢琴 简谱版', c: 'music', v: 58, l: 8, m: 4, d: 20 },
  { t: '重力模拟 行星轨道', c: 'science', v: 47, l: 6, m: 3, d: 21 },
  { t: '迷宫生成器', c: 'other', v: 31, l: 4, m: 1, d: 22 },
  { t: '答题闯关：小学数学', c: 'math', v: 42, l: 5, m: 2, d: 23 },
  { t: '像素头像生成器', c: 'draw', v: 67, l: 10, m: 4, d: 24 },
  { t: '节奏光剑 简化版', c: 'music', v: 84, l: 12, m: 6, d: 25 },
  { t: '粒子特效 实验室', c: 'other', v: 55, l: 8, m: 3, d: 26 },
  { t: '植物大战僵尸 重制', c: 'game', v: 143, l: 24, m: 11, d: 27 }
]

const SEED_MSGS = [
  { type: 'dynamic', group: 2, time: 1, prefix: '你关注的', actor: 1, action: '发布了新稿件', target: '《精灵战争》', unread: 1 },
  { type: 'dynamic', group: 2, time: 1, prefix: '你关注的', actor: 1, action: '发布了新稿件', target: '《test》', unread: 1 },
  { type: 'dynamic', group: 2, time: 2, prefix: '你关注的', actor: 1, action: '发布了新帖子', target: '《再次重申：有关涉政内容管理规定》', unread: 1 },
  { type: 'dynamic', group: 2, time: 2, prefix: '你关注的', actor: 1, action: '发布了新帖子', target: '《关于刚才站内那场审核演习，说明一下》', unread: 1 },
  { type: 'follow', group: 3, time: 3, actor: 2, action: '关注了你', target: '', unread: 1 },
  { type: 'comment', group: 3, time: 3, actor: 2, action: '评论了你的稿件', target: '《喵喵餐厅3.0-副本-副本-副本-副本》', unread: 1 },
  { type: 'like', group: 3, time: 3, actor: 2, action: '赞了你的稿件', target: '《喵喵餐厅3.0-副本-副本-副本-副本》', unread: 1 },
  { type: 'like', group: 4, time: 4, actor: 2, action: '赞了你的稿件', target: '《喵喵餐厅3.0-副本-副本-副本-副本》', unread: 0 }
]

const SEED_DOWNS = [
  { name: '110+bt+千师万课蕾薇映晨曦.bcmkn', kind: 'doc', state: 'canceled', day: 0 },
  { name: '110+bt+千师万课蕾薇映晨曦.bcmkn', kind: 'doc', state: 'done', day: 0 },
  { name: 'index.html', kind: 'app', state: 'done', day: 1 },
  { name: 'index.html', kind: 'app', state: 'done', day: 1 },
  { name: 'index.html', kind: 'app', state: 'done', day: 1 },
  { name: 'index.html', kind: 'app', state: 'done', day: 1 }
]

const DAY = 86400000

function seed() {
  const n = db.prepare('SELECT COUNT(*) AS n FROM users').get().n
  if (n > 0) return

  const now = Date.now()

  /* --- 用户 ---
     uid 显式写成 19739，个人主页上的 UID 就对得上了 --- */
  const insUser = db.prepare(
    `INSERT INTO users (uid, name, salt, hash, nick, sign, avatar, cover, badge, intro, introAt, joined)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )

  const meSalt = makeSalt()
  insUser.run(
    19739,
    'danjvan114',
    meSalt,
    hashPass('kehub', meSalt),
    'danjvan114',
    '',
    '',
    'https://pan2.pgrm.top/pic/epg4.png',
    '开发者空间',
    '',
    0,
    now - 1 * DAY
  )

  const otherSalt = makeSalt()
  insUser.run(
    1,
    'youming',
    otherSalt,
    hashPass('kehub', otherSalt),
    '有命取姓',
    '随便做点小东西。',
    '',
    '',
    '',
    '',
    0,
    now - 60 * DAY
  )

  /* --- 作品 --- */
  const insWork = db.prepare(
    `INSERT INTO works (wid, uid, title, about, cover, url, kind, shots, file, size, cat, tags, views, likes, favs, cmts, edited, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )

  const ABOUT = [
    '喜欢我的作品吗？点个赞再走吧！',
    '一个小练习，随便玩玩。有问题欢迎在评论里说。',
    '用 Scratch 做的，源码在作品文件里，可以自己改。',
    '第一次做这种题材，手感还不太对，见谅。'
  ]

  SEED_WORKS.forEach((w, i) => {
    const wid = newWid()
    const owner = i < 10 ? 1 : 19739 // 前 10 个是「有命取姓」转载的
    // 每三件挑一件按「程序」展示，应用商店那套排版就能看到效果
    const kind = i % 3 === 0 ? 'app' : 'web'
    // 截图：从演示图里错开取 3 张
    const shots = [0, 1, 2].map((k) => PICS[(i + k + 1) % PICS.length])
    insWork.run(
      wid,
      owner,
      w.t,
      ABOUT[i % ABOUT.length],
      PICS[i % PICS.length],
      '', // url 留空：种子里没有真实可嵌入的地址，详情页会退回封面
      kind,
      JSON.stringify(shots),
      '',
      0,
      w.c,
      JSON.stringify([{ name: 'Scratch', color: '#ff9d00' }]),
      w.v,
      w.l,
      Math.floor(w.l / 2),
      w.m,
      w.e || 0,
      now - w.d * DAY
    )
  })

  /* --- 消息 --- */
  const insMsg = db.prepare(
    `INSERT INTO msgs (uid, type, actor, prefix, action, target, unread, at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
  for (const m of SEED_MSGS) {
    insMsg.run(19739, m.type, m.actor, m.prefix || '', m.action, m.target || '', m.unread, now - m.time * DAY)
  }

  /* --- 下载记录 --- */
  const insDown = db.prepare(
    `INSERT INTO downs (uid, name, kind, state, size, at) VALUES (?, ?, ?, ?, ?, ?)`
  )
  SEED_DOWNS.forEach((d, i) => {
    const at = now - d.day * DAY - i * 3600000
    insDown.run(19739, d.name, d.kind, d.state, d.kind === 'app' ? 4096 : 0, at)
  })

  /* --- 收藏 / 点赞 ---
     挑几件自己的作品，让「我的收藏」和统计数字一进来就有东西看 --- */
  const myWorks = db.prepare('SELECT wid FROM works WHERE uid = ? ORDER BY at DESC').all(19739)
  const insFav = db.prepare('INSERT OR IGNORE INTO favs (uid, wid, at) VALUES (?, ?, ?)')
  const insLike = db.prepare('INSERT OR IGNORE INTO likes (uid, wid, at) VALUES (?, ?, ?)')
  const bumpFav = db.prepare('UPDATE works SET favs = favs + 1 WHERE wid = ?')
  const bumpLike = db.prepare('UPDATE works SET likes = likes + 1 WHERE wid = ?')

  myWorks.slice(0, 6).forEach((w, i) => {
    insFav.run(19739, w.wid, now - i * 3600000)
    bumpFav.run(w.wid)
  })
  myWorks.slice(0, 4).forEach((w, i) => {
    insLike.run(19739, w.wid, now - i * 3600000)
    bumpLike.run(w.wid)
  })

  /* --- 关注 --- */
  db.prepare('INSERT OR IGNORE INTO follows (uid, tid, at) VALUES (?, ?, ?)').run(19739, 1, now - 30 * DAY)
  db.prepare('INSERT OR IGNORE INTO follows (uid, tid, at) VALUES (?, ?, ?)').run(1, 19739, now - 3 * DAY)

  /* --- 评论 ---
     每件作品都来一两条，作品详情页一进去就有东西看。
     likes 顺手给几个，好让「热评」排序有真实依据。 */
  const insCmt = db.prepare('INSERT INTO cmts (wid, uid, text, likes, at) VALUES (?, ?, ?, ?, ?)')
  const bumpCmt = db.prepare('UPDATE works SET cmts = cmts + 1 WHERE wid = ?')
  const allWorks = db.prepare('SELECT wid FROM works ORDER BY at DESC').all()

  const SEED_CMTS = [
    { uid: 1, text: '这个做得挺有意思的，收藏了。', likes: 12 },
    { uid: 19739, text: '谢谢！后面还想加个存档功能。', likes: 5 },
    { uid: 1, text: '手感不错，就是最后一关有点难。', likes: 8 },
    { uid: 19739, text: '画面挺舒服的，配色我喜欢。', likes: 3 }
  ]
  allWorks.forEach((w, i) => {
    // 0 / 1 / 2 条轮着来，列表看着不呆板
    const n = i % 3
    for (let j = 0; j <= n; j++) {
      const c = SEED_CMTS[(i + j) % SEED_CMTS.length]
      insCmt.run(w.wid, c.uid, c.text, c.likes, now - (i * 3 + j) * 3600000)
      bumpCmt.run(w.wid)
    }
  })

  console.log('[db] 已灌入种子数据')
}

seed()
