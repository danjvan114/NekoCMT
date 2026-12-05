<!--
  mi-select —— 选择器
  ------------------------------------------------------------------
  mode  dropdown 普通下拉菜单（贴着触发器往下掉）
        sheet    询问式窗体选择器（底部弹出，手机上更好点）

  <mi-select v-model="sort" :options="[{label:'最新',value:'new'}]" />
  <mi-select v-model="cat" mode="sheet" title="选择分类" :options="cats" />
-->
<template>
  <div ref="root" class="mi-select" :class="[`mi-select--${mode}`, { 'is-open': open, 'is-disabled': disabled }]">
    <button
      class="mi-select__trigger"
      type="button"
      :disabled="disabled"
      :aria-expanded="open"
      @click="toggle"
    >
      <span class="mi-select__value" :class="{ 'is-placeholder': !selected }">
        {{ selected ? selected.label : placeholder }}
      </span>
      <svg class="mi-select__arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="M4 6.5l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.6"
              stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <!-- 下拉 -->
    <Transition name="mi-select-pop">
      <div v-if="open && mode === 'dropdown'" class="mi-select__panel" role="listbox">
        <button
          v-for="opt in options"
          :key="opt.value"
          class="mi-select__option"
          :class="{ 'is-active': opt.value === model, 'is-disabled': opt.disabled }"
          type="button"
          role="option"
          :aria-selected="opt.value === model"
          :disabled="opt.disabled"
          @click="pick(opt)"
        >
          <span class="mi-select__label">{{ opt.label }}</span>
          <svg v-if="opt.value === model" class="mi-select__check" viewBox="0 0 16 16" width="16" height="16">
            <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="1.8"
                  stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        <p v-if="!options.length" class="mi-select__empty">没有可选项</p>
      </div>
    </Transition>

    <!-- 底部窗体 -->
    <Teleport to="body">
      <Transition name="mi-sheet">
        <div v-if="open && mode === 'sheet'" class="mi-sheet__mask" @click.self="close">
          <div class="mi-sheet" role="dialog" aria-modal="true">
            <div class="mi-sheet__head">
              <b class="mi-sheet__title">{{ title }}</b>
              <mi-btn variant="text" size="sm" @click="close">取消</mi-btn>
            </div>

            <div class="mi-sheet__body">
              <button
                v-for="opt in options"
                :key="opt.value"
                class="mi-sheet__item"
                :class="{ 'is-active': opt.value === model }"
                type="button"
                :disabled="opt.disabled"
                @click="pick(opt)"
              >
                <span class="mi-select__label">{{ opt.label }}</span>
                <svg v-if="opt.value === model" class="mi-select__check" viewBox="0 0 16 16" width="18" height="18">
                  <path d="M3 8.5l3.2 3.2L13 5" fill="none" stroke="currentColor" stroke-width="2"
                        stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </button>

              <p v-if="!options.length" class="mi-select__empty">没有可选项</p>
            </div>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import MiBtn from './mi-btn.vue'

const model = defineModel({ default: null })

const props = defineProps({
  options: { type: Array, default: () => [] },
  mode: {
    type: String,
    default: 'dropdown',
    validator: (v) => ['dropdown', 'sheet'].includes(v)
  },
  placeholder: { type: String, default: '请选择' },
  title: { type: String, default: '请选择' },
  disabled: Boolean
})

const emit = defineEmits(['change'])

const open = ref(false)
const root = ref(null)

const selected = computed(() => props.options.find((o) => o.value === model.value) || null)

function toggle() {
  if (props.disabled) return
  open.value = !open.value
}

function close() {
  open.value = false
}

function pick(opt) {
  if (opt.disabled) return
  model.value = opt.value
  emit('change', opt)
  close()
}

/* 点空白关掉下拉；底部窗体靠遮罩自己关 */
function onDocPointer(e) {
  if (!open.value || props.mode !== 'dropdown') return
  if (root.value && !root.value.contains(e.target)) close()
}

function onKey(e) {
  if (e.key === 'Escape') close()
}

onMounted(() => {
  document.addEventListener('pointerdown', onDocPointer)
  document.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointer)
  document.removeEventListener('keydown', onKey)
})
</script>

<style scoped>
.mi-select {
  position: relative;
  display: block;
  font-family: var(--mi-font);
  font-size: var(--mi-text-body2);
}

.mi-select__trigger {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: var(--mi-control-h-md);
  padding: 0 14px;
  border: 1px solid var(--mi-color-outline-variant);
  border-radius: var(--mi-radius-md);
  background: var(--mi-color-surface);
  color: var(--mi-color-on-surface);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color var(--mi-dur-fast) var(--mi-ease),
    background-color var(--mi-dur-fast) var(--mi-ease);
}
.mi-select__trigger:hover:not(:disabled) {
  border-color: var(--mi-color-outline);
}
.mi-select.is-open .mi-select__trigger {
  border-color: var(--mi-color-primary);
}
.mi-select.is-disabled .mi-select__trigger {
  cursor: not-allowed;
  opacity: 0.5;
}

.mi-select__value {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mi-select__value.is-placeholder {
  color: var(--mi-color-on-surface-variant);
}

.mi-select__arrow {
  flex: none;
  color: var(--mi-color-on-surface-variant);
  transition: transform var(--mi-dur-fast) var(--mi-ease);
}
.mi-select.is-open .mi-select__arrow {
  transform: rotate(180deg);
}

/* ---------- 下拉面板 ---------- */
.mi-select__panel {
  position: absolute;
  z-index: 60;
  top: calc(100% + 6px);
  left: 0;
  right: 0;
  max-height: 280px;
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--mi-radius-md);
  background: var(--mi-color-surface);
  box-shadow: 0 6px 24px rgb(0 0 0 / 0.14);
}

.mi-select__option,
.mi-sheet__item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 0 12px;
  height: 40px;
  border: 0;
  border-radius: var(--mi-radius-sm);
  background: transparent;
  color: var(--mi-color-on-surface);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.mi-select__option:hover:not(:disabled),
.mi-sheet__item:hover:not(:disabled) {
  background: color-mix(in srgb, var(--mi-color-on-surface) 6%, transparent);
}
.mi-select__option.is-active,
.mi-sheet__item.is-active {
  color: var(--mi-color-primary);
  font-weight: 600;
}
.mi-select__option:disabled,
.mi-sheet__item:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.mi-select__label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mi-select__check {
  flex: none;
  color: var(--mi-color-primary);
}

.mi-select__empty {
  margin: 16px 0;
  color: var(--mi-color-on-surface-variant);
  font-size: var(--mi-text-caption);
  text-align: center;
}

/* ---------- 底部窗体 ---------- */
.mi-sheet__mask {
  position: fixed;
  inset: 0;
  z-index: 800;
  display: flex;
  align-items: flex-end;
  background: rgb(0 0 0 / 0.32);
}

.mi-sheet {
  width: 100%;
  max-height: 70vh;
  display: flex;
  flex-direction: column;
  padding-bottom: env(safe-area-inset-bottom, 0);
  border-radius: var(--mi-radius-xl) var(--mi-radius-xl) 0 0;
  background: var(--mi-color-surface);
  color: var(--mi-color-on-surface);
  font-family: var(--mi-font);
}

.mi-sheet__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 10px;
}
.mi-sheet__title {
  font-size: var(--mi-text-body1);
  font-weight: 600;
}

.mi-sheet__body {
  padding: 0 8px 16px;
  overflow-y: auto;
}
.mi-sheet__item {
  height: 48px;
  padding: 0 16px;
}

/* ---------- 过渡 ---------- */
.mi-select-pop-enter-active,
.mi-select-pop-leave-active {
  transition: opacity var(--mi-dur-fast) var(--mi-ease),
    transform var(--mi-dur-fast) var(--mi-ease);
}
.mi-select-pop-enter-from,
.mi-select-pop-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

.mi-sheet-enter-active,
.mi-sheet-leave-active {
  transition: opacity var(--mi-dur) var(--mi-ease);
}
.mi-sheet-enter-active .mi-sheet,
.mi-sheet-leave-active .mi-sheet {
  transition: transform var(--mi-dur) var(--mi-ease);
}
.mi-sheet-enter-from,
.mi-sheet-leave-to {
  opacity: 0;
}
.mi-sheet-enter-from .mi-sheet,
.mi-sheet-leave-to .mi-sheet {
  transform: translateY(100%);
}

@media (prefers-reduced-motion: reduce) {
  .mi-select-pop-enter-active,
  .mi-select-pop-leave-active,
  .mi-sheet-enter-active,
  .mi-sheet-leave-active,
  .mi-sheet-enter-active .mi-sheet,
  .mi-sheet-leave-active .mi-sheet {
    transition: none;
  }
}
</style>
