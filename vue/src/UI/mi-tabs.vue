<!--
  mi-tabs —— 页签条
  ------------------------------------------------------------------
  items  [{ key, label, icon?, count? }]
  选中项由 v-model 控制，下划线（ink）用弹性缓动滑到新位置。

  <mi-tabs v-model="tab" :items="items" @update:model-value="onChange" />
-->
<template>
  <div ref="rootEl" class="mi-tabs" role="tablist">
    <button
      v-for="it in items"
      :key="it.key"
      :ref="(el) => setBtn(it.key, el)"
      type="button"
      class="mi-tabs__tab"
      :class="{ 'is-on': it.key === modelValue }"
      role="tab"
      :aria-selected="it.key === modelValue"
      :disabled="it.disabled"
      @click="pick(it)"
    >
      <Icon v-if="it.icon" class="mi-tabs__icon" :name="it.icon" />
      <span class="mi-tabs__label">{{ it.label }}</span>
      <span v-if="it.count" class="mi-tabs__count">{{ it.count }}</span>
    </button>

    <span class="mi-tabs__ink" :style="inkStyle" aria-hidden="true"></span>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from '../components/Icon.vue'

const props = defineProps({
  items: { type: Array, default: () => [] },
  modelValue: { type: [String, Number], default: '' }
})

const emit = defineEmits(['update:modelValue', 'change'])

const rootEl = ref(null)
const btns = new Map()

/* 下划线左右各缩进一点，不顶到页签边缘 */
const INSET = 12

const left = ref(0)
const width = ref(0)
const ready = ref(false)

const inkStyle = computed(() => ({
  left: `${left.value}px`,
  width: `${width.value}px`,
  opacity: ready.value ? 1 : 0
}))

function setBtn(key, el) {
  if (el) btns.set(key, el)
  else btns.delete(key)
}

/* 量当前选中页签的位置：用 offsetLeft / offsetWidth，滚动条和父级 padding 都不影响 */
function place() {
  const el = btns.get(props.modelValue)
  if (!el) return
  left.value = el.offsetLeft + INSET
  width.value = Math.max(0, el.offsetWidth - INSET * 2)
  ready.value = true
}

function pick(it) {
  if (it.disabled || it.key === props.modelValue) return
  emit('update:modelValue', it.key)
  emit('change', it.key)
}

watch(
  () => props.modelValue,
  () => nextTick(place)
)

/* 命中数 / 文案变了页签宽度也会变（根宽度不变，ResizeObserver 收不到），单独跟着量一次 */
watch(
  () => props.items,
  () => nextTick(place),
  { deep: true }
)

/* 页签文案/数量变化会改变宽度，尺寸一变就要重新量 */
let ro = null

onMounted(() => {
  nextTick(place)
  if (typeof ResizeObserver !== 'undefined' && rootEl.value) {
    ro = new ResizeObserver(place)
    ro.observe(rootEl.value)
  }
  window.addEventListener('resize', place)
})

onBeforeUnmount(() => {
  if (ro) ro.disconnect()
  window.removeEventListener('resize', place)
})

defineExpose({ place })
</script>

<style scoped>
.mi-tabs {
  position: relative;
  display: flex;
  align-items: center;
  gap: 2px;
  border-bottom: 1px solid var(--mi-color-outline-variant);
  font-family: var(--mi-font);
}

.mi-tabs__tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 42px;
  padding: 0 14px;
  border: 0;
  background: none;
  color: var(--mi-color-on-surface-variant);
  font-family: inherit;
  font-size: var(--mi-text-body2);
  cursor: pointer;
  transition: color var(--mi-dur-fast) linear;
}

.mi-tabs__tab:hover:not(:disabled) {
  color: var(--mi-color-on-surface);
}

.mi-tabs__tab.is-on {
  color: var(--mi-color-primary);
}

.mi-tabs__tab:disabled {
  opacity: 0.45;
  cursor: default;
}

.mi-tabs__icon {
  font-size: 17px;
}

.mi-tabs__count {
  font-size: 12px;
  opacity: 0.75;
}

/* 下划线：先到再回弹一点，miuix 那种「弹一下」的落位 */
.mi-tabs__ink {
  position: absolute;
  bottom: -1px;
  height: 2px;
  border-radius: 1px;
  background: var(--mi-color-primary);
  pointer-events: none;
  transition:
    left 340ms cubic-bezier(0.22, 1.28, 0.36, 1),
    width 340ms cubic-bezier(0.22, 1.28, 0.36, 1),
    opacity var(--mi-dur) linear;
}

@media (prefers-reduced-motion: reduce) {
  .mi-tabs__ink {
    transition: opacity var(--mi-dur) linear;
  }
}
</style>
