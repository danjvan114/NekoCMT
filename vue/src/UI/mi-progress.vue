<!--
  mi-progress —— 进度指示器
  ------------------------------------------------------------------
  type  bar 普通条 / circle 圆形
  value 0–100；indeterminate 时不看 value，跑无限动画

  <mi-progress :value="42" />                        普通条
  <mi-progress :value="42" type="circle" />          圆形
  <mi-progress indeterminate />                      无限进度条
  <mi-progress indeterminate type="circle" :size="20" />
-->
<template>
  <div
    v-if="type === 'bar'"
    class="mi-bar"
    :class="{ 'is-indeterminate': indeterminate }"
    role="progressbar"
    :aria-valuenow="indeterminate ? undefined : clamped"
    aria-valuemin="0"
    aria-valuemax="100"
  >
    <div class="mi-bar__fill" :style="indeterminate ? null : { width: clamped + '%' }" />
  </div>

  <svg
    v-else
    class="mi-circle"
    :class="{ 'is-indeterminate': indeterminate }"
    :width="size"
    :height="size"
    viewBox="0 0 100 100"
    role="progressbar"
    :aria-valuenow="indeterminate ? undefined : clamped"
    aria-valuemin="0"
    aria-valuemax="100"
  >
    <circle class="mi-circle__track" cx="50" cy="50" :r="radius" :stroke-width="stroke" fill="none" />
    <circle
      class="mi-circle__fill"
      cx="50"
      cy="50"
      :r="radius"
      :stroke-width="stroke"
      fill="none"
      stroke-linecap="round"
      :style="indeterminate ? null : { strokeDasharray: circumference, strokeDashoffset: offset }"
    />
  </svg>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  type: {
    type: String,
    default: 'bar',
    validator: (v) => ['bar', 'circle'].includes(v)
  },
  value: { type: Number, default: 0 },
  /** 圆形直径，单位 px */
  size: { type: Number, default: 32 },
  /** 圆形线宽（相对 100 的 viewBox） */
  stroke: { type: Number, default: 8 },
  indeterminate: Boolean
})

const clamped = computed(() => Math.min(100, Math.max(0, Number(props.value) || 0)))

const radius = computed(() => 50 - props.stroke / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
const offset = computed(() => circumference.value * (1 - clamped.value / 100))
</script>

<style scoped>
/* ---------- 条 ---------- */
.mi-bar {
  --_h: 4px;
  position: relative;
  width: 100%;
  height: var(--_h);
  overflow: hidden;
  border-radius: var(--mi-radius-pill);
  background: color-mix(in srgb, var(--mi-color-on-surface) 12%, transparent);
}

.mi-bar__fill {
  height: 100%;
  border-radius: inherit;
  background: var(--mi-color-primary);
  transition: width var(--mi-dur) var(--mi-ease);
}

.mi-bar.is-indeterminate .mi-bar__fill {
  width: 40%;
  transition: none;
  animation: mi-bar-slide 1.4s var(--mi-ease) infinite;
}

@keyframes mi-bar-slide {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(350%);
  }
}

/* ---------- 圆 ---------- */
.mi-circle {
  display: block;
  color: var(--mi-color-primary);
  transform: rotate(-90deg);
}

.mi-circle__track {
  stroke: color-mix(in srgb, var(--mi-color-on-surface) 12%, transparent);
}

.mi-circle__fill {
  stroke: currentColor;
  transition: stroke-dashoffset var(--mi-dur) var(--mi-ease);
}

.mi-circle.is-indeterminate {
  animation: mi-circle-spin 1.4s linear infinite;
}
.mi-circle.is-indeterminate .mi-circle__fill {
  stroke-dasharray: 25 75;
  transition: none;
}

@keyframes mi-circle-spin {
  to {
    transform: rotate(270deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mi-bar__fill,
  .mi-circle__fill {
    transition: none;
  }
  .mi-bar.is-indeterminate .mi-bar__fill {
    animation-duration: 2.4s;
  }
  .mi-circle.is-indeterminate {
    animation-duration: 2.4s;
  }
}
</style>
