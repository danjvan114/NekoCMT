'use strict'
/**
 * kehubNew2 发行更新脚本。
 *
 * 用法（在编译完前端之后跑）：
 *   node update.mjs
 *
 * 把「能运行的最小集合」同步进 release/ 目录，覆盖式更新：
 *   server.js  admin.js  package.json  api/  admin/  vue/dist/
 * config.json 只在 release/ 里还没有时才写入（保留服务器上已有的，
 * 免得更新把线上的 SSO 密钥 / 端口冲掉）。
 * data/ 永远不复制（运行时自动建库 + 含本地数据）。
 */
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const ROOT = path.dirname(fileURLToPath(import.meta.url)) // 脚本所在 = 项目根
const RELEASE = path.join(ROOT, 'release')

// 每次更新都覆盖的条目（文件或目录）
const ITEMS = ['server.js', 'admin.js', 'package.json', 'api', 'admin', 'vue/dist']
// 仅首次写入、之后保留目标已有的条目（部署相关，别冲掉）
const PRESERVE = ['config.json']

const SKIP = new Set(['node_modules', '.cache', '.git'])

function wipe(p) {
  // 安全删除 shim 在某些环境会失败，失败就忽略，后面用覆盖式复制兜底
  try {
    fs.rmSync(p, { recursive: true, force: true })
  } catch {
    /* ignore */
  }
}

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.copyFileSync(src, dest)
}

function copyTree(src, dest) {
  const st = fs.statSync(src)
  if (st.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true })
    for (const name of fs.readdirSync(src)) {
      if (SKIP.has(name)) continue
      copyTree(path.join(src, name), path.join(dest, name))
    }
  } else {
    copyFile(src, dest)
  }
}

console.log(`→ 发行目录：${RELEASE}`)
fs.mkdirSync(RELEASE, { recursive: true })

for (const item of ITEMS) {
  const src = path.join(ROOT, item)
  const dest = path.join(RELEASE, item)
  if (!fs.existsSync(src)) {
    console.log(`  跳过（项目里不存在）：${item}`)
    continue
  }
  // 目录先清再拷，避免旧哈希资源残留
  try {
    if (fs.statSync(src).isDirectory()) wipe(dest)
  } catch {
    /* ignore */
  }
  copyTree(src, dest)
  console.log(`  ✓ ${item}`)
}

for (const item of PRESERVE) {
  const src = path.join(ROOT, item)
  const dest = path.join(RELEASE, item)
  if (!fs.existsSync(src)) continue
  if (fs.existsSync(dest)) {
    console.log(`  ⊘ 保留已有（不覆盖）：${item}`)
    continue
  }
  copyFile(src, dest)
  console.log(`  ✓ ${item}（首次）`)
}

console.log('\n完成。release/ 当前内容：')
for (const f of fs.readdirSync(RELEASE).sort()) console.log('   ' + f)
console.log('\n注意：data/ 不会被复制（运行时自动建库）；更新线上服务器时别拿本机 data/ 去覆盖。')
