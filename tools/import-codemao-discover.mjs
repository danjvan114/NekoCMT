/**
 * 把编程猫社区「发现页」的作品导入 Neko 社区（portal1 名义，pending）。
 *
 * 数据来源（发现页真实接口）：
 *   GET https://api.codemao.cn/creation-tools/v1/pc/discover/subject-work?offset=&limit=
 *   GET https://api.codemao.cn/creation-tools/v1/works/<work_id>
 *
 * 接口不支持排序，所以「挑点赞多的」= 先扫一批（--scan），本地按 likes_count 降序，取前 N 条。
 *
 * 用法：
 *   node tools/import-codemao-discover.mjs --token <本站token>                  # 扫 600 条，取点赞前 20
 *   node tools/import-codemao-discover.mjs --token <token> --scan 3000 --limit 30
 *   node tools/import-codemao-discover.mjs --token <token> --dry
 *   KEHUB_TOKEN=xxx KEHUB_SITE=http://192.168.1.6:8897 node tools/import-codemao-discover.mjs
 *
 * 字段：标题 work_name / 简介 description / 封面 preview / iframe player_url
 * 默认标签：编程猫社区（--tag "" 可关）
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import os from 'os'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

const SITE = process.env.KEHUB_SITE || 'http://192.168.1.6:8897'
const UID = Number(process.env.KEHUB_UID || 19748)
const CM = 'https://api.codemao.cn'

const argv = process.argv.slice(2)
const argOf = (k, def = '') => {
  const i = argv.indexOf(k)
  return i >= 0 ? argv[i + 1] : def
}
const DRY = argv.includes('--dry')
const LIMIT = Number(argOf('--limit', '20')) || 20
const SCAN = Number(argOf('--scan', '600')) || 600
const SORT = argOf('--sort', 'likes') // likes | new
const TAG_NAME = argOf('--tag', '编程猫社区')
const TAG_COLOR = argOf('--tag-color', '#FEC433')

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

if (!TOKEN) {
  console.error('缺少 token：--token xxx 或 KEHUB_TOKEN=xxx')
  process.exit(1)
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const CM_HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36',
  referer: 'https://shequ.codemao.cn/discover',
  origin: 'https://shequ.codemao.cn'
}

async function cmGet(url) {
  let last
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: CM_HEADERS, signal: AbortSignal.timeout(15000) })
      if (!r.ok) throw new Error('HTTP ' + r.status)
      return await r.json()
    } catch (e) {
      last = e
      await sleep(600 * (i + 1))
    }
  }
  throw last
}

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

/* 1) 扫列表（接口固定每页 20，自己翻页） */
async function scanList(max) {
  const all = []
  const seen = new Set()
  let total = 0
  for (let offset = 0; offset < max; offset += 20) {
    const j = await cmGet(`${CM}/creation-tools/v1/pc/discover/subject-work?offset=${offset}&limit=20`)
    total = j.total || total
    const items = j.items || []
    if (!items.length) break
    for (const it of items) {
      if (!it || it.work_id == null || seen.has(it.work_id)) continue
      seen.add(it.work_id)
      all.push(it)
    }
    process.stdout.write(`  扫描 ${all.length}/${Math.min(max, total || max)}\n`)
    if (all.length >= (total || max)) break
    await sleep(110)
  }
  return { total, items: all }
}

/* 2) 详情（简介 / player_url / 精确点赞数） */
function fetchDetail(id) {
  return cmGet(`${CM}/creation-tools/v1/works/${id}`)
}

/* 3) 已有作品按 url 去重 */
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

async function createOne(it) {
  const payload = {
    title: String(it.title || '').trim().slice(0, 120),
    about: String(it.about || '').trim().slice(0, 4000),
    url: String(it.url || '').trim().slice(0, 500),
    kind: 'web',
    cover: String(it.cover || '').trim().slice(0, 300),
    cat: 'other',
    tags: TAG_NAME ? [{ name: TAG_NAME, color: TAG_COLOR }] : []
  }
  if (DRY) return { ok: true, dry: true, wid: '(dry)' }

  let last = null
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await api('/api/work/create', { method: 'POST', body: JSON.stringify(payload) })
    if (r.status === 200) return { ok: true, wid: r.body.wid }
    last = r
    if (r.status >= 400 && r.status < 500 && r.status !== 429) break
    await sleep(600 * (attempt + 1))
  }
  return { ok: false, status: last && last.status, err: last && JSON.stringify(last.body).slice(0, 200) }
}

/* ---------- 主流程 ---------- */
const { total, items } = await scanList(SCAN)
console.log(`\n发现页 total=${total}，扫描到 ${items.length} 条`)

if (SORT === 'likes') {
  items.sort((a, b) => (b.likes_count || 0) - (a.likes_count || 0))
}
console.log('点赞 Top10：')
items.slice(0, 10).forEach((x, i) => console.log(`  ${i + 1}. ${x.likes_count} ❤  ${x.work_name}`))

const mine = await fetchMine()
console.log(`\nportal1 已有作品 ${mine.total} 条（${mine.urls.size} 个地址）`)

/* 多取一些候选，详情阶段去重后再截到 LIMIT */
const candidates = items.slice(0, Math.min(items.length, LIMIT * 3 + 20))
const valid = []
for (let i = 0; i < candidates.length && valid.length < LIMIT; i++) {
  const it = candidates[i]
  const id = it.work_id
  try {
    const d = await fetchDetail(id)
    const url = String(d.player_url || '').trim()
    const title = String(d.work_name || it.work_name || '').trim()
    if (!url || !title) continue
    if (mine.urls.has(url)) {
      console.log(`  · 已存在，跳过：${title}`)
      continue
    }
    valid.push({
      id,
      title,
      about: String(d.description || '').trim(),
      cover: String(d.preview || it.preview_url || '').trim(),
      url,
      likes: d.praise_times || it.likes_count || 0
    })
    console.log(`  ✓ ${d.praise_times || it.likes_count || 0} ❤  ${title}`)
  } catch (e) {
    console.log(`  ! #${id} 详情失败：${e.message}`)
  }
  await sleep(120)
}

console.log(`\n选出入库 ${valid.length} 条${DRY ? '（dry run，不写入）' : ''}\n`)
if (!valid.length) {
  console.log('没有需要导入的作品')
  process.exit(0)
}

const results = []
for (let i = 0; i < valid.length; i++) {
  const r = await createOne(valid[i])
  results.push({ id: valid[i].id, title: valid[i].title, likes: valid[i].likes, ...r })
  process.stdout.write(`  写入 ${i + 1}/${valid.length}${r.ok ? '' : ' ✗ ' + r.err}\n`)
}

const okList = results.filter((r) => r.ok)
const failList = results.filter((r) => !r.ok)
const report = {
  at: new Date().toISOString(),
  site: SITE,
  scan: SCAN,
  scanned: items.length,
  sort: SORT,
  limit: LIMIT,
  remoteTotal: total,
  picked: valid.length,
  imported: okList.length,
  failed: failList.length,
  items: results,
  failures: failList
}
const reportPath = path.join(__dirname, '..', '.tmp-codemao-report.json')
fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8')

console.log(`\n完成：成功 ${okList.length}，失败 ${failList.length}`)
if (failList.length) failList.slice(0, 10).forEach((f) => console.log(`  #${f.id} ${f.title} -> ${f.status} ${f.err}`))
console.log(`报告：${reportPath}`)
