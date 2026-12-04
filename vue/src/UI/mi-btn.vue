<!--
  mi-btn —— 基础按钮
  <mi-btn>保存</mi-btn>
  <mi-btn variant="tonal" size="lg" block>下一步</mi-btn>
  <mi-btn variant="text" :loading="saving">提交</mi-btn>
  <mi-btn variant="outlined"><template #icon><Icon name="plus" /></template>新建</mi-btn>
-->
<template>
  <button
    class="mi-btn"
    :class="[`mi-btn--${variant}`, `mi-btn--${size}`, { 'is-block': block }]"
    :type="type"
    :disabled="disabled || loading"
    @click="onClick"
  >
    <span v-if="loading" class="mi-btn__spinner" aria-hidden="true" />
    <span v-else-if="$slots.icon" class="mi-btn__icon"><slot name="icon" /></span>
    <span v-if="$slots.default" class="mi-btn__label"><slot /></span>
  </button>
</template>

<script setup>
const props = defineProps({
  /** filled 实心 / tonal 浅底 / outlined 描边 / text 纯文字 */
  variant: {
    type: String,
    default: 'filled',
    validator: (v) => ['filled', 'tonal', 'outlined', 'text'].includes(v)
  },
  /** sm 32 / md 40 / lg 48 */
  size: {
    type: String,
    default: 'md',
    validator: (v) => ['sm', 'md', 'lg'].includes(v)
  },
  type: { type: String, default: 'button' },
  disabled: Boolean,
  loading: Boolean,
  block: Boolean
})

const emit = defineEmits(['click'])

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

  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: var(--_h);
  padding: 0 var(--_px);
  border: 1px solid transparent;
  border-radius: var(--mi-btn-radius);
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

.mi-btn__icon {
  display: inline-flex;
  align-items: center;
  margin-left: -2px;
  font-size: 1.15em;
}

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
.mi-btn--filled {
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
}
.mi-btn--filled:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mi-color-primary) 88%, var(--mi-color-surface));
}

.mi-btn--tonal {
  background: var(--mi-color-primary-container);
  color: var(--mi-color-on-primary-container);
}
.mi-btn--tonal:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mi-color-primary-container) 86%, var(--mi-color-primary));
}

.mi-btn--outlined {
  border-color: var(--mi-color-outline-variant);
  color: var(--mi-color-primary);
}
.mi-btn--outlined:hover:not(:disabled) {
  border-color: var(--mi-color-primary);
  background: color-mix(in srgb, var(--mi-color-primary) 8%, transparent);
}

.mi-btn--text {
  padding: 0 calc(var(--_px) - 4px);
  color: var(--mi-color-primary);
}
.mi-btn--text:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mi-color-primary) 8%, transparent);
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
.mi-btn--filled:disabled,
.mi-btn--tonal:disabled {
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
