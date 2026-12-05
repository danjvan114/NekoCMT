import http from 'http'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { handle, isApi } from './api/index.js'
import { createAdminServer } from './admin.js'
import { startOpenServer } from './openserver/index.js'
import { cfg } from './api/sso.js'
import { cdnOf } from './api/util.js'
// 落盘目录统一从 db.js 拿：那边认 KEHUB_DATA，这里别再自己拼一遍，
// 否则跑临时实例（KEHUB_DATA=xxx）时 /files 会指向另一个目录，图片全 404
import { FILES, MARKET } from './api/db.js'

const HERE = fileURLToPath(new URL('.', import.meta.url))

/** 端口：环境变量 > config.json > 8897 */
const PORT = Number(process.env.PORT) || cfg.port || 8897
/** 管理员面板的端口：独立开放，无需密码（只在同一个进程里多监听一个口） */
const ADMIN_PORT = Number(process.env.ADMIN_PORT) || cfg.adminPort || 8899
/** 前端构建产物 */
const ROOT = path.join(HERE, 'vue', 'dist')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8'
}

/* 开发时前端跑在 5173，这里放开 CORS；生产同源其实用不上 */
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization')
  res.setHeader('Access-Control-Max-Age', '86400')
}

/** 直接吐文件，找不到就给 404（不回退到 index.html） */
function serve(res, filePath, { cache = false, download = false } = {}) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
      return
    }
    const head = { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' }
    head['Cache-Control'] = cache ? 'public, max-age=31536000, immutable' : 'no-cache'
    if (download) head['Content-Disposition'] = `attachment; filename="${encodeURIComponent(path.basename(filePath))}"`
    res.writeHead(200, head)
    res.end(data)
  })
}

/** 把 /files/xxx 映射到磁盘，挡住 ../ 穿越 */
function fileOnDisk(urlPath) {
  return underDir(FILES, urlPath.replace(/^\/files\/?/, ''))
}

/** 把相对路径解析到 base 目录下，越界（../）返回 null */
function underDir(base, rel) {
  const r = decodeURIComponent(String(rel || ''))
  if (!r || r.includes('\0')) return null
  const full = path.resolve(base, r)
  const b = path.resolve(base)
  return full === b || full.startsWith(b + path.sep) ? full : null
}

/** 市场脚本：一律强制下载，绝不让浏览器当页面 / 脚本执行（上传内容是任意 JS） */
function serveMarketScript(res, filePath, wantName) {
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Not Found')
      return
    }
    // 下载文件名优先用 ?name=（user.js / cue.js），否则退回磁盘文件名
    const name = /^[A-Za-z0-9._-]{1,40}$/.test(String(wantName || ''))
      ? String(wantName)
      : path.basename(filePath)
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': `attachment; filename="${name}"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'Cache-Control': 'no-cache'
    })
    res.end(data)
  })
}

const server = http.createServer(async (req, res) => {
  cors(res)

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)
  const urlPath = url.pathname

  /* ---- 接口 ---- */
  if (isApi(urlPath)) {
    await handle(req, res, url)
    return
  }

  /* ---- 市场脚本（/market/xxx，强制下载） ---- */
  if (urlPath.startsWith('/market/')) {
    const full = underDir(MARKET, urlPath.slice('/market/'.length))
    if (!full) {
      res.writeHead(403)
      res.end('Forbidden')
      return
    }
    serveMarketScript(res, full, url.searchParams.get('name'))
    return
  }

  /* ---- 上传的文件 ---- */
  if (urlPath.startsWith('/files/')) {
    // 先看有没有 CDN 映射：命中就 302 过去，省本机带宽；没有再回退读本地文件
    let ckey = ''
    try {
      ckey = decodeURIComponent(urlPath.slice('/files/'.length))
    } catch {
      ckey = ''
    }
    const cdn = cdnOf(ckey)
    if (cdn) {
      // no-cache：重传会覆盖映射，别让浏览器把旧的重定向缓存死
      res.writeHead(302, { Location: cdn, 'Cache-Control': 'no-cache' })
      res.end()
      return
    }

    const full = fileOnDisk(urlPath)
    if (!full) {
      res.writeHead(403)
      res.end('Forbidden')
      return
    }
    serve(res, full, { cache: true, download: url.searchParams.get('dl') === '1' })
    return
  }

  /* ---- 前端静态资源 ---- */
  const full = path.resolve(ROOT, '.' + urlPath)
  const filePath =
    full === ROOT ? path.join(ROOT, 'index.html') : full.startsWith(ROOT + path.sep) ? full : path.join(ROOT, 'index.html')

  fs.readFile(filePath, (err, data) => {
    if (!err) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' })
      res.end(data)
      return
    }

    // SPA 回退：客户端路由（/messages、/profile 等）直接返回 index.html
    fs.readFile(path.join(ROOT, 'index.html'), (e2, html) => {
      if (e2) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Not Found')
        return
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      res.end(html)
    })
  })
})

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`)
})

/* 管理员面板：独立端口，和上面共用同一个进程 / 数据库连接 */
createAdminServer().listen(ADMIN_PORT, () => {
  console.log(`Admin panel at http://localhost:${ADMIN_PORT}`)
})

/* 开放平台：和主站同进程、同一个数据库，只是多监听一个口 */
const OPEN_PORT = Number(process.env.OPEN_PORT) || cfg.openPort || 8900
startOpenServer(OPEN_PORT)
