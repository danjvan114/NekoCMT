<template>
  <div class="page">
    <!-- 顶部：左侧时钟 + 天气（电视桌面那种），右侧公告栏 -->
    <section class="hero">
      <div class="hero-main hero-blank">
        <HomeClock />
      </div>
      <HomeNotice class="hero-side" />
    </section>

    <!-- 官方动态 -->
    <section class="feed">
      <header class="sec-head">
        <h2 class="sec-title">官方动态</h2>
        <span class="sec-sub">官方发布的公告与活动</span>
      </header>

      <div class="feed-body">
        <BannerCard v-for="b in BANNERS" :key="b.name" :item="b" />
      </div>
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
import HomeNotice from '../components/HomeNotice.vue'
import HomeClock from '../components/HomeClock.vue'
import BannerCard from '../components/BannerCard.vue'
import { BANNERS } from '../data/banners'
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

/* 顶部左侧：时钟 + 天气，垂直居中在留白区里 */
.hero-blank {
  min-height: 250px;
  display: flex;
  align-items: center;
}

/* 右侧公告栏先隐藏，结构留着，改 display 就能回来 */
.hero-side {
  display: none;
}

/* ---------- 官方动态 ----------
   标题栏直接复用 .sec-head，和「最新推荐」同一个样子；
   卡片与「最新推荐」同规格（220px / 16:9），一行排满换下一行，
   总高到 300px 就不长了，多出来的在框里纵向滚动。 */
.feed-body {
  display: grid;
  grid-template-columns: repeat(auto-fill, 220px);
  align-content: start;
  justify-content: start;
  gap: 16px;
  max-height: 300px;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 4px; /* 滚动条不压住卡片 */
}

/* 还没放卡片时不占位，只留标题栏 */
.feed-body:empty {
  display: none;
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
  color: var(--mi-color-on-surface);
}

.sec-sub {
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

.sec-more {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
  text-decoration: none;
}

.sec-more svg {
  width: 14px;
  height: 14px;
}

.sec-more:hover {
  color: var(--mi-color-primary);
}

/* 网格排列：卡片保持 220px 原尺寸，一行放不下就换行 */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, 220px);
  gap: 16px;
}

.hint {
  margin: 18px 0 0;
  text-align: center;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

/* 窄屏：公告栏落到 banner 下面 */
@media (max-width: 900px) {
  .hero {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
