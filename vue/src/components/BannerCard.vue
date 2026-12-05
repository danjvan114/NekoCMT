<template>
  <!-- 官方动态卡片：规格与游戏卡片一致（16:9 图卡 + 悬停数据栏） -->
  <article
    class="bc-card"
    role="link"
    tabindex="0"
    :aria-label="item.name"
    @click="preview"
    @mouseenter="measure"
    @dblclick="runAction"
    @keydown.enter.prevent="runAction"
    @keydown.space.prevent="runAction"
  >
    <img
      v-if="item.pic"
      class="cover"
      :src="item.pic"
      :alt="item.name"
      loading="lazy"
    />

    <!-- 底部渐变黑幕：把标题后面那块图压暗，白字才稳 -->
    <span class="scrim" aria-hidden="true"></span>

    <h3 class="title" :title="item.name">{{ item.name }}</h3>

    <!-- 悬停浮出的半白色栏：左边简介，右边打开提示。
         简介被省略号截断时，鼠标放上去用 tooltip 显示全文 -->
    <div class="bar">
      <mi-tooltip
        class="bar-tip"
        follow
        :text="item.det"
        :disabled="!clipped"
      >
        <span ref="textEl" class="bar-text">{{ item.det }}</span>
      </mi-tooltip>

      <span class="bar-go">
        打开
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M13.6 5.4h5v5" />
          <path d="M18.4 5.6 10 14" />
          <path d="M17 13.4v4.2a1.4 1.4 0 0 1-1.4 1.4H6.4A1.4 1.4 0 0 1 5 17.6V8.4A1.4 1.4 0 0 1 6.4 7h4.2" />
        </svg>
      </span>
    </div>
  </article>
</template>

<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useBackdrop } from '../composables/useBackdrop'

const props = defineProps({
  /** banners.js 里的一项 */
  item: { type: Object, required: true }
})

const router = useRouter()
const { setBackdrop } = useBackdrop()

/* 简介是否被省略号截断：截断了才弹 tooltip，没截断就不打扰 */
const textEl = ref(null)
const clipped = ref(false)

function measure() {
  const el = textEl.value
  if (el) clipped.value = el.scrollWidth > el.clientWidth + 1
}

/* 单击把封面放大成全站背景 */
function preview() {
  if (props.item?.pic) setBackdrop(props.item.pic)
}

/* 执行数据里写的 js，写法与原来的 banner 一致 */
function runAction() {
  const js = props.item?.js
  if (!js) return

  if (typeof js === 'function') {
    js({ router, slide: props.item })
    return
  }

  try {
    // eslint-disable-next-line no-new-func
    new Function('ctx', js)({ router, slide: props.item })
  } catch (e) {
    console.warn('[banner-card] js 执行失败：', e)
  }
}
</script>

<style scoped>
/* 以下尺寸、圆角、字号全部对齐 NkCard，两处混排看不出差别 */
.bc-card {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  border-radius: 12px;
  background: var(--mi-color-surface-container);
  color: #fff;
  font-family: var(--mi-font);
  isolation: isolate;
  cursor: pointer;
}

.bc-card:focus-visible {
  outline: 2px solid var(--mi-color-primary);
  outline-offset: 2px;
}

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
  text-shadow: 0 1px 4px rgb(0 0 0 / 0.55);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  transition: transform var(--mi-dur-fast) var(--mi-ease);
}

/* ---------- 底部渐变黑幕（与 NkCard 同参数） ---------- */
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

/* ---------- 悬停数据栏 ---------- */
.bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 37px;
  padding: 0 12px 1px;
  border-radius: 0 0 12px 12px;
  background: rgb(255 255 255 / 0.9);
  color: #1a1a1a;
  font-size: 12px;
  opacity: 0;
  transform: translateY(100%);
  pointer-events: none;
  transition: opacity var(--mi-dur-fast) var(--mi-ease),
    transform var(--mi-dur-fast) var(--mi-ease);
}

.bc-card:hover .bar,
.bc-card:focus-visible .bar {
  opacity: 1;
  transform: translateY(0);
  /* 栏浮出来之后要能接住鼠标，否则里面的 tooltip 永远触发不到 */
  pointer-events: auto;
  user-select: none;
}

.bc-card:hover .title,
.bc-card:focus-visible .title {
  transform: translateY(-36px);
}

/* tooltip 包了一层，得让它自己撑开剩余宽度，简介才能正常省略 */
.bar-tip {
  flex: 1 1 auto;
  min-width: 0;
}

.bar-text {
  flex: 1 1 auto;
  min-width: 0;
  color: #5f5f5f;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bar-go {
  flex: none;
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: #3d3d3d;
}

.bar-go svg {
  width: 13px;
  height: 13px;
}

/* 触屏没有 hover：数据栏常驻，标题上移 */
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
}
</style>
