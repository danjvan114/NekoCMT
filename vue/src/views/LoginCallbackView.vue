<template>
  <!-- 用户中心授权后 302 回来的落点：/login/at?login=密文
       这一页只干一件事 —— 把密文交给后端解密，换到本站 token，然后回原来那页。 -->
  <div class="cb">
    <div class="card">
      <template v-if="state === 'busy'">
        <mdui-circular-progress class="spin"></mdui-circular-progress>
        <b class="title">正在登录…</b>
        <p class="sub">正在校验授权信息，请稍候</p>
      </template>

      <template v-else-if="state === 'err'">
        <Icon class="bad-icon" name="info" />
        <b class="title">登录没有成功</b>
        <p class="sub">{{ msg }}</p>
        <div class="acts">
          <mdui-button variant="tonal" @click="retry">重新登录</mdui-button>
          <mdui-button variant="text" @click="home">回到首页</mdui-button>
        </div>
      </template>

      <template v-else>
        <Icon class="ok-icon" name="check" />
        <b class="title">登录成功</b>
        <p class="sub">正在进入 Neko Community…</p>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { api, setToken } from '../api'
import { refresh, takeBackPath, openLogin } from '../composables/useSession'

const route = useRoute()
const router = useRouter()

const state = ref('busy') // busy | done | err
const msg = ref('')

onMounted(async () => {
  const raw = route.query.login
  if (!raw) {
    state.value = 'err'
    msg.value = '这个地址是登录回跳用的，直接打开没有意义。'
    return
  }

  try {
    const r = await api.ssoDecode(String(raw))
    setToken(r.token)
    await refresh()
    state.value = 'done'
    router.replace(takeBackPath())
  } catch (e) {
    state.value = 'err'
    msg.value = e.message || '登录信息校验失败'
  }
})

/** 回跳时带的密文只能用 5 分钟，过期或失败就重新走一遍授权 */
function retry() {
  openLogin()
  router.replace('/')
}

function home() {
  router.replace('/')
}
</script>

<style scoped>
.cb {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgb(var(--mdui-color-surface));
}

.card {
  width: 100%;
  max-width: 360px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 32px 24px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 20px;
  background: rgb(var(--mdui-color-surface-container-low));
  text-align: center;
}

.spin {
  margin-bottom: 10px;
}

.title {
  font-size: 16px;
  font-weight: 600;
  color: rgb(var(--mdui-color-on-surface));
}

.sub {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.ok-icon,
.bad-icon {
  font-size: 32px;
  margin-bottom: 6px;
}

.ok-icon {
  color: rgb(var(--mdui-color-primary));
}

.bad-icon {
  color: rgb(var(--mdui-color-error));
}

.acts {
  display: flex;
  gap: 8px;
  margin-top: 14px;
}
</style>
