<template>
  <section v-if="LIST.length" class="rising">
    <header class="head">
      <span class="fire" aria-hidden="true">🔥</span>
      <h2 class="title">{{ TITLE }}</h2>
      <span class="sub">{{ SUB }}</span>
    </header>

    <div class="grid">
      <button
        v-for="(it, i) in LIST"
        :key="it.wid"
        class="item"
        type="button"
        @click="emit('open', it)"
      >
        <span class="pic">
          <img :src="it.pic" :alt="it.name" loading="lazy" />
          <span class="rank" :class="{ hot: i < 3 }">{{ i + 1 }}</span>
        </span>

        <span class="name" :title="it.name">{{ it.name }}</span>

        <span class="meta">
          <span v-if="it.avatar" class="avatar has-img" aria-hidden="true">
            <img :src="it.avatar" alt="" loading="lazy" />
          </span>
          <span v-else class="avatar" :style="{ background: avatarColor(it.author) }" aria-hidden="true">{{ initial(it.author) }}</span>
          <span class="author">{{ it.author }}</span>
          <span class="sep">-</span>
          <span class="views">{{ it.views }} 次浏览</span>
        </span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { api } from '../api'

/* 本周黑马：按浏览量取前 10 件。名次 = 数组顺序，第 1 项就是第 1 名 */
const TITLE = '本周黑马'
const SUB = '近 7 天发布，按浏览与互动综合排序'

const LIST = ref([])

const emit = defineEmits(['open'])

onMounted(async () => {
  try {
    const r = await api.works({ sort: 'hot', size: 10 })
    LIST.value = r.list.map((w) => ({
      wid: w.wid,
      pic: w.image,
      name: w.title,
      author: w.sender,
      avatar: w.senderAvatar,
      views: w.views
    }))
  } catch (e) {
    console.warn('[week-rising] load failed:', e)
  }
})

function initial(name) {
  return (name || '?').trim().charAt(0)
}

function avatarColor(name) {
  let h = 0
  const s = String(name || 'x')
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return `hsl(${(h * 137.508) % 360}, 55%, 48%)`
}
</script>

<style scoped>
.rising {
  min-width: 0;
}

.head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin-bottom: 12px;
}

.fire {
  font-size: 15px;
  line-height: 1;
}

.title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.sub {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* ---------- 排行卡片 ---------- */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 12px;
}

.item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 10px;
  background: rgb(var(--mdui-color-surface));
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.item:hover {
  border-color: rgb(var(--mdui-color-primary));
  background: rgb(var(--mdui-color-surface-container));
}

/* 图片脱离文档流，否则固有比例会撑高容器、让 aspect-ratio 失效 */
.pic {
  position: relative;
  display: block;
  aspect-ratio: 16 / 9;
  border-radius: 7px;
  overflow: hidden;
  background: rgb(var(--mdui-color-surface-container));
}

.pic img {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 名次角标压在封面左上角：半透明黑底，任何封面上都能看清 */
.rank {
  position: absolute;
  top: 0;
  left: 0;
  min-width: 24px;
  height: 22px;
  padding: 0 6px;
  display: grid;
  place-items: center;
  border-bottom-right-radius: 7px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  line-height: 1;
}

.rank.hot {
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
}

.name {
  font-size: 13px;
  font-weight: 600;
  color: rgb(var(--mdui-color-on-surface));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.meta {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: 11px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.avatar {
  width: 14px;
  height: 14px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  color: #fff;
  font-size: 9px;
  line-height: 1;
}

.avatar.has-img {
  padding: 0;
  background: rgb(var(--mdui-color-surface-container));
  overflow: hidden;
}

.avatar.has-img img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.author {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.sep {
  flex: none;
  opacity: 0.6;
}

.views {
  flex: none;
  white-space: nowrap;
}
</style>
