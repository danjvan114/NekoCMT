import http from 'http'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { handleAdmin, isAdminApi } from './api/admin.js'

/**
 * 管理员面板的服务端。
 *
 * 独立端口（默认 8899）—— 由 server.js 在同一个进程里一起监听，
 * 好处是共用同一个数据库连接，不会有跨进程写锁的问题；
 * 想单独跑也可以：node admin.js
 *
 * 页面就是同目录 admin/ 下的静态文件，接口在 /api/*，都不鉴权。
 */

const HERE = fileURLToPath(new URL('.', import.meta.url))
const ROOT = path.join(HERE, 'admin')

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
}

export function createAdminServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`)

    /* ---- 管理接口 ---- */
    if (isAdminApi(url.pathname)) {
      await handleAdmin(req, res, url)
      return
    }

    /* ---- 静态页：只认 admin/ 目录里的东西，挡住 ../ 穿越 ---- */
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.replace(/^\/+/, ''))
    const full = path.resolve(ROOT, rel)
    if (full !== ROOT && !full.startsWith(ROOT + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' })
      res.end('Forbidden')
      return
    }

    fs.readFile(full, (err, data) => {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
        res.end('Not Found')
        return
      }
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(full).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      })
      res.end(data)
    })
  })
}

/* 直接 node admin.js 跑：只起管理端，不碰 8897 那个前台服务 */
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const port = Number(process.env.ADMIN_PORT) || 8899
  createAdminServer().listen(port, () => {
    console.log(`Admin panel at http://localhost:${port}`)
  })
}
