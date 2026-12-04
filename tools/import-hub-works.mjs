/**
 * 把 hub.kitter.cn 的作品导入 Neko 社区（以 portal1 名义投稿，状态 pending）。
 *
 * 用法：
 *   node tools/import-hub-works.mjs --token <本站token>
 *   node tools/import-hub-works.mjs --token <token> --dry      # 只统计不写入
 *   KEHUB_TOKEN=xxx node tools/import-hub-works.mjs
 *
 * 说明：
 * - 远端 15 页（skip=0..336，每页 24）
 * - 只取 title / description / cover_url / play_url
 * - 封面直接用远端 CDN 地址，不再转存
 * - 按 play_url 去重（先拉一遍 portal1 已有作品）
 * - 并发 4，失败重试 2 次
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const SITE = process.env.KEHUB_SITE || 'http://192.168.1.7:8897'
const REMOTE = 'https://hub.kitter.cn/api/discover/works'
const UID = Number(process.env.KEHUB_UID || 19748)

const argv = process.argv.slice(2)
const argOf = (k) => {
  const i = argv.indexOf(k)
  return i >= 0 ? argv[i + 1] : ''
}
const DRY = argv.includes('--dry')

const TOKEN =
  argOf('--token') ||
  process.env.KEHUB_TOKEN ||
  (() => {
    try {
      return fs.readFileSync(path.join(__dirname, '..', '.tmp-token.txt'), 'utf8').trim()
    } catch {
      return ''
    }
  })()

if (!TOKEN) {
  console.error('缺少 token：--token xxx 或 KEHUB_TOKEN=xxx')
  process.exit(1)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** 远端分类 → 本站分类 key */
const CAT_MAP = {
  游戏: 'game',
  动画: 'anim',
  故事: 'story',
  音乐: 'music',
  绘画: 'draw',
  美术: 'draw',
  数学: 'math',
  科学: 'science',
  科普: 'science'
}

const catOf = (c) => CAT_MAP[String(c || '').trim()] || 'other'

async function api(pathname, opts = {}) {
  const r = await fetch(SITE + pathname, {
    ...opts,
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      'Content-Type': 'application/json',
      ...(opts.headers || {})
    },
    signal: AbortSignal.timeout(20000)
  })
  const text = await r.text()
  let body = null
  try {
    body = JSON.parse(text)
  } catch {
    body = text.slice(0, 300)
  }
  return { status: r.status, body }
}

/* ---------- 1. 拉远端 15 页 ---------- */
async function fetchRemote() {
  const all = []
  const seen = new Set()
  let total = null
  for (let skip = 0; skip <= 336; skip += 24) {
    let j = null
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const r = await fetch(`${REMOTE}?sort=new&skip=${skip}&limit=24&with_total=1`, {
          headers: { 'user-agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(20000)
        })
        j = await r.json()
        break
      } catch (e) {
        if (attempt === 2) throw new Error(`skip=${skip} 拉取失败：${e.message}`)
        await sleep(800 * (attempt + 1))
      }
    }
    if (total === null) total = j.total
    for (const it of j.items || []) {
      if (!it || it.id == null || seen.has(it.id)) continue
      seen.add(it.id)
      all.push(it)
    }
    process.stdout.write(`  远端 skip=${skip} 累计 ${all.length}\n`)
    await sleep(250)
  }
  return { total, list: all }
}

/* ---------- 2. 拉 portal1 已有作品（按 url 去重） ---------- */
async function fetchMine() {
  const urls = new Set()
  let page = 1
  let total = 0
  while (page <= 100) {
    const r = await api(`/api/work?uid=${UID}&page=${page}&size=60&sort=new`)
    if (r.status !== 200) throw new Error(`拉取已有作品失败 ${r.status} ${JSON.stringify(r.body).slice(0, 200)}`)
    const list = r.body.list || []
    total = r.body.total || total
    for (const w of list) if (w.url) urls.add(w.url)
    if (list.length < 60) break
    page++
  }
  return { urls, total }
}

/* ---------- 3. 并发写入 ---------- */
async function createOne(it) {
  const payload = {
    title: String(it.title || '').trim().slice(0, 120),
    about: String(it.description || '').trim().slice(0, 4000),
    url: String(it.play_url || '').trim().slice(0, 500),
    kind: 'web',
    cover: String(it.cover_url || '').trim().slice(0, 300),
    cat: catOf(it.category),
    tags: []
  }
  if (DRY) return { ok: true, dry: true, wid: '(dry)' }

  let last = null
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await api('/api/work/create', { method: 'POST', body: JSON.stringify(payload) })
    if (r.status === 200) return { ok: true, wid: r.body.wid }
    last = r
    // 4xx（除 429）不重试
    if (r.status >= 400 && r.status < 500 && r.status !== 429) break
    await sleep(600 * (attempt + 1))
  }
  return { ok: false, status: last && last.status, err: last && JSON.stringify(last.body).slice(0, 200) }
}

async function runPool(items, size, worker) {
  const out = new Array(items.length)
  let next = 0
  async function lane() {
    while (true) {
      const i = next++
      if (i >= items.length) return
      out[i] = await worker(items[i], i)
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, lane))
  return out
}

/* ---------- 主流程 ---------- */
const { total, list } = await fetchRemote()
console.log(`\n远端 total=${total}，去重后 ${list.length} 条`)

const valid = list.filter((x) => x.title && x.play_url)
const skippedNoField = list.length - valid.length
console.log(`可用 ${valid.length} 条，缺标题/播放地址 ${skippedNoField} 条`)

const mine = await fetchMine()
console.log(`portal1 已有作品 ${mine.total} 条（${mine.urls.size} 个地址）`)

const todo = valid.filter((x) => !mine.urls.has(String(x.play_url).trim()))
const skippedDup = valid.length - todo.length
console.log(`去重后待导入 ${todo.length} 条${DRY ? '（dry run，不写入）' : ''}\n`)

if (!todo.length) {
  console.log('没有需要导入的作品')
  process.exit(0)
}

let done = 0
const results = await runPool(todo, 4, async (it, i) => {
  const r = await createOne(it)
  done++
  if (done % 20 === 0 || done === todo.length) {
    process.stdout.write(`  进度 ${done}/${todo.length}\n`)
  }
  return { id: it.id, title: it.title, ...r }
})

const okList = results.filter((r) => r.ok)
const failList = results.filter((r) => !r.ok)

const report = {
  at: new Date().toISOString(),
  site: SITE,
  remoteTotal: total,
  unique: list.length,
  valid: valid.length,
  skippedNoField,
  skippedDup,
  imported: okList.length,
  failed: failList.length,
  failures: failList.slice(0, 100)
}
const reportPath = path.join(__dirname, '..', '.tmp-import-report.json')
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8')

console.log(`\n完成：成功 ${okList.length}，失败 ${failList.length}`)
if (failList.length) {
  console.log('失败样例：')
  failList.slice(0, 10).forEach((f) => console.log(`  #${f.id} ${f.title} -> ${f.status} ${f.err}`))
}
console.log(`报告：${reportPath}`)
