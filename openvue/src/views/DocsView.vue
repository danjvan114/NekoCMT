<template>
  <div class="panel">
    <div class="panel-hd">接入文档</div>
    <div class="panel-bd doc">
      <p class="lead">
        开放平台负责「投递」，管理面板负责「审核」，两边读同一张表：提交后立刻出现在管理员的审核队列里，
        通过即上线，驳回时理由直接回显在「我的投递」里。
      </p>

      <h2>1. 投递流程</h2>
      <ol>
        <li>填写应用名、简介、分类，上传安装包或填写在线地址（二选一即可）。</li>
        <li>状态变为「待审核」，管理员在 <code>localhost:8899</code> 的作品审核里看到它。</li>
        <li>通过后状态变「已通过」，主站应用页、搜索、内容库同时可见。</li>
        <li>驳回时理由挂在列表里，改完保存即重新排队。</li>
      </ol>

      <h2>2. 状态说明</h2>
      <table class="tb mini-tb">
        <thead>
          <tr>
            <th style="width: 130px">状态</th>
            <th>含义</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><span class="tag t-pending">待审核</span></td>
            <td>在队列里等管理员处理，可以编辑</td>
          </tr>
          <tr>
            <td><span class="tag t-ok">已通过</span></td>
            <td>已上线，可下架；要改会重新进入待审</td>
          </tr>
          <tr>
            <td><span class="tag t-rejected">已驳回</span></td>
            <td>附驳回理由，改完重新提交会清掉理由</td>
          </tr>
          <tr>
            <td><span class="tag t-offline">已下架</span></td>
            <td>暂时从主站撤下，可重新上架</td>
          </tr>
        </tbody>
      </table>

      <h2>3. 字段要求</h2>
      <ul>
        <li>应用名 ≤ 120 字；简介 ≤ 4000 字，必填（审核依据）。</li>
        <li>完整包：安装包 ≤ 20MB，或给一个 http(s) 下载地址。</li>
        <li>iframe：必须给 http(s) 在线地址，作品详情页内嵌它。</li>
        <li>图标建议正方形，直接读原图上传，过大请先压缩。</li>
      </ul>

      <h2>4. 脚本投递</h2>
      <pre><code>{{ sample }}</code></pre>

      <h2>5. 注意事项</h2>
      <ul>
        <li>登录态复用主站的 HttpOnly cookie：在 <code>8897</code> 登录后打开开放平台即为登录状态。</li>
        <li>已上线的应用修改后要重新审核，避免换包绕过审核。</li>
        <li>删除是直接删记录，不是软删除，重新投递会拿到新的 wid。</li>
      </ul>
    </div>
  </div>
</template>

<script setup>
import { mainSite } from '../api'

const site = mainSite()

const sample = `# 提交（页面怎么提交，脚本就怎么调）
curl -X POST ${site}:8900/api/open/submissions \\
  -H "Content-Type: application/json" \\
  -H "Cookie: kehub_token=<登录 cookie>" \\
  -d '{
    "title": "我的启动器",
    "mode": "package",
    "about": "一句话说明它做什么",
    "cat": "other",
    "version": "1.0.0",
    "url": "https://example.com/app.zip"
  }'

# 查看自己的投递与审核状态
curl ${site}:8900/api/open/submissions \\
  -H "Cookie: kehub_token=<登录 cookie>"` 
</script>

<style scoped>
.doc {
  max-width: 820px;
  color: var(--c-sub);
}

.lead {
  margin: 0 0 20px;
  padding: 10px 12px;
  border-left: 3px solid var(--c-primary);
  background: #f4f8fe;
}

h2 {
  margin: 24px 0 10px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--c-border-l);
  color: var(--c-text);
  font-size: 14px;
}

ol,
ul {
  margin: 0;
  padding-left: 22px;
}

li {
  margin: 4px 0;
}

code {
  padding: 1px 4px;
  border: 1px solid var(--c-border-l);
  background: #fafafa;
  color: var(--c-text);
  font-family: Consolas, Menlo, monospace;
  font-size: 12px;
}

pre {
  margin: 0;
  padding: 12px;
  overflow-x: auto;
  border: 1px solid var(--c-border);
  background: #fafafa;
  color: var(--c-text);
}

pre code {
  padding: 0;
  border: 0;
  background: none;
  font-size: 12px;
  line-height: 1.6;
}

.mini-tb {
  margin-top: 4px;
}

.mini-tb td,
.mini-tb th {
  border: 1px solid var(--c-border-l);
}
</style>
