<template>
  <aside class="side">
    <!-- 最新公告 -->
    <section class="card">
      <h3 class="card-title">最新公告</h3>

      <ul class="news">
        <li v-for="n in NEWS" :key="n.date + n.title" class="news-item">
          <div class="news-line">
            <span v-if="n.top" class="flag">置顶</span>
            <span class="date">{{ n.date }}</span>
            <span class="news-title">{{ n.title }}</span>
          </div>
          <p v-if="n.det" class="news-det">{{ n.det }}</p>
        </li>
      </ul>
    </section>

    <!-- 活动 / 资助 -->
    <section class="card">
      <div class="jam-head">
        <span class="flag jam-flag">{{ JAM.bq }}</span>
        <span class="jam-sub">{{ JAM.sub }}</span>
      </div>

      <h3 class="jam-title">{{ JAM.name }}</h3>
      <p class="jam-det">{{ JAM.det }}</p>

      <a class="jam-link" :href="JAM.href || '#'" @click="onJamClick">
        {{ JAM.link }}
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M4.5 12h14" />
          <path d="m13 6.6 5.4 5.4L13 17.4" />
        </svg>
      </a>
    </section>
  </aside>
</template>

<script setup>
/* ===================== 右侧栏内容（只改这里） ===================== */

/* 最新公告：date 日期 / title 标题 / det 正文（可选）/ top 是否置顶（可选） */
const NEWS = [
  {
    top: true,
    date: '10-21',
    title: '社区进入发布阶段',
    det: '目前已经进入完全性质的生产环境了，欢迎投稿'
  },
  { date: '04-21', title: '重要通知，新的网址正在内测中' }
]

/* 活动卡：bq 小标签 / sub 副标题 / name 标题 / det 说明 / link 链接文案 / href 链接地址 */
const JAM = {
  bq: '温馨提醒',
  sub: '域名更换通知',
  name: '',
  det: '由于机器变迁，加上ipv6，域名可能有所变化，当前域名是1年的，未来可能会更换，请注意通知',
  link: '查看详情',
  href: 'https://nekocmt.pages.dev/'
}

/* ================================================================ */

function onJamClick(e) {
  if (!JAM.href || JAM.href === '#') e.preventDefault()
}
</script>

<style scoped>
.side {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.card {
  padding: 14px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 12px;
  background: rgb(var(--mdui-color-surface));
}

.card-title {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

/* ---------- 公告列表 ---------- */
.news {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.news-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.news-line {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.flag {
  flex: none;
  height: 18px;
  padding: 0 6px;
  display: inline-flex;
  align-items: center;
  border-radius: 5px;
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
  font-size: 11px;
  font-weight: 600;
  line-height: 1;
}

.date {
  flex: none;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
  font-variant-numeric: tabular-nums;
}

.news-title {
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.news-det {
  margin: 0;
  font-size: 12px;
  line-height: 1.65;
  color: rgb(var(--mdui-color-on-surface-variant));
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ---------- 活动卡 ---------- */
.jam-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.jam-flag {
  height: 20px;
  padding: 0 8px;
  border-radius: 6px;
  font-weight: 700;
}

.jam-sub {
  font-size: 13px;
  font-weight: 600;
  color: rgb(var(--mdui-color-on-surface));
}

.jam-title {
  margin: 10px 0 0;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.4;
  color: rgb(var(--mdui-color-on-surface));
}

.jam-det {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.65;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.jam-link {
  margin-top: 10px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 600;
  color: rgb(var(--mdui-color-primary));
  text-decoration: none;
}

.jam-link svg {
  width: 15px;
  height: 15px;
}

.jam-link:hover {
  text-decoration: underline;
}
</style>
