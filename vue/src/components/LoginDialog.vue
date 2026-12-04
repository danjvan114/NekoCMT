<template>
  <!-- 未登录时点头像弹这个：选扫码还是密码，两条路最后都回到 /login/at -->
  <mdui-dialog
    class="login-dialog"
    animation="pcl"
    :open="loginOpen"
    headline="登录 Neko Community"
    description="选择一种登录方式。登录后即可收藏、下载、上传作品。"
    @closed="closeLogin"
  >
    <div class="ways">
      <button class="way" type="button" :disabled="pending" @click="pick('qr')">
        <Icon class="way-icon" name="qr" />
        <b class="way-title">扫码登录</b>
        <span class="way-sub">用手机扫一扫，不用记密码</span>
      </button>

      <button class="way" type="button" :disabled="pending" @click="pick('at')">
        <Icon class="way-icon" name="lock" />
        <b class="way-title">密码登录</b>
        <span class="way-sub">用 Neko 账号和密码登录</span>
      </button>
    </div>

    <p v-if="err" class="err">{{ err }}</p>

    <mdui-button slot="action" variant="text" @click="closeLogin">取消</mdui-button>
  </mdui-dialog>
</template>

<script setup>
import { ref } from 'vue'
import Icon from './Icon.vue'
import { useSession } from '../composables/useSession'

const { loginOpen, closeLogin, goLogin } = useSession()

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
</script>

<style scoped>
.login-dialog {
  --shape-corner: 20px;
}

.ways {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}

.way {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 16px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 16px;
  background: rgb(var(--mdui-color-surface-container-low));
  color: rgb(var(--mdui-color-on-surface));
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.15s,
    background 0.15s;
}

.way:hover:not(:disabled) {
  border-color: rgb(var(--mdui-color-primary));
  background: rgb(var(--mdui-color-surface-container));
}

.way:disabled {
  opacity: 0.55;
  cursor: default;
}

.way-icon {
  font-size: 26px;
  margin-bottom: 4px;
  color: rgb(var(--mdui-color-primary));
}

.way-title {
  font-size: 15px;
  font-weight: 600;
}

.way-sub {
  font-size: 12px;
  line-height: 1.5;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.err {
  margin: 12px 0 0;
  font-size: 13px;
  color: rgb(var(--mdui-color-error));
}
</style>
