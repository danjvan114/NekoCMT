<!--
  试玩页：/play/:wid
  ------------------------------------------------------------------
  整页只有 iframe，铺满视口，一条工具栏都不占地方。
  工具栏是「下拉式」的：从顶部按住往下拖才出来，浮在 iframe 上、
  半透明、不挤压画面，松手往上拖 / 等几秒自动收回。
  iframe 的 sandbox 规则和作品详情页保持一致，别在这里放宽。
-->
<template>
  <div class="play" :class="{ dragging }">
    <iframe
      v-if="url"
      :key="frameKey"
      class="frame"
      :src="url"
      :title="work ? work.title : '作品试玩'"
      referrerpolicy="no-referrer"
      allow="autoplay; fullscreen; gamepad"
      :sandbox="frameSandbox"
    ></iframe>

    <div v-else class="msg">
      <template v-if="loading">正在加载作品…</template>
      <template v-else>
        <b>{{ err || errText }}</b>
        <RouterLink v-if="work" class="msg-link" :to="`/work/${wid}`">去作品详情页</RouterLink>
      </template>
    </div>

    <!-- 顶部把手：按住往下拖可以拉出工具栏，点一下也能开合 -->
    <div class="grab" @pointerdown="onDown"></div>

    <!-- 下拉出来的工具栏：浮层，半透明，不占 iframe 空间 -->
    <header
      class="shade"
      :class="{ drag: dragging }"
      :style="{ transform: `translateY(${dy - H}px)` }"
      @pointerdown="onDown"
    >
      <button class="tb is-ico" type="button" aria-label="返回" title="返回" @click="back">
        <Icon class="tb-ico flip" name="chevron" />
      </button>

      <div class="who">
        <b class="title">{{ work ? work.title : '作品试玩' }}</b>
        <span v-if="work" class="sub">{{ work.sender || '匿名作者' }}</span>
      </div>

      <button v-if="url" class="tb is-ico" type="button" aria-label="重新加载" title="重新加载" @click="reload">
        <Icon class="tb-ico" name="refresh" />
      </button>
      <a v-if="url" class="tb is-ico" :href="url" target="_blank" rel="noopener" aria-label="新窗口打开" title="新窗口打开">
        <Icon class="tb-ico" name="link" />
      </a>
      <button v-if="url" class="tb is-ico" type="button" :aria-label="isFull ? '退出全屏' : '全屏'" :title="isFull ? '退出全屏' : '全屏'" @click="toggleFull">
        <Icon class="tb-ico" :name="isFull ? 'collapse' : 'expand'" />
      </button>
    </header>
  </div>
</template>

<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { api } from '../api'

const route = useRoute()
const router = useRouter()

const wid = computed(() => String(route.params.wid || ''))

const work = ref(null)
const loading = ref(true)
const err = ref('')

const url = computed(() => (work.value && work.value.url) || '')

/* 没有可内嵌地址时的说明：程序和脚本本来就下不了 / 跑不了 */
const errText = computed(() => {
  const w = work.value
  if (!w) return '作品加载失败'
  if (w.kind === 'js') return '这是市场脚本，没有可以在线试玩的页面'
  if (w.kind === 'app') return '这是程序作品，作者没有提供在线试玩'
  return '作者还没有填作品地址'
})

const frameKey = ref(0)
const isFull = ref(false)

async function load() {
  loading.value = true
  err.value = ''
  try {
    work.value = await api.work(wid.value)
  } catch (e) {
    work.value = null
    err.value = e.code === 404 ? '这件作品不存在或已被删除' : e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

watch(wid, load, { immediate: true })

/* iframe sandbox：跨域作品放开 allow-same-origin（否则第三方页面一读
   localStorage 就整页崩），同源作品不给 —— 同一套规则见 WorkDetailView */
const isCrossOrigin = computed(() => {
  const u = url.value
  if (!u) return false
  try {
    return new URL(u, location.href).origin !== location.origin
  } catch {
    return false
  }
})

const frameSandbox = computed(() => {
  const base =
    'allow-scripts allow-forms allow-popups allow-pointer-lock allow-orientation-lock allow-modals allow-downloads'
  return isCrossOrigin.value ? `${base} allow-same-origin allow-popups-to-escape-sandbox` : base
})

function reload() {
  frameKey.value += 1
}

/* ---------- 全屏 ---------- */
async function toggleFull() {
  if (document.fullscreenElement) {
    await document.exitFullscreen().catch(() => {})
    return
  }
  const el = document.documentElement
  await el.requestFullscreen().catch(() => {})
}

function onFsChange() {
  isFull.value = !!document.fullscreenElement
}

/* ---------- 下拉工具栏 ----------
   H 是工具栏高度：收起时整体平移到视口外（只剩顶边那条热区可抓），
   拖出多少就露多少，松手按过没过三分之一决定收 / 放。 */
const H = 60
const dy = ref(0) // 0 = 完全收起，H = 完全拉出
const dragging = ref(false)

let startY = 0
let startDy = 0
let moved = false
let hideTimer = 0
let capEl = null
let capId = null

function clearHide() {
  if (hideTimer) {
    clearTimeout(hideTimer)
    hideTimer = 0
  }
}

function scheduleHide() {
  clearHide()
  hideTimer = setTimeout(() => {
    if (!dragging.value) dy.value = 0
  }, 3600)
}

function onDown(e) {
  if (e.button !== undefined && e.button !== 0) return

  /* 点到按钮 / 链接上就什么都别做：一旦 setPointerCapture，
     后续 click 会被重定向到捕获元素身上，按钮就点不动了。 */
  const t = e.target
  if (t && t.closest && t.closest('button, a, input, textarea')) return

  clearHide()
  dragging.value = true
  moved = false
  startY = e.clientY
  startDy = dy.value

  /* 关键：把指针捕获在自己身上。不捕获的话，指针一移到 iframe 上，
     事件就被 iframe 的文档吃了，外面的 pointermove 全断，表现为「拉不动」。 */
  capEl = e.currentTarget
  capId = e.pointerId
  try {
    capEl.setPointerCapture(capId)
  } catch {
    /* 老浏览器 / 合成事件没有 capture，靠下面 iframe 关掉指针兜底 */
  }

  window.addEventListener('pointermove', onMove, { passive: false })
  window.addEventListener('pointerup', onUp)
  window.addEventListener('pointercancel', onUp)
}

function onMove(e) {
  if (!dragging.value) return
  e.preventDefault()
  const d = e.clientY - startY
  if (Math.abs(d) > 4) moved = true
  dy.value = Math.min(H, Math.max(0, startDy + d))
}

function onUp() {
  if (!dragging.value) return
  dragging.value = false
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onUp)

  if (capEl && capId !== null) {
    try {
      capEl.releasePointerCapture(capId)
    } catch {
      /* 已经释放过就算了 */
    }
  }
  capEl = null
  capId = null

  /* 没动过 = 点击：直接开合；动过就看拖过没过三分之一 */
  if (!moved) {
    dy.value = dy.value > 0 ? 0 : H
  } else {
    dy.value = dy.value > H / 3 ? H : 0
  }
  if (dy.value === H) scheduleHide()
}

/* 桌面端顺手：Esc 收起、滚轮上滑收起 */
function onKey(e) {
  if (e.key === 'Escape' && dy.value) dy.value = 0
}

onMounted(() => {
  document.addEventListener('fullscreenchange', onFsChange)
  window.addEventListener('keydown', onKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('fullscreenchange', onFsChange)
  window.removeEventListener('keydown', onKey)
  window.removeEventListener('pointermove', onMove)
  window.removeEventListener('pointerup', onUp)
  window.removeEventListener('pointercancel', onUp)
  clearHide()
})

/* 直接打开 /play/xxx 时没有上一页，退回详情页 */
function back() {
  if (window.history.state && window.history.state.back) router.back()
  else router.push(`/work/${wid.value}`)
}
</script>

<style scoped>
.play {
  position: fixed;
  inset: 0;
  background: #000;
  overflow: hidden;
}

.frame {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: #fff;
}

/* ---------- 顶部把手 ----------
   一小块热区，不横跨整条顶边（免得挡 iframe 里的操作），
   touch-action:none 才能让触摸拖动不被浏览器当成滚动。 */
.grab {
  position: absolute;
  left: 50%;
  top: 0;
  z-index: 30;
  width: 104px;
  height: 28px;
  margin-left: -52px;
  cursor: grab;
  touch-action: none;
}

.grab:active {
  cursor: grabbing;
}

/* 拖动期间把 iframe 的指针事件关掉：否则指针滑进 iframe 就被它的文档接管，
   pointermove 收不到，工具栏会卡在半路 */
.play.dragging .frame {
  pointer-events: none;
}

/* ---------- 下拉工具栏 ----------
   浮在 iframe 上方，半透明但不用模糊（站内一律不用 backdrop-filter）。
   iframe 内容不可控，所以固定一套「深底白字」，深浅主题都一样能看清。 */
.shade {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  z-index: 40;
  height: 60px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 12px 0;
  background: rgb(18 19 17 / 0.62);
  color: #f2f1ec;
  will-change: transform;
  transition: transform var(--mi-dur) var(--mi-ease);
  touch-action: none;
}

.shade.drag {
  transition: none;
}

.tb {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 36px;
  min-width: 36px;
  padding: 0 10px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 13px;
  text-decoration: none;
  cursor: pointer;
  transition: background-color var(--mi-dur-fast) linear;
}

.tb:hover {
  background: rgb(255 255 255 / 0.14);
}

.tb-ico {
  font-size: 18px;
}

.flip {
  transform: rotate(180deg);
}

.who {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding-left: 4px;
}

.title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 600;
}

.sub {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 11px;
  opacity: 0.6;
}

/* ---------- 提示 ---------- */
.msg {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  text-align: center;
  font-size: 14px;
  color: rgb(255 255 255 / 0.7);
}

.msg b {
  font-size: 15px;
  font-weight: 600;
  color: #fff;
}

.msg-link {
  color: var(--mi-accent-dark);
  font-size: 13px;
  text-decoration: none;
}
</style>
