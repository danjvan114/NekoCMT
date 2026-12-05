<!--
  mi-input —— 输入框
  ------------------------------------------------------------------
  variant  normal 普通 / ghost 鬼 / line 线条
  v-model 直接绑值，内部用 defineModel，不需要手写 update:modelValue

  <mi-input v-model="kw" placeholder="搜索" />
  <mi-input v-model="nick" variant="ghost" />
  <mi-input v-model="url" variant="line" />
  <mi-input v-model="pwd" type="password" clearable>
    <template #prefix><Icon name="lock" /></template>
  </mi-input>
-->
<template>
  <label
    class="mi-input"
    :class="[`mi-input--${variant}`, `mi-input--${size}`, { 'is-disabled': disabled }]"
  >
    <span v-if="$slots.prefix" class="mi-input__affix"><slot name="prefix" /></span>

    <input
      ref="el"
      class="mi-input__el"
      :type="type"
      :value="model"
      :placeholder="placeholder"
      :disabled="disabled"
      :readonly="readonly"
      :maxlength="maxlength"
      :autocomplete="autocomplete"
      @input="onInput"
      @keydown.enter="emit('enter', $event)"
      @keydown.esc="emit('esc', $event)"
    />

    <button
      v-if="clearable && model"
      class="mi-input__clear"
      type="button"
      tabindex="-1"
      aria-label="清空"
      @click="clear"
    >
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
        <path
          d="M4.5 4.5l7 7M11.5 4.5l-7 7"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
        />
      </svg>
    </button>

    <span v-if="$slots.suffix" class="mi-input__affix"><slot name="suffix" /></span>
  </label>
</template>

<script setup>
import { ref } from 'vue'

const model = defineModel({ type: [String, Number], default: '' })

const props = defineProps({
  variant: {
    type: String,
    default: 'normal',
    validator: (v) => ['normal', 'ghost', 'line'].includes(v)
  },
  size: {
    type: String,
    default: 'md',
    validator: (v) => ['sm', 'md', 'lg'].includes(v)
  },
  type: { type: String, default: 'text' },
  placeholder: { type: String, default: '' },
  disabled: Boolean,
  readonly: Boolean,
  clearable: Boolean,
  maxlength: { type: [String, Number], default: undefined },
  autocomplete: { type: String, default: 'off' }
})

const emit = defineEmits(['enter', 'esc', 'clear'])
const el = ref(null)

function onInput(e) {
  model.value = e.target.value
}

function clear() {
  model.value = ''
  emit('clear')
  el.value?.focus()
}

/** 让外面能 miInput.value.focus() */
defineExpose({
  focus: () => el.value?.focus(),
  blur: () => el.value?.blur(),
  el
})
</script>

<style scoped>
.mi-input {
  --_h: var(--mi-control-h-md);
  --_px: 14px;
  --_fs: var(--mi-text-body2);
  --_radius: var(--mi-radius-md);

  display: flex;
  align-items: center;
  gap: 8px;
  height: var(--_h);
  padding: 0 var(--_px);
  border: 1px solid transparent;
  border-radius: var(--_radius);
  background: var(--mi-color-surface-container);
  font-family: var(--mi-font);
  font-size: var(--_fs);
  cursor: text;
  transition: background-color var(--mi-dur-fast) var(--mi-ease),
    border-color var(--mi-dur-fast) var(--mi-ease);
}

.mi-input--sm {
  --_h: var(--mi-control-h-sm);
  --_px: 11px;
  --_fs: var(--mi-text-caption);
  --_radius: var(--mi-radius-sm);
}
.mi-input--lg {
  --_h: var(--mi-control-h-lg);
  --_px: 18px;
  --_fs: var(--mi-text-body1);
}

.mi-input__el {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  background: transparent;
  color: var(--mi-color-on-surface);
  font: inherit;
  outline: none;
}
.mi-input__el::placeholder {
  color: var(--mi-color-on-surface-variant);
  opacity: 0.75;
}

.mi-input__affix {
  display: inline-flex;
  align-items: center;
  flex: none;
  color: var(--mi-color-on-surface-variant);
  font-size: 1.1em;
}

.mi-input__clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: color-mix(in srgb, var(--mi-color-on-surface) 14%, transparent);
  color: var(--mi-color-surface);
  cursor: pointer;
}
.mi-input__clear:hover {
  background: color-mix(in srgb, var(--mi-color-on-surface) 24%, transparent);
}

/* ---------- 普通：灰底，聚焦时描边 ---------- */
.mi-input--normal:focus-within {
  border-color: var(--mi-color-primary);
  background: var(--mi-color-surface-container);
}

/* ---------- 鬼：透明底，悬停才出现底色 ---------- */
.mi-input--ghost {
  background: transparent;
}
.mi-input--ghost:hover:not(.is-disabled) {
  background: color-mix(in srgb, var(--mi-color-on-surface) 5%, transparent);
}
.mi-input--ghost:focus-within {
  background: color-mix(in srgb, var(--mi-color-on-surface) 7%, transparent);
}

/* ---------- 线条：只有下边框 ---------- */
.mi-input--line {
  padding-left: 2px;
  padding-right: 2px;
  border-radius: 0;
  border-bottom-color: var(--mi-color-outline-variant);
  background: transparent;
}
.mi-input--line:focus-within {
  border-bottom-color: var(--mi-color-primary);
}

.mi-input.is-disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
.mi-input.is-disabled .mi-input__el {
  cursor: not-allowed;
}
</style>
