<!--
  mi-menu —— 下拉菜单
  ------------------------------------------------------------------
  items  [{ key, label, icon?, danger?, disabled?, divider? }]
  align  面板对齐方向：start 左对齐 / end 右对齐（头像菜单用 end）

  <mi-menu :items="items" align="end" width="208px" @select="onSelect">
    <template #trigger><button class="avatar">…</button></template>
    <template #item="{ item }"><Icon :name="item.icon" />{{ item.label }}</template>
  </mi-menu>

  面板 teleport 到 body 并用 fixed 定位：顶栏这种 overflow:hidden 的容器里也不会被裁掉。
-->
<template>
  <span ref="rootEl" class="mi-menu" @click="toggle">
    <slot name="trigger" />
  </span>

  <Teleport to="body">
    <div
      v-if="open"
      ref="panelEl"
      class="mi-menu__panel"
      :style="{ top: `${pos.top}px`, left: `${pos.left}px`, width: width || null }"
      role="menu"
    >
      <template v-for="it in items" :key="it.key">
        <div v-if="it.divider" class="mi-menu__divider" role="separator" />

        <button
          v-else
          class="mi-menu__item"
          :class="{ 'is-danger': it.danger }"
          type="button"
          role="menuitem"
          :disabled="it.disabled"
          @click.stop="select(it)"
        >
          <slot name="item" :item="it">
            <span class="mi-menu__label">{{ it.label }}</span>
          </slot>
        </button>
      </template>
    </div>
  </Teleport>
</template>

<script setup>
import { onBeforeUnmount, nextTick, ref } from 'vue'

const props = defineProps({
  items: { type: Array, default: () => [] },
  align: {
    type: String,
    default: 'end',
    validator: (v) => ['start', 'end'].includes(v)
  },
  /** 面板宽度，留空按内容自适应 */
  width: { type: String, default: '' },
  /** 关掉后点触发器不会弹（比如未登录时点头像要弹登录框而不是菜单） */
  disabled: Boolean
})

const emit = defineEmits(['select', 'open', 'close'])

const open = ref(false)
const rootEl = ref(null)
const panelEl = ref(null)
const pos = ref({ top: 0, left: 0 })

let anchor = null
const GAP = 8

function toggle() {
  if (props.disabled) return
  open.value ? close() : openMenu()
}

function openMenu() {
  if (!rootEl.value) return
  const r = rootEl.value.getBoundingClientRect()
  anchor = { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
  open.value = true

  nextTick(() => {
    place()
    document.addEventListener('pointerdown', onDocPointer, true)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
  })

  emit('open')
}

function close() {
  if (!open.value) return
  open.value = false
  anchor = null
  document.removeEventListener('pointerdown', onDocPointer, true)
  document.removeEventListener('keydown', onKey)
  window.removeEventListener('scroll', place, true)
  window.removeEventListener('resize', place)
  emit('close')
}

function select(item) {
  if (item.disabled) return
  emit('select', item)
  close()
}

/* 面板尺寸要挂载后才知道，所以定位单独走一次；
   每次定位都重新读一次触发器的位置，页面滚动后菜单不会跟按钮分家 */
function place() {
  const p = panelEl.value
  if (!p) return

  if (rootEl.value) {
    const r = rootEl.value.getBoundingClientRect()
    anchor = { top: r.top, bottom: r.bottom, left: r.left, right: r.right }
  }
  if (!anchor) return

  const w = p.offsetWidth
  const h = p.offsetHeight
  const vw = window.innerWidth
  const vh = window.innerHeight

  let left = props.align === 'end' ? anchor.right - w : anchor.left
  let top = anchor.bottom + GAP

  /* 下方放不下就翻到触发器上方，横向夹进视口 */
  if (top + h > vh - GAP) top = Math.max(GAP, anchor.top - h - GAP)
  left = Math.min(Math.max(GAP, left), Math.max(GAP, vw - w - GAP))

  pos.value = { top, left }
}

/* 点在菜单和触发器之外才关；capture 阶段要在别人的 click 之前拿到 */
function onDocPointer(e) {
  const inPanel = panelEl.value && panelEl.value.contains(e.target)
  const inTrigger = rootEl.value && rootEl.value.contains(e.target)
  if (!inPanel && !inTrigger) close()
}

function onKey(e) {
  if (e.key === 'Escape') close()
}

onBeforeUnmount(close)

defineExpose({ open, close, toggle })
</script>

<style scoped>
.mi-menu {
  position: relative;
  display: inline-flex;
}

/* 面板：fixed + 实色 + 细边框，不加阴影和模糊 */
.mi-menu__panel {
  position: fixed;
  z-index: 3000;
  min-width: 180px;
  padding: 6px;
  border: 1px solid var(--mi-color-outline-variant);
  border-radius: var(--mi-radius-md);
  background: var(--mi-color-surface);
  font-family: var(--mi-font);
}

.mi-menu__item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 40px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--mi-radius-sm);
  background: transparent;
  color: var(--mi-color-on-surface);
  font-family: inherit;
  font-size: var(--mi-text-body2);
  text-align: left;
  cursor: pointer;
}

.mi-menu__item:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mi-color-on-surface) 6%, transparent);
}

.mi-menu__item:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.mi-menu__item.is-danger {
  color: var(--mi-color-error);
}

.mi-menu__item.is-danger:hover:not(:disabled) {
  background: var(--mi-color-error-container);
}

.mi-menu__label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mi-menu__divider {
  height: 1px;
  margin: 5px 8px;
  background: var(--mi-color-outline-variant);
}
</style>
