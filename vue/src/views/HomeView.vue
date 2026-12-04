<template>
  <div class="page">
    <!-- 顶部：左 banner + 右公告栏 -->
    <section class="hero">
      <HomeBanner class="hero-main" />
      <HomeNotice class="hero-side" />
    </section>

    <!-- 最新推荐 -->
    <section class="recommend">
      <header class="sec-head">
        <h2 class="sec-title">最新推荐</h2>
        <span class="sec-sub">根据最近投稿时间精选</span>
        <router-link class="sec-more" to="/library">
          进入试玩库
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 5.5 15.5 12 9 18.5" />
          </svg>
        </router-link>
      </header>

      <div class="grid">
        <NkCard v-for="id in wids" :key="id" :wid="id" />
      </div>

      <p v-if="err" class="hint">{{ err }}</p>
      <p v-else-if="!wids.length" class="hint">正在加载…</p>
    </section>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { api } from '../api'
import HomeBanner from '../components/HomeBanner.vue'
import HomeNotice from '../components/HomeNotice.vue'
import NkCard from '../components/NkCard.vue'

/* 最新推荐：按投稿时间倒序取前 10 件，卡片自己按 wid 去取详情 */
const wids = ref([])
const err = ref('')

onMounted(async () => {
  try {
    const r = await api.works({ sort: 'new', size: 10 })
    wids.value = r.list.map((w) => w.wid)
  } catch (e) {
    err.value = e.message || '作品加载失败'
    console.warn('[home] works failed:', e)
  }
})
</script>

<style scoped>
/* 视图只负责自己的内容，外层外壳（顶栏 / 侧栏 / 滚动）由 MainLayout 提供 */
.page {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 26px;
}

/* ---------- 顶部两栏 ---------- */
.hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 320px;
  gap: 20px;
  align-items: start;
}

.hero-main,
.hero-side {
  min-width: 0;
}

/* ---------- 最新推荐 ---------- */
.sec-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 14px;
}

.sec-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.sec-sub {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.sec-more {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
  text-decoration: none;
}

.sec-more svg {
  width: 14px;
  height: 14px;
}

.sec-more:hover {
  color: rgb(var(--mdui-color-primary));
}

/* 固定卡片宽度，超出就横向滚动；滚动条隐藏（卡片自己定宽，单张也不会被撑大） */
.grid {
  display: flex;
  gap: 16px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  scrollbar-width: none;        /* Firefox */
  -ms-overflow-style: none;     /* 旧 Edge / IE */
  padding-bottom: 4px;          /* 给滚动留点呼吸，避免底部被裁 */
}

.grid::-webkit-scrollbar {
  display: none;                /* Chrome / Edge / Safari */
}

.grid > * {
  flex: 0 0 220px;              /* 不伸缩、不换行，永远 220px */
  max-width: 220px;
  scroll-snap-align: start;
}

.hint {
  margin: 18px 0 0;
  text-align: center;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* 窄屏：公告栏落到 banner 下面 */
@media (max-width: 900px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
