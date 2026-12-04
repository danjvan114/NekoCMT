import { fail } from './util.js'
import * as auth from './auth.js'
import * as user from './user.js'
import * as work from './work.js'
import * as misc from './misc.js'
import * as sso from './sso.js'

/**
 * 路由表。命名规则：短、只有字母，层级用 / 分隔。
 * 值可以是函数，也可以是 { GET, POST } —— 同一个路径按方法走不同逻辑。
 */
const ROUTES = {
  /* 登录 / 会话 */
  'auth/register': auth.register, // POST 注册
  'auth/login': auth.login, //       POST 登录（用户名或昵称）
  'auth/logout': auth.logout, //     POST 退出
  'auth/me': auth.me, //             GET  当前用户 + 统计

  /* 用户中心（Neko SSO） */
  'sso/config': sso.config, //       GET  跳转参数（host / 回跳地址 / 要的字段）
  'sso/decode': sso.decode, //       POST 解开回调密文，换本站 token

  /* 用户 / 个人主页 */
  user: user.user, //                GET  看某人主页（?uid=，默认自己）
  'user/save': user.save, //         POST 改昵称/签名/简介/头图
  'user/avatar': user.avatar, //     POST 传头像（data URI）
  'user/cover': user.cover, //       POST 传头图（data URI）
  'user/follow': user.follow, //     POST 关注/取关
  'user/list': user.list, //         GET  关注列表 / 粉丝列表

  /* 作品：wid 组件、列表、上传、互动 */
  work: work.work, //                GET  带 wid 取单条，不带取列表
  'work/versions': work.versions, // GET  程序作品的版本历史（?wid=）
  'work/create': work.create, //     POST 投稿 / 新建
  'work/save': work.save, //         POST 编辑自己作品的信息
  'work/del': work.del, //           POST 删除自己的
  'report/create': work.report, //   POST 举报作品（可匿名）
  'work/like': work.like, //         POST 点赞（切换）
  'work/fav': work.fav, //           POST 收藏（切换）
  'work/view': work.view, //         POST 记一次浏览
  'work/comment': { GET: work.comment, POST: work.addComment },
  'work/clike': work.likeComment, //  POST 给评论点赞（切换）

  /* 市场：脚本上传（原始字节进 body，?name=user.js|cue.js，≤10MB） */
  'mkt/file': work.mktFile, //        POST → { url, name, size }

  /* 消息 */
  msg: misc.msg, //                  GET  消息列表
  'msg/read': misc.read, //          POST 标记已读
  'msg/del': misc.msgDel, //         POST 删除
  notice: misc.notice, //            GET  未读数（顶栏角标）

  /* 搜索 */
  search: misc.search, //            GET  ?q=&type=all|work|user&kind=web|app|js

  /* 下载记录 */
  down: misc.down, //                GET  列表
  'down/add': misc.addDown, //       POST 新增记录
  'down/retry': misc.retry, //       POST 重试
  'down/del': misc.downDel, //       POST 删除

  /* 图片上传：落盘后返回 /files 地址，供封面 / 头像等带进度上传 */
  upload: misc.upload, //            POST 图片 data URI → { url }

  /* 元信息：分类、排序、版本，前端不用写死 */
  meta: (req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(
      JSON.stringify({
        cats: ['game', 'anim', 'story', 'music', 'draw', 'math', 'science', 'other'],
        sorts: ['new', 'old', 'hot', 'like'],
        msgTypes: [
          'like',
          'comment',
          'reply',
          'follow',
          'mention',
          'chat',
          'system',
          'dynamic',
          'workroom'
        ],
        version: '0.1.0'
      })
    )
  }
}

/** 从 /api/xxx/yyy 里取出 xxx/yyy */
function nameOf(pathname) {
  return pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '')
}

/**
 * 处理一个 /api/* 请求。
 * 业务里 throw 出来的错误带 code，这里统一转成 JSON 响应，不让它把服务搞崩。
 */
export async function handle(req, res, url) {
  const name = nameOf(url.pathname)
  const hit = ROUTES[name]

  if (!hit) {
    fail(res, 404, `没有这个接口：${name || '(空)'}`)
    return
  }

  const fn = typeof hit === 'function' ? hit : hit[req.method]
  if (!fn) {
    fail(res, 405, `${name} 不支持 ${req.method}`)
    return
  }

  try {
    await fn(req, res, url)
  } catch (e) {
    if (res.writableEnded) return
    const code = e && e.code ? e.code : 500
    if (code >= 500) console.error(`[api] ${name}`, e)
    fail(res, code, (e && e.message) || '服务器出错了')
  }
}

/** 供 server.js 判断是不是 API 请求 */
export function isApi(pathname) {
  return pathname === '/api' || pathname.startsWith('/api/')
}
