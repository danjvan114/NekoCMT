<template>
  <!-- 加载中 -->
  <article v-if="loading" class="nk-card is-skeleton" aria-busy="true">
    <div class="cover sk"></div>
    <div class="body">
      <div class="sk" style="height: 17px; width: 88%"></div>
      <div class="sk" style="height: 17px; width: 60%"></div>
      <div class="sk" style="height: 14px; width: 52%"></div>
      <div class="sk" style="height: 14px; width: 38%"></div>
      <div class="sk" style="height: 22px; width: 76px"></div>
    </div>
  </article>

  <!-- 出错 -->
  <article v-else-if="error" class="nk-card is-error">
    <div class="err-body">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.8v5.4M12 16.2h.01" />
      </svg>
      <span>{{ error }}</span>
    </div>
  </article>

  <!-- 正常 -->
  <article
    v-else
    class="nk-card is-link"
    role="link"
    tabindex="0"
    :aria-label="data.title"
    @click="open"
    @keydown.enter.prevent="open"
    @keydown.space.prevent="open"
  >
    <div class="cover">
      <img
        v-if="data.image"
        :src="data.image"
        :alt="data.title"
        loading="lazy"
        @error="onCoverError"
      />
      <!-- 审核状态角标：只有作者自己看自己的主页时才会出现 -->
      <span v-if="data.status !== 'ok'" class="flag" :class="data.status">
        {{ data.status === 'pending' ? '审核中' : '未通过' }}
      </span>
    </div>

    <div class="body">
      <h3 class="title" :title="data.title">{{ data.title }}</h3>

      <!-- 发送者 + 时间 -->
      <div class="meta">
        <img v-if="data.senderAvatar" class="sender-avatar" :src="data.senderAvatar" alt="" />
        <span v-else class="sender-avatar" :style="{ background: avatarColor }" aria-hidden="true">{{ avatarChar }}</span>
        <span class="sender">{{ data.sender }}</span>
        <span class="sep">·</span>
        <span class="time">{{ timeText }}</span>
        <template v-if="data.edited">
          <span class="sep">·</span>
          <span class="time">已编辑</span>
        </template>
      </div>

      <!-- 浏览 / 点赞 / 评论 -->
      <div class="stats">
        <span class="stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M8.4 4.8 16.2 12l-7.8 7.2z" />
          </svg>
          {{ data.views }}
        </span>
        <span class="stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20.2S3.8 15.4 3.8 9.6A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.2 2.9c0 5.8-8.2 10.6-8.2 10.6z" />
          </svg>
          {{ data.likes }}
        </span>
        <span class="stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.2 11.4a7.6 7.6 0 0 1-8.2 7.4 8.9 8.9 0 0 1-2.5-.35L4.6 20.2l1.3-3.7a7.2 7.2 0 0 1-1.9-5.1 7.6 7.6 0 0 1 8.2-7.4 7.6 7.6 0 0 1 8 7.4z" />
          </svg>
          {{ data.comments }}
        </span>
      </div>

      <!-- 标签 -->
      <div v-if="data.tags.length" class="tags">
        <span v-for="tag in data.tags" :key="tag.name" class="tag">
          <span class="tag-mark" :style="{ background: tag.color || '#9aa0a6' }" aria-hidden="true"></span>
          {{ tag.name }}
        </span>
      </div>
    </div>
  </article>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { fromNow } from '../utils/time'

const props = defineProps({
  /** 作品 id，组件据此拉取内容 */
  wid: { type: [String, Number], required: true }
})

/* 点卡片进作品详情页 */
const router = useRouter()

function open() {
  const wid = data.value.wid || props.wid
  if (wid) router.push(`/work/${wid}`)
}

/* ===================== 数据来源 =====================
   按 wid 找 GET /api/work?wid=。接口字段和 normalize() 基本同名，
   万一以后字段改了，只改 normalize() 里的映射即可，模板不用动。 */

const loading = ref(true)
const error = ref('')
const data = ref(emptyData())

function emptyData() {
  return {
    wid: '',
    title: '',
    image: '',
    sender: '',
    senderAvatar: '',
    publishedAt: Date.now(),
    edited: false,
    views: 0,
    likes: 0,
    comments: 0,
    status: 'ok',
    tags: []
  }
}

/* 把接口返回的原始对象映射成组件内部结构 */
function normalize(raw, wid) {
  return {
    wid: raw.wid ?? raw.id ?? wid,
    title: raw.title ?? raw.name ?? '',
    image: raw.image ?? raw.cover ?? raw.thumbnail ?? '',
    sender: raw.sender ?? raw.author ?? raw.user ?? raw.username ?? '',
    senderAvatar: raw.senderAvatar ?? raw.avatar ?? '',
    publishedAt: raw.publishedAt ?? raw.createdAt ?? raw.time ?? Date.now(),
    edited: Boolean(raw.edited),
    views: raw.views ?? raw.viewCount ?? 0,
    likes: raw.likes ?? raw.likeCount ?? 0,
    comments: raw.comments ?? raw.commentCount ?? 0,
    // 只有「自己看自己的主页」才会出现非 ok 的值（别人看不到没过审的作品）
    status: raw.status || 'ok',
    tags: raw.tags ?? []
  }
}

async function load(wid) {
  loading.value = true
  error.value = ''
  try {
    data.value = normalize(await api.work(wid), wid)
  } catch (e) {
    error.value = e.code === 404 ? '内容不存在' : '内容加载失败'
    console.warn('[nk-card] load failed:', e)
  } finally {
    loading.value = false
  }
}

watch(() => props.wid, (wid) => load(wid), { immediate: true })

/* 封面挂了就退回按 wid 生成的渐变图（data URI，不依赖网络） */
function onCoverError(e) {
  const img = e.target
  if (img.dataset.fallback) return
  img.dataset.fallback = '1'
  img.src = gradient(data.value.wid)
}

function gradient(seed) {
  const hue = (hash(seed) * 137.508) % 360
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="hsl(${hue},68%,64%)"/>` +
    `<stop offset="1" stop-color="hsl(${(hue + 52) % 360},68%,42%)"/>` +
    `</linearGradient></defs>` +
    `<rect width="640" height="360" fill="url(#g)"/>` +
    `</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function hash(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0
  return h
}

/* ===================== 展示用派生值 ===================== */
const avatarChar = computed(() => (data.value.sender || '?').trim().charAt(0))
const avatarColor = computed(() => `hsl(${(hash(data.value.sender || 'x') * 137.508) % 360}, 55%, 48%)`)

const timeText = computed(() => fromNow(data.value.publishedAt))
</script>

<style scoped>
/* 全部走 mdui 设计令牌，跟随 setColorScheme / 浅深色切换 */
.nk-card {
  display: flex;
  flex-direction: column;
  background: rgb(var(--mdui-color-surface));
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 12px;
  overflow: hidden;
  color: rgb(var(--mdui-color-on-surface));
  font-size: 13px;
}

/* 可点进详情页：给一点悬停反馈，不然没人知道能点 */
.nk-card.is-link {
  cursor: pointer;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}

.nk-card.is-link:hover {
  border-color: rgb(var(--mdui-color-primary));
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
}

.nk-card.is-link:focus-visible {
  outline: 2px solid rgb(var(--mdui-color-primary));
  outline-offset: 2px;
}

/* ---------- 封面 ---------- */
/* 图片必须脱离文档流（absolute），否则它的固有比例会反过来撑高容器，
   aspect-ratio 就失效了 —— 同一行卡片会被网格拉齐到最高的那张，底部空一截 */
.cover {
  position: relative;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: rgb(var(--mdui-color-surface-container));
}

/* 审核状态角标（审核中 / 未通过） */
.flag {
  position: absolute;
  top: 8px;
  left: 8px;
  z-index: 1;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  backdrop-filter: blur(4px);
}

.flag.pending {
  background: rgba(160, 120, 0, 0.92);
}

.flag.rejected {
  background: rgba(180, 40, 40, 0.92);
}

.cover img {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* ---------- 内容 ---------- */
.body {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px 12px;
}

.title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  /* 固定两行高度，让同一行的卡片底部对齐 */
  min-height: 2.8em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* 发送者 + 时间 */
.meta {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.sender-avatar {
  width: 16px;
  height: 16px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  font-size: 10px;
  line-height: 1;
  object-fit: cover;
  user-select: none;
}

.sender {
  color: rgb(var(--mdui-color-on-surface));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sep {
  opacity: 0.5;
}

.time {
  flex: none;
  white-space: nowrap;
}

/* 浏览 / 点赞 / 评论 */
.stats {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.stat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.stat svg {
  width: 14px;
  height: 14px;
  flex: none;
}

/* 标签 */
.tags {
  /* 内容不足时标签贴底，卡片被拉高也不会散架 */
  margin-top: auto;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  background: rgb(var(--mdui-color-surface-container));
  font-size: 12px;
}

.tag-mark {
  width: 14px;
  height: 14px;
  flex: none;
  border-radius: 3px;
}

/* ---------- 骨架屏 ---------- */
.sk {
  border-radius: 6px;
  background: rgb(var(--mdui-color-surface-container));
  animation: nk-pulse 1.4s ease-in-out infinite;
}

.is-skeleton .cover.sk {
  border-radius: 0;
}

@keyframes nk-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.5;
  }
}

/* ---------- 错误态 ---------- */
.is-error {
  min-height: 160px;
}

.err-body {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.err-body svg {
  width: 22px;
  height: 22px;
}
</style>
