# KeHub 开放平台（openvue + openserver）

给开发者投递应用、给管理员审核应用的平台。和主站是两个前端工程、两个端口，但**同一个进程、同一个数据库**。

## 端口

| 端口 | 用途 |
| --- | --- |
| 8897 | 主站（前端 + `/api`） |
| 8899 | 管理员面板（作品审核在这一侧） |
| 8900 | 开放平台（openserver；`/api/open/*` + 托管 `openvue/dist`） |
| 5174 | 开放平台前端开发服务器（只在改 openvue 时用） |

`node server.js` 一起起 8897 / 8899 / 8900。改端口：`OPEN_PORT=8901 node server.js`。

## 依赖

- 后端：**零依赖**（`node:sqlite` + 原生 `http`），不用装任何东西。
- 前端：`cd openvue && npm i`（已装好：vue + vite + @vitejs/plugin-vue）。

## 开发

```bash
node server.js          # 根目录：8897 + 8899 + 8900

cd openvue
npm run dev             # http://localhost:5174，/openapi 代理到 8900/api/open
npm run build           # 产物 openvue/dist，由 openserver 自动托管
```

## 投递 → 审核怎么互通

投递**不另建表**，直接写主站的 `works`（`kind = app|web`，`status = pending`）：

1. 开发者在 8900 提交 → `works` 里多一条 pending 记录。
2. 管理员在 8899「作品审核 → 待审核」看到同一批数据（`/api/works?status=pending`）。
3. 通过 → `status = ok`，主站应用页 / 搜索 / 内容库立即可见，同时给作者发站内信。
4. 驳回 → `status = rejected` + `note`，开发者卡片下方直接显示理由。
5. 开发者改完保存 → 后端把状态打回 `pending` 并清空 `note`，重新排队。

已实测：投递 → 管理端可见 → 驳回带理由 → 开发者侧读到 `rejected` + 理由 → 修改后回到 `pending` 且理由清空 → 撤回删除记录。

## 前端路由（openvue）

页面就是路由，刷新、复制地址、后退键都能还原现场：

| 地址 | 页面 |
| --- | --- |
| `/` | 我的投递（列表，条件在 query 里） |
| `/?q=点猫&status=ok&mode=package&page=2&size=20` | 搜索 / 筛选 / 分页都是地址参数 |
| `/submit` | 新建投递 |
| `/submit/:wid` | 修改已有投递 |
| `/messages?type=system&page=2&size=50` | 站内消息 |
| `/docs` | 接入文档 |
| `/loginpage?from=/messages` | 未登录时的独立登录页，登录后回 `from` |

未登录访问任何后台地址都会 `replace` 到 `/loginpage?from=原地址`，登录成功后原路返回。

## 接口

### 1. 登录（和主站同一个用户中心，不另做表单）

开放平台**没有自己的账号密码表单**。打开时先问 `/me`：

- 主站登录过 → 命中同一份 HttpOnly cookie（cookie 只看主机名、不看端口），直接进；
- 没登录 → 弹主站同款登录弹窗（同一张头图 + 扫码登录 / 账号密码登录），点下去跳用户中心授权，
  授权完 cookie 落在同一主机名上，弹窗里轮询 `/me` 自己就闭上了。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/open/sso/config` | 转发主站 `/api/sso/config`；把浏览器的 hostname 一起带过去，回跳地址才和白名单一致 |
| GET | `/api/open/me` | 当前用户（uid / name / nick / avatar），未登录 401 |
| POST | `/api/open/auth/logout` | 删服务端 token + 清 cookie |

`auth/login`、`auth/register`、`auth/me` 仍然保留，供脚本联调使用，前端不再调它们——
前端自己收密码跟主站分叉，是上一版的问题。

⚠️ 主站和开放平台要用同一个主机名访问（都用 `localhost` 或都用 `127.0.0.1`），
混用会让 cookie 落在两个主机上，看起来就是「主站登录了这边没认到」。

### 2. 投递应用

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/open/submissions` | `mode=package`（上传完整包 / 给下载地址）或 `mode=iframe`（只给在线地址） |
| GET | `/api/open/submissions?q=&status=&mode=&page=&size=` | 我的投递；`q` 搜应用名或简介，`status` 待审/通过/驳回/下架，`mode` 形态，默认 10 条/页 |
| GET | `/api/open/submissions/:wid` | 单条 |

返回 `{ list, total, page, size }`，前端据此分页，不再一次拉全表。

`package` 允许 `fileData`（data URI，≤20MB）或 `url`；`iframe` 必须有 `url`，落库为 `kind=web`，`package` 为 `kind=app`。

### 3. 管理我的应用

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| PATCH | `/api/open/submissions/:wid` | 改信息 / 换包 / 换地址；改完一律回到 `pending` 重新审核 |
| POST | `/api/open/submissions/:wid/offline` | 下架（仅 `ok`）→ `status=offline`，主站立刻不可见 |
| POST | `/api/open/submissions/:wid/online` | 重新上架（仅 `offline`）→ `ok` |
| DELETE | `/api/open/submissions/:wid` | 删除记录，任何状态都允许 |

### 4. 站内消息

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/open/messages?type=all\|unread\|system\|...&page=&size=` | 列表 + 未读数，默认 20 条/页，返回 `{ list, total, page, size, unread }` |
| POST | `/api/open/messages/read` | `{ mid }` 单条已读，`{ type }` 按类型，`{}` 全部已读 |

两个都直接调用主站 `misc.msg` / `misc.read`，和主站收件箱是同一份数据。

### 预留

`/api/open/apps/*`、`/api/open/oauth/authorize`、`/api/open/oauth/token` 是应用凭证与 OAuth 授权码能力，前端暂未接入。

## 鉴权

不单独做账号，复用主站 `kehub_token`（HttpOnly，`Path=/`，同主机不区分端口）。
跨端口请求必须带 `credentials: 'include'`；openserver 只对 `localhost:5173 / 5174` 回显 `Access-Control-Allow-Origin` 并允许凭证。

## 还没做

- 审核通过后自动生成「已上线应用」的版本历史（当前只在首次投递时留一条）。
- 主站里的「已授权应用」管理页。
- 刷新令牌 / 撤销令牌接口。
