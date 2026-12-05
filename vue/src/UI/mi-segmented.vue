<!--
  mi-segmented —— 分段选择（热评 / 最新 / 只看作者 这种）
  ------------------------------------------------------------------
  items  [{ key, label }]

  <mi-segmented v-model="sort" :items="[{key:'hot',label:'热评'}, …]" />
-->
<template>
  <div class="mi-seg" role="group">
    <button
      v-for="it in items"
      :key="it.key"
      type="button"
      class="mi-seg__btn"
      :class="{ 'is-on': it.key === modelValue }"
      :aria-pressed="it.key === modelValue"
      :disabled="it.disabled"
      @click="pick(it)"
    >
      {{ it.label }}
    </button>
  </div>
</template>

<script setup>
const props = defineProps({
  items: { type: Array, default: () => [] },
  modelValue: { type: [String, Number], default: '' }
})

const emit = defineEmits(['update:modelValue', 'change'])

function pick(it) {
  if (it.disabled || it.key === props.modelValue) return
  emit('update:modelValue', it.key)
  emit('change', it.key)
}
</script>

<style scoped>
.mi-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: var(--mi-radius-pill);
  background: var(--mi-color-surface-container);
  font-family: var(--mi-font);
}

.mi-seg__btn {
  height: 28px;
  padding: 0 12px;
  border: 0;
  border-radius: var(--mi-radius-pill);
  background: transparent;
  color: var(--mi-color-on-surface-variant);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: background-color var(--mi-dur-fast) linear,
    color var(--mi-dur-fast) linear;
}

.mi-seg__btn:hover:not(:disabled):not(.is-on) {
  color: var(--mi-color-on-surface);
}

.mi-seg__btn.is-on {
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
}

.mi-seg__btn:disabled {
  opacity: 0.45;
  cursor: default;
}
</style>
