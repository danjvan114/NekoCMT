<template>
  <!-- 独立登录页 /loginpage：白底、只有主站那个登录窗（这一处故意保留主站样式） -->
  <div class="page">
    <div class="card">
      <img class="hero" :src="hero" alt="" />

      <div class="body">
        <button
          v-for="w in WAYS"
          :key="w.k"
          type="button"
          class="way"
          :disabled="pending"
          @click="pick(w.k)"
        >
          <svg
            class="ic"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          >
            <path v-for="(d, i) in ICON[w.k]" :key="i" :d="d" />
          </svg>
          <span>{{ w.n }}</span>
        </button>

        <p v-if="err" class="msg err">
          {{ err }}
          <a v-if="fallback" :href="fallback" target="_blank" rel="noopener">打开登录页</a>
        </p>
        <p v-else-if="pending" class="msg">登录窗口已打开，登录完成后会自动进入。</p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { ssoUrl } from '../sso'
import { setUser } from '../session'
import hero from '../assets/login-hero.jpg'

const route = useRoute()
const router = useRouter()

/** 登录成功：记下会话，回到原本要去的页面 */
function afterLogin(u) {
  setUser(u)
  const from = String(route.query.from || '/')
  router.replace(from.startsWith('/') ? from : '/')
}

const WAYS = [
  { k: 'qr', n: '扫码登录' },
  { k: 'at', n: '账号密码登录' }
]

const ICON = {
  qr: ['M4.4 4.4h5.2v5.2H4.4zM14.4 4.4h5.2v5.2h-5.2zM4.4 14.4h5.2v5.2H4.4zM14.4 14.4h5.2v5.2h-5.2z'],
  at: [
    'M6.6 10.6h10.8a1.6 1.6 0 0 1 1.6 1.6v6.6a1.6 1.6 0 0 1-1.6 1.6H6.6A1.6 1.6 0 0 1 5 18.8v-6.6a1.6 1.6 0 0 1 1.6-1.6z',
    'M8.6 10.6V7.8a3.4 3.4 0 0 1 6.8 0v2.8'
  ]
}

const err = ref('')
const fallback = ref('')
const pending = ref(false)

let win = null
let timer = null

function stop() {
  if (timer) clearInterval(timer)
  timer = null
  if (win && !win.closed) {
    try {
      win.close()
    } catch {
      /* 跨域关闭失败无所谓 */
    }
  }
  win = null
}

/** 登录窗是别的站点，读不到状态，只能问自己的 /me */
function poll() {
  if (timer) clearInterval(timer)
  timer = setInterval(async () => {
    try {
      const u = await api.me()
      stop()
      pending.value = false
      afterLogin(u)
      return
    } catch {
      /* 还没登录 */
    }
    if (win && win.closed) {
      stop()
      pending.value = false
      err.value = '登录没有完成，可以再点一次'
    }
  }, 1200)
}

async function pick(mode) {
  if (pending.value) return
  err.value = ''
  fallback.value = ''
  pending.value = true
  try {
    const url = await ssoUrl(mode)
    win = window.open(url, 'kehub-sso', 'width=520,height=680,menubar=no,toolbar=no')
    if (!win) {
      pending.value = false
      fallback.value = url
      err.value = '登录窗口被浏览器拦截了'
      return
    }
    poll()
  } catch (e) {
    pending.value = false
    err.value = e.message || '打不开登录页，稍后再试'
  }
}

onBeforeUnmount(stop)
</script>

<style scoped>
/* 无背景：纯白，不铺图也不铺灰 */
.page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: #fff;
}

/* 这一块照搬主站登录窗：圆角、阴影、头图、两行登录方式 */
.card {
  width: 100%;
  max-width: 420px;
  overflow: hidden;
  border-radius: 12px;
  background: #fff;
  color: #1a1a1a;
  box-shadow: 0 8px 28px rgb(0 0 0 / 0.16);
}

.hero {
  display: block;
  width: 100%;
  aspect-ratio: 1728 / 640;
  object-fit: cover;
}

.body {
  display: flex;
  flex-direction: column;
  padding: 20px 24px 24px;
}

.way {
  display: flex;
  align-items: center;
  height: 48px;
  margin-bottom: 10px;
  padding: 0 16px;
  border: 0;
  border-radius: 10px;
  background: #f2f2ef;
  color: #1a1a1a;
  font-size: 15px;
  text-align: left;
  cursor: pointer;
}

.way:hover:not(:disabled) {
  background: #e8e8e4;
}

.way:disabled {
  opacity: 0.55;
  cursor: default;
}

.ic {
  width: 20px;
  height: 20px;
  margin-right: 12px;
  color: #5f5f5f;
}

.msg {
  margin: 2px 0 0;
  font-size: 13px;
  color: #6b6f63;
}

.msg.err {
  color: #b3261e;
}

.msg a {
  margin-left: 6px;
}
</style>
