<template>
  <div class="layout">
    <!-- 全站背景：没选卡片时放每日风景图，选了就换成那张封面。
         两层交替做交叉淡入，因为 background-image 本身没法过渡，只能靠叠两张图切 opacity -->
    <div class="backdrop" :class="{ 'is-daily': !image, 'is-fill': fit === 'cover' }" aria-hidden="true">
      <div
        v-for="(src, i) in layers"
        :key="i"
        class="bd-layer"
        :class="{ 'is-on': i === active }"
        :style="src ? { backgroundImage: `url('${src}')` } : null"
      ></div>

      <span class="bd-scrim"></span>
      <span class="bd-veil"></span>
    </div>

    <!-- 顶栏：整页宽度 -->
    <TopBar />

    <!-- 主体：侧栏 + 视图出口 -->
    <div class="body">
      <Sidebar />

      <main class="main">
        <router-view />
      </main>
    </div>

    <!-- 登录方式选择（扫码 / 密码）。放外壳里，顶栏和路由守卫都能唤起它 -->
    <LoginDialog />

    <!-- 退出登录的二次确认。顶栏头像菜单和设置页两个入口共用这一个 -->
    <LogoutDialog />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import TopBar from '../components/TopBar.vue'
import Sidebar from '../components/Sidebar.vue'
import LoginDialog from '../components/LoginDialog.vue'
import LogoutDialog from '../components/LogoutDialog.vue'
import { useBackdrop } from '../composables/useBackdrop'
import { useDailyBg } from '../composables/useDailyBg'

const { image, fit, clearBackdrop } = useBackdrop()
const { dailyImage } = useDailyBg()

/* 有卡片背景就优先它，否则用每日风景图 */
const source = computed(() => image.value || dailyImage.value)

/* 两层轮流显示：要切图时把新图塞进当前没显示的那层，
   再把 is-on 挪过去，两层的 opacity 各自过渡就叠出交叉淡入 */
const layers = ref(['', ''])
const active = ref(0)
let token = 0

watch(source, (src) => {
  if (!src) {
    layers.value = ['', '']
    active.value = 0
    return
  }

  /* 先预载：图没下载完就切会出现闪白，等 load 完再换层 */
  const my = ++token
  const img = new Image()
  img.onload = () => {
    if (my !== token) return // 期间又点了别的卡片，旧的这次作废
    const next = 1 - active.value
    layers.value[next] = src
    active.value = next
  }
  img.src = src
}, { immediate: true })

/* Esc 收回背景图，回到纯黑幕 */
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') clearBackdrop()
})
</script>

<style scoped>
/* 应用外壳：整页不滚，滚动交给内部区域 */
.layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  overflow: hidden;
}

/* 背景层钉在视口上，压在内容和 body 底色之间 */
.backdrop {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
}

/* 单张图：宽度铺满、高度按比例、从顶部开始，超出视口的部分裁在下面 */
.bd-layer {
  position: absolute;
  inset: 0;
  background-position: center top;
  background-repeat: no-repeat;
  background-size: 100% auto;
  opacity: 0;
  transition: opacity 260ms ease;
}

/* 每日风景图 / 主页头图是整幅照片，按屏铺满更自然 */
.backdrop.is-daily .bd-layer,
.backdrop.is-fill .bd-layer {
  background-size: cover;
  background-position: center;
}

.bd-layer.is-on {
  opacity: 1;
}

/* 黑幕：和游戏卡片同一套色标，底部最重，保证前景文字能读 */
.bd-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: linear-gradient(
    to top,
    rgb(0 0 0 / 0.82) 0%,
    rgb(0 0 0 / 0.64) 34%,
    rgb(0 0 0 / 0.40) 62%,
    rgb(0 0 0 / 0.12) 100%
  );
}

/* 白纱：盖在最上层，把图冲淡成浅色调（风景图和卡片图一视同仁） */
.bd-veil {
  position: absolute;
  inset: 0;
  z-index: 2;
  background: rgb(255 255 255 / 0.55);
}

/* 深色下反过来：白纱换成黑纱，把图压暗而不是冲淡 */
:global(.mi-theme-dark) .bd-veil {
  background: rgb(0 0 0 / 0.55);
}

@media (prefers-color-scheme: dark) {
  :global(.mi-theme-auto) .bd-veil {
    background: rgb(0 0 0 / 0.55);
  }
}

.body {
  flex: 1;
  min-height: 0;
  display: flex;
}

.main {
  flex: 1;
  min-width: 0;
  overflow-y: auto;
}
</style>
