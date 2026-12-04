/**
 * 把本地扩展包批量投稿到 Neko 市场（kind='js'）。
 *
 * 市场只认 user.js / cue.js 两种文件名（服务端 saveMarketFile 校验），所以：
 *   - Scratch / TurboWarp 扩展 → 以 user.js 上传
 *   - CUE（编程猫）扩展        → 以 cue.js 上传
 * 磁盘文件名由服务端加随机后缀保证不撞车；扩展原名放 fname，下载时按它命名。
 *
 * 用法：
 *   node tools/import-extensions.mjs --dry                 # 只列清单，不写
 *   node tools/import-extensions.mjs --limit 5             # 先试 5 个
 *   node tools/import-extensions.mjs                       # 全量
 *   node tools/import-extensions.mjs --dir "E:/xxx" --token xxx
 */
import fs from 'fs'
import path from 'path'
import os from 'os'
import crypto from 'crypto'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const argv = process.argv.slice(2)
const argOf = (k, def = '') => {
  const i = argv.indexOf(k)
  return i >= 0 ? argv[i + 1] : def
}

const ROOT = argOf('--dir', 'E:/Users/danjvan/Downloads/扩展')
const SITE = argOf('--site', process.env.KEHUB_SITE || 'http://192.168.1.6:8897')
/** 管理端是独立端口（admin.js），审核走它 */
const ADMIN = argOf('--admin', process.env.KEHUB_ADMIN || 'http://192.168.1.6:8899')
const DRY = argv.includes('--dry')
const LIMIT = Number(argOf('--limit', '0')) || 0
const FROM = Number(argOf('--from', '0')) || 0

const TOKEN =
  argOf('--token') ||
  process.env.KEHUB_TOKEN ||
  (() => {
    try {
      return fs.readFileSync(path.join(os.tmpdir(), 'kehub-token.txt'), 'utf8').trim()
    } catch {
      return ''
    }
  })()

if (!TOKEN && !DRY) {
  console.error('缺少 token：--token xxx 或 KEHUB_TOKEN=xxx')
  process.exit(1)
}

/* 语料库 / 预览截图 是 AILab 的配套素材，不是扩展；.workbuddy 是编辑器目录 */
const SKIP_DIRS = new Set(['.workbuddy', '语料库', '预览截图'])

const TAG_EXT = { name: '扩展', color: '#7C4DFF' }
const TAG_SCRATCH = { name: 'Scratch', color: '#FF8A00' }
const TAG_CUE = { name: 'CUE', color: '#00B8D4' }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/* ---------- 1. 收集文件 ---------- */
function collect(dir) {
  const out = []
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      if (ent.isDirectory()) {
        if (SKIP_DIRS.has(ent.name)) continue
        walk(path.join(d, ent.name))
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.js')) {
        out.push(path.join(d, ent.name))
      }
    }
  }
  walk(dir)
  // 目录里每个扩展都有一份「xxx (2).js」的重复副本，内容完全一样。
  // 按内容去重时先遇到谁就留谁，而 "(2)" 因为空格排在点号前面会先撞上 ——
  // 所以先排个序，把干净的排前面，标题才不会被带上 " (2)"。
  return out.sort((a, b) => {
    const da = /\(\d+\)\.js$/i.test(a) ? 1 : 0
    const db = /\(\d+\)\.js$/i.test(b) ? 1 : 0
    if (da !== db) return da - db
    return a.localeCompare(b, 'zh')
  })
}

/* ---------- 2. 读元信息 ---------- */
function parseMeta(text) {
  const head = text.slice(0, 4000)
  const pick = (k) => {
    const m = head.match(new RegExp('^\\s*(?://+|\\*)\\s*' + k + '\\s*[:：]\\s*(.+)$', 'im'))
    return m ? m[1].trim() : ''
  }
  return { name: pick('Name'), id: pick('ID'), desc: pick('Description'), by: pick('By') }
}

/** CUE（编程猫）还是 Scratch/TurboWarp。只有前者要存成 cue.js */
function isCue(text, rel) {
  if (/\.cue\.js$/i.test(rel)) return true
  return /CUE\s*扩展|cue\.js\b|CUE_EXT/.test(text.slice(0, 8000))
}

/**
 * 判断这个扩展是给哪个编辑器用的 —— 简介里必须写清楚，不然用户下回去根本加载不了。
 *   CUE       → 编程猫 Kitten / KN
 *   40Code    → 40Code（Scratch 分支，目录名直接标了）
 *   TurboWarp → 用了 TurboWarp 专有 API（Scratch.vm / runtime / translate 等）
 *   其余      → 官方 Scratch 3.0 也能加载
 */
function editorOf(text, rel, cue) {
  if (cue) return '编程猫 Kitten / KN（CUE 扩展）'
  if (/40Code/i.test(rel)) return '40Code'
  const head = text.slice(0, 20000)
  if (/Scratch\.(vm|runtime|renderer|canvas|audioEngine|translate|extensions\.unsandboxed)/.test(head)) {
    return 'TurboWarp（用了 TurboWarp 专有 API，官方 Scratch 加载不了）'
  }
  return 'Scratch 3.0 / TurboWarp'
}

/* ---------- 3. 接口 ---------- */
async function upload(buf, fileName) {
  const r = await fetch(`${SITE}/api/mkt/file?name=${encodeURIComponent(fileName)}`, {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      'Content-Type': 'application/octet-stream'
    },
    body: buf,
    signal: AbortSignal.timeout(60000)
  })
  const text = await r.text()
  let body = null
  try {
    body = JSON.parse(text)
  } catch {
    body = text.slice(0, 200)
  }
  if (!r.ok) throw new Error(`上传失败 ${r.status} ${JSON.stringify(body).slice(0, 160)}`)
  return body
}

async function create(payload) {
  const r = await fetch(`${SITE}/api/work/create`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000)
  })
  const text = await r.text()
  let body = null
  try {
    body = JSON.parse(text)
  } catch {
    body = text.slice(0, 200)
  }
  if (!r.ok) throw new Error(`投稿失败 ${r.status} ${JSON.stringify(body).slice(0, 160)}`)
  return body
}

/** 编辑已有作品（只用来补标签：file / 封面这些不传就保持原样） */
async function save(payload) {
  const r = await fetch(`${SITE}/api/work/save`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30000)
  })
  const text = await r.text()
  let body = null
  try {
    body = JSON.parse(text)
  } catch {
    body = text.slice(0, 200)
  }
  if (!r.ok) throw new Error(`保存失败 ${r.status} ${JSON.stringify(body).slice(0, 160)}`)
  return body
}

/* ---------- 4. 组装清单 ---------- */
const files = collect(ROOT)
const seen = new Set()
const items = []

for (const f of files) {
  const buf = fs.readFileSync(f)
  if (!buf.length) continue
  const sha = crypto.createHash('sha1').update(buf).digest('hex')
  if (seen.has(sha)) continue // 同内容只收一份（目录里有大量跨文件夹复制）
  seen.add(sha)

  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  const text = buf.toString('utf8')
  const meta = parseMeta(text)
  const base = path.basename(rel)
  const dir = path.dirname(rel) === '.' ? '' : path.dirname(rel)

  const title = (meta.name || base.replace(/\.js$/i, '')).replace(/\s*\(\d+\)$/, '').trim().slice(0, 120)
  const from = dir.replace(/的扩展$/, '').replace(/\//g, ' / ') || '扩展合集'
  const about =
    (meta.desc ? meta.desc + '\n\n' : '') +
    `来源：${from}` +
    (meta.by ? `\n作者：${meta.by}` : '') +
    `\n文件：${base}`

  const cue = isCue(text, rel)
  const editor = editorOf(text, rel, cue)

  items.push({
    file: f,
    rel,
    base,
    title,
    about: (`适用编辑器：${editor}\n` + about).slice(0, 4000),
    editor,
    cue,
    size: buf.length,
    tags: [TAG_EXT, cue ? TAG_CUE : TAG_SCRATCH]
  })
}

const list = (LIMIT ? items.slice(FROM, FROM + LIMIT) : items.slice(FROM))

console.log(`目录：${ROOT}`)
console.log(
  `js 文件 ${files.length} 个 → 去重后 ${items.length} 个` +
    (FROM || LIMIT ? `，本次处理第 ${FROM + 1}~${FROM + list.length} 个` : '')
)
console.log(`CUE ${items.filter((x) => x.cue).length} / Scratch ${items.filter((x) => !x.cue).length}`)
{
  const dist = {}
  for (const x of items) dist[x.editor] = (dist[x.editor] || 0) + 1
  console.log('适用编辑器分布：', JSON.stringify(dist, null, 0))
}
console.log('')
list.slice(0, 20).forEach((x, i) => console.log(`  ${i + 1}. [${x.cue ? 'cue' : 'user'}] ${x.title}  ← ${x.rel}`))
if (list.length > 20) console.log(`  … 其余 ${list.length - 20} 个`)

if (DRY) {
  console.log('\n=== 简介样例 ===')
  list.slice(0, 3).forEach((x) => console.log(`--- ${x.title}\n${x.about}\n`))
  console.log('--dry：不写入')
  process.exit(0)
}

/* ---------- 4.5 维护模式 ----------
   --refresh  按当前规则重写简介（补「适用编辑器」）和标签，不动文件
   --approve  把上一轮投稿的作品全部审核通过（走管理端独立端口）
   两个都基于 .tmp-ext-report.json 里的 wid，所以要先跑过一次投稿。 */
const REPORT = path.join(__dirname, '..', '.tmp-ext-report.json')

if (argv.includes('--refresh') || argv.includes('--approve')) {
  const rep = JSON.parse(fs.readFileSync(REPORT, 'utf8'))
  const byRel = new Map(items.map((x) => [x.rel, x]))
  const done = rep.results.filter((r) => r.ok && r.wid)

  if (argv.includes('--refresh')) {
    let ok = 0
    let bad = 0
    for (let i = 0; i < done.length; i++) {
      const r = done[i]
      const it = byRel.get(r.rel)
      if (!it) {
        bad++
        continue
      }
      try {
        await save({ wid: r.wid, title: it.title, about: it.about, kind: 'js', tags: it.tags })
        ok++
      } catch (e) {
        bad++
        process.stdout.write(`  ✗ ${it.title} — ${e.message}\n`)
      }
      if ((i + 1) % 50 === 0) process.stdout.write(`  刷新 ${i + 1}/${done.length}\n`)
      await sleep(35)
    }
    console.log(`简介刷新：成功 ${ok}，失败 ${bad}`)
  }

  if (argv.includes('--approve')) {
    const wids = done.map((r) => r.wid)
    let n = 0
    for (let i = 0; i < wids.length; i += 100) {
      const chunk = wids.slice(i, i + 100)
      const r = await fetch(`${ADMIN}/api/audit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ok', wids: chunk })
      })
      if (!r.ok) throw new Error(`审核失败 ${r.status} ${(await r.text()).slice(0, 160)}`)
      n += chunk.length
      process.stdout.write(`  过审 ${n}/${wids.length}\n`)
    }
    console.log(`审核通过：${n} 条`)
  }
  process.exit(0)
}

/* ---------- 5. 上传 + 投稿 ---------- */
const results = []
let ok = 0
let bad = 0

for (let i = 0; i < list.length; i++) {
  const it = list[i]
  const name = it.cue ? 'cue.js' : 'user.js'
  try {
    const up = await upload(fs.readFileSync(it.file), name)
    const w = await create({
      title: it.title,
      about: it.about,
      kind: 'js',
      file: up.url,
      fname: it.base,
      size: up.size || it.size,
      tags: it.tags
    })
    ok++
    results.push({ rel: it.rel, title: it.title, wid: w.wid, file: up.url, ok: true })
    process.stdout.write(`  ${i + 1}/${list.length} ✓ ${it.title}\n`)
  } catch (e) {
    bad++
    results.push({ rel: it.rel, title: it.title, ok: false, err: e.message })
    process.stdout.write(`  ${i + 1}/${list.length} ✗ ${it.title} — ${e.message}\n`)
    await sleep(400)
  }
  await sleep(60)
}

const report = { at: new Date().toISOString(), site: SITE, dir: ROOT, total: list.length, ok, bad, results }
fs.writeFileSync(path.join(__dirname, '..', '.tmp-ext-report.json'), JSON.stringify(report, null, 1), 'utf8')

console.log(`\n完成：成功 ${ok}，失败 ${bad}`)
if (bad) results.filter((r) => !r.ok).slice(0, 10).forEach((r) => console.log(`  ${r.rel} — ${r.err}`))
