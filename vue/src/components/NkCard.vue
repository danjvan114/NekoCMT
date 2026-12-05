<template>
  <!-- 加载中：什么都不画，等数据到了一次性淡入，不要骨架屏 -->
  <template v-if="loading"></template>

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

  <!-- 正常：封面铺满，标题压在图上，悬停浮出数据栏 -->
  <article
    v-else
    ref="cardEl"
    class="nk-card is-link"
    :class="{ 'is-in': shown }"
    role="link"
    tabindex="0"
    :aria-label="data.title"
    @click="preview"
    @dblclick="open"
    @keydown.enter.prevent="open"
    @keydown.space.prevent="open"
  >
    <img
      v-if="coverSrc"
      class="cover"
      :src="coverSrc"
      :alt="data.title"
      loading="lazy"
      @error="onCoverError"
    />

    <!-- 底部渐变黑幕：把标题后面那块图压暗，白字才稳 -->
    <span class="scrim" aria-hidden="true"></span>

    <!-- 审核状态角标：只有作者自己看自己的主页时才会出现 -->
    <span v-if="data.status !== 'ok'" class="flag" :class="data.status">
      {{ data.status === 'pending' ? '审核中' : '未通过' }}
    </span>

    <h3 class="title" :title="data.title">{{ data.title }}</h3>

    <!-- 悬停出现的半白色栏：左边时间，右边浏览 / 赞 / 评论。
         时间上挂 tooltip，换行列出作者、投稿时间、各项数据 -->
    <div class="bar">
      <mi-tooltip class="bar-time-tip" follow>
        <span class="bar-time">{{ timeText }}</span>

        <template #content>
          <div class="tip-line">作者：{{ data.sender || '未知' }}</div>
          <div class="tip-line">投稿：{{ fullTime }}</div>
          <div class="tip-line">赞：{{ data.likes }}</div>
          <div class="tip-line">评论：{{ data.comments }}</div>
          <div class="tip-line">查看：{{ data.views }}</div>
        </template>
      </mi-tooltip>

      <span class="bar-stats">
        <span class="stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M8.4 4.8 16.2 12l-7.8 7.2z" />
          </svg>
          {{ data.views }}
        </span>
        <span class="stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20.2S3.8 15.4 3.8 9.6A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.2 2.9c0 5.8-8.2 10.6-8.2 10.6z" />
          </svg>
          {{ data.likes }}
        </span>
        <span class="stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.2 11.4a7.6 7.6 0 0 1-8.2 7.4 8.9 8.9 0 0 1-2.5-.35L4.6 20.2l1.3-3.7a7.2 7.2 0 0 1-1.9-5.1 7.6 7.6 0 0 1 8.2-7.4 7.6 7.6 0 0 1 8 7.4z" />
          </svg>
          {{ data.comments }}
        </span>
      </span>
    </div>
  </article>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { api } from '../api'
import { fromNow, dateTimeLabel } from '../utils/time'
import { useBackdrop } from '../composables/useBackdrop'

const { setBackdrop } = useBackdrop()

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

/* 实际显示的封面：加载失败会换成按 wid 生成的渐变图，
   单击放大背景时也要用同一张，所以单独存一份 */
const coverSrc = ref('')

watch(
  () => data.value.image,
  (v) => {
    coverSrc.value = v || ''
  }
)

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
let fallbackDone = false
function onCoverError() {
  if (fallbackDone) return
  fallbackDone = true
  coverSrc.value = gradient(data.value.wid || props.wid)
}

/* 单击：把这张封面放大成全站背景；双击仍是打开作品 */
function preview() {
  if (coverSrc.value) setBackdrop(coverSrc.value)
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

/* ===================== 入场动画 =====================
   骨架屏换成真卡片时淡入升起；同一行里的卡片按 DOM 顺序错开一点，
   看起来像「流」进来。序号在挂载后才量（父容器里数同样带 .nk-card 的兄弟），
   所以子组件不用额外传 index；错开最多算到第 12 张，免得滚到后面越等越久。 */
const cardEl = ref(null)
const shown = ref(false)

watch([loading, cardEl], async () => {
  if (loading.value || shown.value || !cardEl.value) return
  const el = cardEl.value
  const sibs = el.parentElement
    ? [...el.parentElement.children].filter((n) => n.classList?.contains('nk-card'))
    : []
  const order = Math.min(11, Math.max(0, sibs.indexOf(el)))
  el.style.setProperty('--i', String(order))
  await nextTick()
  requestAnimationFrame(() => {
    shown.value = true
  })
})

/* ===================== 展示用派生值 ===================== */
const timeText = computed(() => fromNow(data.value.publishedAt))
const fullTime = computed(() => dateTimeLabel(data.value.publishedAt))
</script>

<style scoped>
/* 图卡：封面按比例裁切铺满，文字直接压在上面 */
.nk-card {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 12px;
  background: var(--mi-color-surface-container);
  color: #fff;
  font-family: var(--mi-font);
  isolation: isolate;
}

.nk-card.is-link {
  cursor: pointer;
}

/* 真卡片出现：从下往上淡入，按兄弟顺序错开 45ms */
.nk-card.is-link {
  opacity: 0;
}

.nk-card.is-link.is-in {
  opacity: 1;
  animation: nk-in 340ms var(--mi-ease) both;
  animation-delay: calc(var(--i, 0) * 45ms);
}

@keyframes nk-in {
  from {
    opacity: 0;
    transform: translateY(12px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

.nk-card.is-link:focus-visible {
  outline: 2px solid var(--mi-color-primary);
  outline-offset: 2px;
}

/* object-fit: cover —— 等比缩放到填满，多余部分裁掉，绝不拉伸 */
.cover {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

/* ---------- 标题 ---------- */
.title {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 11px;
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.35;
  color: #fff;
  /* 纯白字压图必须给一点阴影，否则浅色封面直接看不清 */
  text-shadow: 0 1px 4px rgb(0 0 0 / 0.55);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

/* ---------- 悬停数据栏 ---------- */
.bar {
  position: absolute;
  left: 0;
  right: 0;
  /* 往下探 1px 让父层去裁：底部那圈圆角的抗锯齿就不会把封面暗色混进来。
     不加这两行，圆角弧线上会出现一圈发黑的细边。 */
  bottom: -1px;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 37px;
  padding: 0 12px 1px;
  /* 圆角是父层裁的，栏自己是方的；贴一条同样的底圆角，弧线就干净了 */
  border-radius: 0 0 12px 12px;
  background: rgb(255 255 255 / 0.9);
  color: #1a1a1a;
  font-size: 12px;
  opacity: 0;
  /* 从栏自身高度处滑上来；卡片 overflow:hidden，起点天然被裁在下面 */
  transform: translateY(100%);
  pointer-events: none;
  transition: opacity var(--mi-dur-fast) var(--mi-ease),
    transform var(--mi-dur-fast) var(--mi-ease);
}

.nk-card:hover .bar,
.nk-card:focus-visible .bar {
  opacity: 1;
  transform: translateY(0);
  /* 栏浮出来之后要能接住鼠标，否则时间上的 tooltip 触发不到 */
  pointer-events: auto;
  user-select: none;
}

/* 栏升起来时把标题整体顶上去，让开 36px 的栏高 */
.nk-card:hover .title,
.nk-card:focus-visible .title {
  transform: translateY(-36px);
}

.title {
  transition: transform var(--mi-dur-fast) var(--mi-ease);
}

/* ---------- 底部渐变黑幕 ----------
   高度按像素给（不按百分比），这样小卡片和大卡片的压暗强度一致：
   0~36px 最重（常态标题所在带），往上逐级衰减到 110px 全透明。
   悬停时标题上移 36px，正好落在还剩 0.40 黑的区间，白字依旧立得住。 */
.scrim {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 110px;
  max-height: 100%;
  pointer-events: none;
  background: linear-gradient(
    to top,
    rgb(0 0 0 / 0.82) 0,
    rgb(0 0 0 / 0.64) 36px,
    rgb(0 0 0 / 0.40) 82px,
    rgb(0 0 0 / 0) 110px
  );
}

.bar-time-tip {
  flex: none;
}

.bar-time {
  color: #5f5f5f;
}

/* tooltip 里的每一行 */
.tip-line {
  white-space: pre;
  line-height: 1.55;
}

.bar-stats {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 12px;
  flex: none;
  color: #3d3d3d;
}

.stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.stat svg {
  width: 13px;
  height: 13px;
  flex: none;
}

/* ---------- 审核角标 ---------- */
.flag {
  position: absolute;
  top: 8px;
  left: 8px;
  padding: 2px 8px;
  border-radius: var(--mi-radius-xs);
  font-size: 11px;
  font-weight: 700;
  color: #fff;
}
.flag.pending {
  background: #a07800;
}
.flag.rejected {
  background: #b42828;
}

/* ---------- 错误态 ---------- */
.is-error {
  aspect-ratio: 16 / 9;
  display: grid;
  place-items: center;
  border: 1px solid var(--mi-color-outline-variant);
  color: var(--mi-color-on-surface-variant);
}

.err-body {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.err-body svg {
  width: 20px;
  height: 20px;
}

/* ---------- 触屏没有 hover：数据栏常驻，标题上移 ---------- */
@media (hover: none) {
  .bar {
    opacity: 1;
    transform: none;
    transition: none;
    pointer-events: auto;
  }
  .title {
    bottom: 47px;
    transform: none;
    transition: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .bar,
  .title {
    transition: none;
  }
  .nk-card.is-link.is-in {
    animation: none;
  }
}
</style>
