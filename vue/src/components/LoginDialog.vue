<template>
  <!-- 未登录时点头像弹这个：头图 + 两个登录方式标签，下面的表单区先留白 -->
  <Teleport to="body">
    <Transition name="lg">
      <div v-if="loginOpen" class="lg-mask" @click.self="closeLogin">
        <div class="lg-card" role="dialog" aria-modal="true" aria-label="登录 Neko Community">
          <button class="lg-close" type="button" aria-label="关闭" @click="closeLogin">
            <Icon name="close" />
          </button>

          <img class="lg-hero" :src="heroImg" alt="" />

          <!-- 两种登录入口，下面继续留白 -->
          <div class="lg-body">
            <button
              v-for="w in WAYS"
              :key="w.k"
              type="button"
              class="lg-way"
              :disabled="pending"
              @click="pick(w.k)"
            >
              <Icon class="lg-way-icon" :name="w.icon" />
              <span class="lg-way-text">{{ w.n }}</span>
            </button>

            <p v-if="err" class="lg-err">{{ err }}</p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { useSession } from '../composables/useSession'
import heroImg from '../assets/login-hero.jpg'

const { loginOpen, closeLogin, goLogin } = useSession()

const WAYS = [
  { k: 'qr', n: '扫码登录', icon: 'qr' },
  { k: 'at', n: '账号密码登录', icon: 'lock' }
]

const err = ref('')
const pending = ref(false)

async function pick(mode) {
  if (pending.value) return
  pending.value = true
  err.value = ''
  try {
    // 成功的话页面直接跳走了，不会往下走
    await goLogin(mode)
  } catch (e) {
    err.value = e.message || '打不开登录页，稍后再试'
    pending.value = false
  }
}

/* 弹层里暂时没有按钮，Esc 关：挂 document，弹层本身不可聚焦收不到按键 */
function onKey(e) {
  if (e.key === 'Escape') closeLogin()
}

watch(
  loginOpen,
  (v) => {
    if (v) document.addEventListener('keydown', onKey)
    else document.removeEventListener('keydown', onKey)
  },
  { immediate: true }
)

onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<style scoped>
.lg-mask {
  position: fixed;
  inset: 0;
  z-index: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgb(0 0 0 / 0.32);
}

.lg-card {
  position: relative;
  width: 100%;
  max-width: 420px;
  overflow: hidden;
  border-radius: 12px;
  background: var(--mi-color-surface);
  color: var(--mi-color-on-surface);
  font-family: var(--mi-font);
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.16);
}

.lg-hero {
  display: block;
  width: 100%;
  aspect-ratio: 1728 / 640;
  object-fit: cover;
}

.lg-close {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgb(0 0 0 / 0.34);
  color: #fff;
  font-size: 15px;
  cursor: pointer;
  transition: background var(--mi-dur-fast) linear;
}

.lg-close:hover {
  background: rgb(0 0 0 / 0.52);
}

.lg-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 20px 24px 24px;
}

.lg-way {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 48px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--mi-radius-md);
  background: var(--mi-color-surface-low);
  color: var(--mi-color-on-surface);
  font-family: inherit;
  font-size: 15px;
  text-align: left;
  cursor: pointer;
  transition: background var(--mi-dur-fast) linear;
}

.lg-way:hover:not(:disabled) {
  background: var(--mi-color-surface-container);
}

.lg-way:disabled {
  opacity: 0.55;
  cursor: default;
}

.lg-way-icon {
  font-size: 20px;
  color: #5f5f5f;
}

.lg-err {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--mi-color-error);
}

/* ---------- 过渡 ---------- */
.lg-enter-active,
.lg-leave-active {
  transition: opacity var(--mi-dur) var(--mi-ease);
}

.lg-enter-active .lg-card,
.lg-leave-active .lg-card {
  transition: transform var(--mi-dur) var(--mi-ease);
}

.lg-enter-from,
.lg-leave-to {
  opacity: 0;
}

.lg-enter-from .lg-card,
.lg-leave-to .lg-card {
  transform: scale(0.96);
}

@media (prefers-reduced-motion: reduce) {
  .lg-enter-active,
  .lg-leave-active,
  .lg-enter-active .lg-card,
  .lg-leave-active .lg-card {
    transition: none;
  }
}
</style>
