<!--
  mi-dialog —— 询问（确认框 / 提示框 / 输入框）
  ------------------------------------------------------------------
  type  confirm        是否：取消 / 是
        confirm-cancel 是否消：取消 / 否 / 是
        alert          是：只有确定
        prompt         输入：取消 / 确定，中间带输入框

  <mi-dialog v-model="open" type="confirm" title="删除这条作品？" message="删了就找不回来了。"
             @ok="remove" />

  <mi-dialog v-model="open" type="prompt" title="重命名" placeholder="新标题"
             @ok="(v) => rename(v)" />
-->
<template>
  <Teleport to="body">
    <Transition name="mi-dialog">
      <div v-if="open" class="mi-dialog__mask" @click.self="onCancel">
        <div class="mi-dialog" role="dialog" aria-modal="true" :aria-label="title">
          <h3 v-if="title" class="mi-dialog__title">{{ title }}</h3>
          <p v-if="message" class="mi-dialog__message">{{ message }}</p>

          <div v-if="type === 'prompt'" class="mi-dialog__field">
            <mi-input
              ref="inputEl"
              v-model="draft"
              :placeholder="placeholder"
              @enter="onOk"
            />
          </div>

          <slot />

          <div class="mi-dialog__actions">
            <!-- 默认是三种预设按钮组合，特殊形态（比如只要一个「取消」）用 #actions 覆盖 -->
            <slot name="actions">
              <mi-btn v-if="type !== 'alert'" variant="text" @click="onCancel">
                {{ cancelText }}
              </mi-btn>

              <mi-btn v-if="type === 'confirm-cancel'" variant="text" @click="onNo">
                {{ noText }}
              </mi-btn>

              <mi-btn variant="solid" @click="onOk">
                {{ type === 'alert' ? '知道了' : okText }}
              </mi-btn>
            </slot>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import MiBtn from './mi-btn.vue'
import MiInput from './mi-input.vue'

const open = defineModel({ type: Boolean, default: false })

const props = defineProps({
  type: {
    type: String,
    default: 'confirm',
    validator: (v) => ['confirm', 'confirm-cancel', 'alert', 'prompt'].includes(v)
  },
  title: { type: String, default: '' },
  message: { type: String, default: '' },
  okText: { type: String, default: '是' },
  noText: { type: String, default: '否' },
  cancelText: { type: String, default: '取消' },
  placeholder: { type: String, default: '' },
  /** prompt 打开时的初始值 */
  defaultValue: { type: String, default: '' }
})

const emit = defineEmits(['ok', 'no', 'cancel'])

const draft = ref('')
const inputEl = ref(null)

watch(open, async (v) => {
  if (!v) return
  draft.value = props.defaultValue
  if (props.type === 'prompt') {
    await nextTick()
    inputEl.value?.focus()
  }
})

/* Esc 关闭：挂在 document 上，弹层本身不可聚焦，靠元素监听收不到按键 */
function onKey(e) {
  if (e.key === 'Escape' && open.value) onCancel()
}
watch(open, (v) => {
  if (v) document.addEventListener('keydown', onKey)
  else document.removeEventListener('keydown', onKey)
}, { immediate: true })

onBeforeUnmount(() => document.removeEventListener('keydown', onKey))

function close() {
  open.value = false
}

function onOk() {
  emit('ok', props.type === 'prompt' ? draft.value : undefined)
  close()
}

function onNo() {
  emit('no')
  close()
}

function onCancel() {
  emit('cancel')
  close()
}
</script>

<style scoped>
.mi-dialog__mask {
  position: fixed;
  inset: 0;
  z-index: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgb(0 0 0 / 0.32);
}

.mi-dialog {
  width: 100%;
  max-width: 360px;
  padding: 24px;
  border-radius: var(--mi-radius-xl);
  background: var(--mi-color-surface);
  color: var(--mi-color-on-surface);
  font-family: var(--mi-font);
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.16);
}

.mi-dialog__title {
  margin: 0;
  font-size: var(--mi-text-title3);
  font-weight: 600;
  line-height: 1.35;
}

.mi-dialog__message {
  margin: 10px 0 0;
  color: var(--mi-color-on-surface-variant);
  font-size: var(--mi-text-body2);
  line-height: 1.6;
  white-space: pre-wrap;
}

.mi-dialog__field {
  margin-top: 18px;
}

.mi-dialog__actions {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
  margin-top: 22px;
}

/* ---------- 过渡 ---------- */
.mi-dialog-enter-active,
.mi-dialog-leave-active {
  transition: opacity var(--mi-dur) var(--mi-ease);
}
.mi-dialog-enter-active .mi-dialog,
.mi-dialog-leave-active .mi-dialog {
  transition: transform var(--mi-dur) var(--mi-ease);
}
.mi-dialog-enter-from,
.mi-dialog-leave-to {
  opacity: 0;
}
.mi-dialog-enter-from .mi-dialog,
.mi-dialog-leave-to .mi-dialog {
  transform: scale(0.96);
}

@media (prefers-reduced-motion: reduce) {
  .mi-dialog-enter-active,
  .mi-dialog-leave-active,
  .mi-dialog-enter-active .mi-dialog,
  .mi-dialog-leave-active .mi-dialog {
    transition: none;
  }
}
</style>
