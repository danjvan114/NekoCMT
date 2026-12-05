<template>
  <span
    ref="triggerEl"
    class="mi-tooltip"
    @mouseenter="onEnter"
    @mouseleave="hide"
    @mousemove="onMove"
    @focusin="onEnter"
    @focusout="hide"
  >
    <slot />
  </span>

  <!-- 面板挂到 body 上，避免被父级的 overflow 裁掉 -->
  <Teleport to="body">
    <Transition :css="!follow">
      <div
        v-if="visible"
        ref="tipEl"
        class="mi-tip"
        role="tooltip"
        :style="{ top: `${pos.top}px`, left: `${pos.left}px` }"
      >
        <slot name="content">{{ text }}</slot>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, nextTick } from 'vue'

const props = defineProps({
  /** 提示文字，也可以改用 #content 插槽 */
  text: { type: String, default: '' },
  /** 方位：top / bottom / left / right（follow 模式下忽略） */
  placement: {
    type: String,
    default: 'top',
    validator: (v) => ['top', 'bottom', 'left', 'right'].includes(v)
  },
  /** 悬停多久才出现，单位 ms；0 表示立刻出现 */
  delay: { type: Number, default: 0 },
  /** 关闭（比如按钮本身已经带了文字说明） */
  disabled: { type: Boolean, default: false },
  /** 跟着鼠标走，像 MC 那样贴在手边；同时关掉淡入淡出 */
  follow: { type: Boolean, default: false }
})

const GAP_X = 14 // 跟随模式下，面板在光标右侧留的距离
const GAP_Y = 18 // 以及在光标下方留的距离

const triggerEl = ref(null)
const tipEl = ref(null)
const visible = ref(false)
const pos = ref({ top: 0, left: 0 })

let timer = 0
let anchor = null // 非跟随模式：展开时记下目标矩形，滚动时用它重算

function onEnter(e) {
  if (props.disabled) return
  clearTimeout(timer)

  /* 跟随模式：先按光标位置摆好，第一帧就在正确的位置，不会闪一下左上角 */
  if (props.follow && e && typeof e.clientX === 'number') {
    pos.value = { top: e.clientY + GAP_Y, left: e.clientX + GAP_X }
  }

  if (props.delay <= 0) return show()
  timer = setTimeout(show, props.delay)
}

async function show() {
  if (!triggerEl.value) return

  if (!props.follow) {
    const r = triggerEl.value.getBoundingClientRect()
    anchor = { top: r.top, left: r.left, width: r.width, height: r.height }
  }

  visible.value = true
  await nextTick()
  place()

  if (!props.follow) {
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
  }
}

/* 面板尺寸要等挂载后才知道，所以移动时重新夹一次视口 */
function onMove(e) {
  if (!props.follow || !visible.value) return
  pos.value = { top: e.clientY + GAP_Y, left: e.clientX + GAP_X }
  place()
}

function hide() {
  clearTimeout(timer)
  visible.value = false
  anchor = null
  window.removeEventListener('scroll', place, true)
  window.removeEventListener('resize', place)
}

function place() {
  const tip = tipEl.value
  if (!tip) return

  const w = tip.offsetWidth
  const h = tip.offsetHeight
  const vw = window.innerWidth
  const vh = window.innerHeight

  if (props.follow) {
    /* 贴右 / 贴下时翻到光标另一侧，跟 MC 一样不让面板出屏 */
    let x = pos.value.left
    let y = pos.value.top
    if (x + w > vw - 4) x = pos.value.left - w - GAP_X * 2
    if (y + h > vh - 4) y = pos.value.top - h - GAP_Y * 2
    pos.value = {
      left: Math.max(4, Math.min(x, vw - w - 4)),
      top: Math.max(4, Math.min(y, vh - h - 4))
    }
    return
  }

  if (!anchor) return
  const { top, left, width, height } = anchor
  let x = 0
  let y = 0

  if (props.placement === 'top') {
    x = left + width / 2 - w / 2
    y = top - h - 8
  } else if (props.placement === 'bottom') {
    x = left + width / 2 - w / 2
    y = top + height + 8
  } else if (props.placement === 'left') {
    x = left - w - 8
    y = top + height / 2 - h / 2
  } else {
    x = left + width + 8
    y = top + height / 2 - h / 2
  }

  pos.value = {
    left: Math.min(Math.max(4, x), Math.max(4, vw - w - 4)),
    top: Math.min(Math.max(4, y), Math.max(4, vh - h - 4))
  }
}
</script>

<style scoped>
.mi-tooltip {
  display: inline-flex;
  min-width: 0;
}

/* MC 风格：小字号、窄内边距、直角偏方的小圆角、不透明底、无阴影无模糊 */
.mi-tip {
  position: fixed;
  z-index: 3000;
  max-width: 280px;
  padding: 3px 6px;
  border-radius: 2px;
  background: var(--mi-color-inverse-surface);
  color: var(--mi-color-inverse-on-surface);
  font-family: var(--mi-font);
  font-size: 12px;
  line-height: 1.45;
  white-space: normal;
  word-break: break-word;
  pointer-events: none;
}

/* 非跟随模式才有的淡入；跟随模式在模板里直接 :css="false"，一点过渡都不给 */
.mi-tip-enter-active,
.mi-tip-leave-active {
  transition: opacity var(--mi-dur-fast) var(--mi-ease);
}

.mi-tip-enter-from,
.mi-tip-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .mi-tip-enter-active,
  .mi-tip-leave-active {
    transition: none;
  }
}
</style>
