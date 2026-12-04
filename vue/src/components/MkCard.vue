<template>
  <!-- 市场卡片：无头图（不放封面），只留 标题 / 作者·时间 / 数据 / 立即查看 -->
  <article class="mk-card" :aria-label="item.title">
    <h3 class="mk-title" :title="item.title">{{ item.title }}</h3>

    <!-- 发送者 + 时间 -->
    <div class="mk-meta">
      <img v-if="item.senderAvatar" class="mk-ava" :src="item.senderAvatar" alt="" />
      <span v-else class="mk-ava" :style="{ background: avatarColor }" aria-hidden="true">{{ avatarChar }}</span>
      <span class="mk-sender">{{ item.sender || '匿名作者' }}</span>
      <span class="mk-sep">·</span>
      <span class="mk-time">{{ timeText }}</span>
    </div>

    <!-- 数据 + 立即查看 -->
    <div class="mk-foot">
      <div class="mk-stats">
        <span class="mk-stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M8.4 4.8 16.2 12l-7.8 7.2z" />
          </svg>
          {{ item.views }}
        </span>
        <span class="mk-stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M12 20.2S3.8 15.4 3.8 9.6A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.2 2.9c0 5.8-8.2 10.6-8.2 10.6z" />
          </svg>
          {{ item.likes }}
        </span>
        <span class="mk-stat">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.2 11.4a7.6 7.6 0 0 1-8.2 7.4 8.9 8.9 0 0 1-2.5-.35L4.6 20.2l1.3-3.7a7.2 7.2 0 0 1-1.9-5.1 7.6 7.6 0 0 1 8.2-7.4 7.6 7.6 0 0 1 8 7.4z" />
          </svg>
          {{ item.comments }}
        </span>
      </div>

      <mdui-button variant="tonal" class="mk-go" @click.stop="open">
        立即查看
        <Icon slot="icon" name="chevron" />
      </mdui-button>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { fromNow } from '../utils/time'

const props = defineProps({
  /** 列表接口返回的作品对象（市场项 = kind:'js'） */
  item: { type: Object, required: true }
})

const router = useRouter()

function open() {
  if (props.item.wid) router.push(`/work/${props.item.wid}`)
}

function hash(str) {
  let h = 0
  for (let i = 0; i < String(str).length; i++) h = (h * 31 + String(str).charCodeAt(i)) >>> 0
  return h
}

const avatarChar = computed(() => String(props.item.sender || '?').trim().charAt(0).toUpperCase())
const avatarColor = computed(() => `hsl(${(hash(props.item.sender || 'x') * 137.508) % 360}, 55%, 48%)`)
const timeText = computed(() => fromNow(props.item.publishedAt))
</script>

<style scoped>
.mk-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 16px 12px;
  background: rgb(var(--mdui-color-surface));
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 12px;
  color: rgb(var(--mdui-color-on-surface));
  font-size: 13px;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}

.mk-card:hover {
  border-color: rgb(var(--mdui-color-primary));
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
}

.mk-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  line-height: 1.4;
  /* 固定两行高度，同一行的卡片底部对齐 */
  min-height: 2.8em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}

/* ---------- 作者 + 时间 ---------- */
.mk-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.mk-ava {
  width: 18px;
  height: 18px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  color: #fff;
  font-size: 11px;
  line-height: 1;
  object-fit: cover;
  user-select: none;
}

.mk-sender {
  color: rgb(var(--mdui-color-on-surface));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.mk-sep {
  opacity: 0.5;
}

.mk-time {
  flex: none;
  white-space: nowrap;
}

/* ---------- 数据 + 按钮 ---------- */
.mk-foot {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 10px;
}

.mk-stats {
  display: flex;
  align-items: center;
  gap: 14px;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.mk-stat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.mk-stat svg {
  width: 14px;
  height: 14px;
  flex: none;
}

.mk-go {
  margin-left: auto;
  flex: none;
  --shape-corner: 9px;
  font-size: 13px;
}
</style>
