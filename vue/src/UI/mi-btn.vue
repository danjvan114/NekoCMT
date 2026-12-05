<!--
  mi-btn —— 按钮
  ------------------------------------------------------------------
  variant  实心 solid / 鬼 ghost / 描边 outline / 文字 text
  shape    方 square / 圆角 rounded / 圆形 circle
  只给图标不给文字时自动按圆形处理（图标按钮）。
  indicator 传 true 出小红点，传数字或文字出角标。

  <mi-btn>保存</mi-btn>                        普通按钮（方）
  <mi-btn variant="ghost">取消</mi-btn>         鬼按钮
  <mi-btn shape="circle"><template #icon>…</template></mi-btn>
  <mi-btn shape="rounded">确定</mi-btn>         圆角按钮
  <mi-btn shape="circle" variant="ghost"><template #icon>…</template></mi-btn>
  <mi-btn shape="rounded"><template #icon>…</template>新建</mi-btn>
  <mi-btn :indicator="3">消息</mi-btn>          带指示器按钮
-->
<template>
  <button
    class="mi-btn"
    :class="[
      `mi-btn--${variant}`,
      `mi-btn--${effectiveShape}`,
      `mi-btn--${size}`,
      { 'is-block': block }
    ]"
    :type="type"
    :disabled="disabled || loading"
    @click="onClick"
  >
    <span v-if="loading" class="mi-btn__spinner" aria-hidden="true" />
    <span v-else-if="$slots.icon" class="mi-btn__icon"><slot name="icon" /></span>

    <span v-if="$slots.default" class="mi-btn__label"><slot /></span>

    <span
      v-if="indicator"
      class="mi-btn__indicator"
      :class="{ 'is-dot': indicator === true }"
    >{{ indicator === true ? '' : indicator }}</span>
  </button>
</template>

<script setup>
import { computed, useSlots } from 'vue'

const props = defineProps({
  variant: {
    type: String,
    default: 'solid',
    validator: (v) => ['solid', 'ghost', 'outline', 'text'].includes(v)
  },
  shape: {
    type: String,
    default: 'square',
    validator: (v) => ['square', 'rounded', 'circle'].includes(v)
  },
  size: {
    type: String,
    default: 'md',
    validator: (v) => ['sm', 'md', 'lg'].includes(v)
  },
  type: { type: String, default: 'button' },
  disabled: Boolean,
  loading: Boolean,
  block: Boolean,
  /** true 出圆点，传字符串/数字出角标；0 和空串不显示 */
  indicator: { type: [Boolean, String, Number], default: false }
})

const emit = defineEmits(['click'])
const slots = useSlots()

/* 没有默认插槽 = 纯图标按钮，强制圆形 */
const effectiveShape = computed(() =>
  slots.default ? props.shape : 'circle'
)

function onClick(e) {
  if (props.disabled || props.loading) {
    e.preventDefault()
    return
  }
  emit('click', e)
}
</script>

<style scoped>
.mi-btn {
  --_h: var(--mi-control-h-md);
  --_px: 18px;
  --_fs: var(--mi-text-body2);
  --_radius: var(--mi-radius-sm);

  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: var(--_h);
  padding: 0 var(--_px);
  border: 1px solid transparent;
  border-radius: var(--_radius);
  background: transparent;
  font-family: var(--mi-font);
  font-size: var(--_fs);
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: background-color var(--mi-dur-fast) var(--mi-ease),
    border-color var(--mi-dur-fast) var(--mi-ease),
    color var(--mi-dur-fast) var(--mi-ease);
}

.mi-btn.is-block {
  display: flex;
  width: 100%;
}

/* ---------- 形状 ---------- */
.mi-btn--rounded {
  --_radius: var(--mi-radius-pill);
}

.mi-btn--circle {
  --_radius: 50%;
  width: var(--_h);
  padding: 0;
}

/* ---------- 尺寸 ---------- */
.mi-btn--sm {
  --_h: var(--mi-control-h-sm);
  --_px: 13px;
  --_fs: var(--mi-text-caption);
}
.mi-btn--lg {
  --_h: var(--mi-control-h-lg);
  --_px: 24px;
  --_fs: var(--mi-text-body1);
}

/* ---------- 变体 ---------- */
.mi-btn--solid {
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
}
.mi-btn--solid:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mi-color-primary) 88%, var(--mi-color-surface));
}

.mi-btn--ghost {
  color: var(--mi-color-primary);
}
.mi-btn--ghost:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mi-color-primary) 10%, transparent);
}

.mi-btn--outline {
  border-color: var(--mi-color-outline-variant);
  color: var(--mi-color-primary);
}
.mi-btn--outline:hover:not(:disabled) {
  border-color: var(--mi-color-primary);
  background: color-mix(in srgb, var(--mi-color-primary) 8%, transparent);
}

.mi-btn--text {
  padding: 0 calc(var(--_px) - 4px);
  color: var(--mi-color-primary);
}
.mi-btn--text:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mi-color-primary) 6%, transparent);
}

/* ---------- 内容 ---------- */
.mi-btn__icon {
  display: inline-flex;
  align-items: center;
  margin-left: -2px;
  font-size: 1.15em;
}
.mi-btn--circle .mi-btn__icon {
  margin: 0;
}

/* ---------- 指示器 ---------- */
.mi-btn__indicator {
  position: absolute;
  top: -5px;
  right: -5px;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--mi-radius-pill);
  background: var(--mi-color-error);
  color: var(--mi-color-on-error);
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
  text-align: center;
}
.mi-btn__indicator.is-dot {
  min-width: 0;
  width: 8px;
  height: 8px;
  padding: 0;
  top: 3px;
  right: 3px;
}

/* ---------- 状态 ---------- */
.mi-btn:focus-visible {
  outline: 2px solid var(--mi-color-primary);
  outline-offset: 2px;
}

.mi-btn:disabled {
  cursor: not-allowed;
  opacity: 0.38;
}
.mi-btn--solid:disabled {
  background: color-mix(in srgb, var(--mi-color-on-surface) 12%, transparent);
  color: color-mix(in srgb, var(--mi-color-on-surface) 38%, transparent);
  opacity: 1;
}

.mi-btn__spinner {
  width: 1em;
  height: 1em;
  flex: none;
  border: 2px solid currentColor;
  border-right-color: transparent;
  border-radius: 50%;
  animation: mi-btn-spin 640ms linear infinite;
}

@keyframes mi-btn-spin {
  to {
    transform: rotate(360deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mi-btn {
    transition: none;
  }
  .mi-btn__spinner {
    animation-duration: 1.6s;
  }
}
</style>
