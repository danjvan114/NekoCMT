<template>
  <section class="banner">
    <!-- 大图 -->
    <div class="stage">
      <img class="stage-bg" :src="current.pic" :alt="current.name" />
      <div class="stage-mask"></div>

      <!-- 左右切换 -->
      <template v-if="BANNERS.length > 1">
        <button class="nav prev" type="button" aria-label="上一个" @click="go(-1)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14.6 5.4 8 12l6.6 6.6" />
          </svg>
        </button>
        <button class="nav next" type="button" aria-label="下一个" @click="go(1)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9.4 5.4 16 12l-6.6 6.6" />
          </svg>
        </button>
      </template>

      <div class="stage-inner">
        <div v-if="tags.length" class="bq">
          <span v-for="t in tags" :key="t" class="bq-item">{{ t }}</span>
        </div>

        <h1 class="name">{{ current.name }}</h1>
        <p class="det">{{ current.det }}</p>

        <div class="foot">
          <button class="go" type="button" @click="runAction(current)">
            立即查看
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4.5 12h14" />
              <path d="m13 6.6 5.4 5.4L13 17.4" />
            </svg>
          </button>

          <div class="price" style="display: none">
            <span class="price-label">当前价格</span>
            <span class="price-value">{{ current.price || '免费' }}</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 缩略图切换 -->
    <div class="thumbs">
      <button
        v-for="(item, i) in BANNERS"
        :key="item.pic"
        class="thumb"
        :class="{ active: i === index }"
        type="button"
        @click="index = i"
      >
        <span class="thumb-pic"><img :src="item.pic" :alt="item.name" loading="lazy" /></span>
        <span class="thumb-name">{{ item.name }}</span>
      </button>
    </div>
  </section>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'

/* ===================== Banner 内容（只改这里） =====================
   字段：
     pic   图片地址
     bq    标签，写 "冒险 独立游戏 剧情" 或 ["冒险","独立游戏"] 都行
     name  名称（大标题）
     det   简介
     js    点击「立即探索」后执行的代码。可以写字符串，也可以直接写函数
           （字符串里能拿到 ctx，例："ctx.router.push('/play/1')"）
     price 可选，默认「免费」
   图片资源：https://pan2.pgrm.top/pic/epg1.png ~ epg9.png            */
const BANNERS = [
  {
    pic: 'https://cdn-community.bcmcdn.com/47/community/A7e0BFiHoDm8xoLgwEMZr1xOpGrQV8XRC34GndDNU7I5.avif?hash=FqCEbnyFJrffLMOl_mKXjd6oWhv1',
    bq: 'kitterHub 第三方 ',
    name: '灵岛',
    det: 'https://lingdaotest.kitter.cn/',
    js: "window.open('https://kitter.cn', '_blank')"
  },
  {
    pic: 'https://store.kittennexpanse.site/files/wshot-i5mq86oe-mvchp67w-0',
    bq: '社区官方',
    name: '点猫网盘',
    det: '超级好用的网盘，支持大文件上传、分享、在线预览、在线播放。找作者还可以白嫖会员哦~~~~~（）',
    js: "window.open('https://store.kittennexpanse.site/work/cd17533581fe', '_blank')"
  },
  {
    pic: '',
    bq: '广告招租',
    name: '广告位招租',
    det: '免费提供广告位，欢迎联系2690180230（QQ）喵喵。让更多人看到你的作品！',
    js: "window.open('https://qm.qq.com/q/G14upfWNIm', '_blank')"
  },
    {
    pic: 'https://cdn-community.bcmcdn.com/47/community/yGbwfzAgXTqdziJiyNEPC8BT3rxzGc0KNCfMVHM2kacR.png?hash=Fjh57yZ-ESdsy0vTG8lcyMkYV9lV',
    bq: '',
    name: 'Boxcef Community',
    det: 'Boxcef Community 是一个社区',
    js: "window.open('https://boxcef.top/', '_blank')"
  }
  
  


  
]

/* ================================================================= */

const router = useRouter()
const index = ref(0)

const current = computed(() => BANNERS[index.value] || {})
const tags = computed(() => toTags(current.value.bq))

function toTags(bq) {
  if (!bq) return []
  const list = Array.isArray(bq) ? bq : String(bq).split(/[\s,，、/|]+/)
  return list.map((s) => String(s).trim()).filter(Boolean)
}

/* 左右切换（首尾循环） */
function go(step) {
  const n = BANNERS.length
  if (n < 2) return
  index.value = (index.value + step + n) % n
}

/* 执行 JSON 里写的 js */
function runAction(slide) {
  const js = slide?.js
  if (!js) return

  if (typeof js === 'function') {
    js({ router, slide })
    return
  }

  try {
    // 字符串形式的代码，可用 ctx.router / ctx.slide
    // eslint-disable-next-line no-new-func
    new Function('ctx', js)({ router, slide })
  } catch (e) {
    console.warn('[home-banner] js 执行失败：', e)
  }
}
</script>

<style scoped>
.banner {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}

/* ---------- 大图 ---------- */
.stage {
  position: relative;
  height: 250px;
  border-radius: 14px;
  overflow: hidden;
  background: rgb(var(--mdui-color-surface-container));
}

.stage-bg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 文字压在图片上，所以左侧压一层暗色渐变（这里的白色是刻意的，不跟主题走） */
.stage-mask {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, rgba(0, 0, 0, 0.78) 0%, rgba(0, 0, 0, 0.55) 40%, rgba(0, 0, 0, 0) 76%);
}

/* 左右切换箭头：压在图片上，所以用半透明黑底 + 白箭头（不跟主题走） */
.nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  z-index: 2;
  width: 38px;
  height: 38px;
  display: grid;
  place-items: center;
  padding: 0;
  border: 1px solid rgba(255, 255, 255, 0.22);
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.32);
  color: #fff;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.nav svg {
  width: 20px;
  height: 20px;
}

.nav:hover {
  background: rgba(0, 0, 0, 0.58);
  border-color: rgba(255, 255, 255, 0.4);
}

.prev {
  left: 12px;
}

.next {
  right: 12px;
}

.stage-inner {
  position: relative;
  height: 100%;
  max-width: 460px;
  /* 左右留出箭头的宽度，避免压到文字 */
  padding: 22px 58px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 9px;
  color: #fff;
}

.bq {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.bq-item {
  height: 22px;
  padding: 0 10px;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  background: rgba(255, 255, 255, 0.14);
  font-size: 12px;
}

.name {
  margin: 0;
  font-size: 30px;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: 0.5px;
}

.det {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: rgba(255, 255, 255, 0.86);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.foot {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 5px;
}

.go {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 20px;
  border: none;
  border-radius: 999px;
  background: #fff;
  color: #16181d;
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  transition: background 0.15s;
}

.go svg {
  width: 16px;
  height: 16px;
}

.go:hover {
  background: rgba(255, 255, 255, 0.86);
}

.price {
  display: flex;
  flex-direction: column;
  line-height: 1.35;
}

.price-label {
  font-size: 11px;
  color: rgba(255, 255, 255, 0.7);
}

.price-value {
  font-size: 17px;
  font-weight: 700;
}

/* ---------- 缩略图 ---------- */
.thumbs {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 10px;
}

.thumb {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 0;
  border: none;
  background: none;
  font-family: inherit;
  cursor: pointer;
}

/* 图片脱离文档流，否则固有比例会撑高容器、让 aspect-ratio 失效 */
.thumb-pic {
  position: relative;
  display: block;
  aspect-ratio: 5 / 2;
  border-radius: 10px;
  overflow: hidden;
  border: 2px solid transparent;
  background: rgb(var(--mdui-color-surface-container));
  transition: border-color 0.15s;
}

.thumb-pic img {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.thumb.active .thumb-pic {
  border-color: rgb(var(--mdui-color-primary));
}

.thumb-name {
  font-size: 12px;
  text-align: center;
  color: rgb(var(--mdui-color-on-surface-variant));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.thumb.active .thumb-name {
  color: rgb(var(--mdui-color-on-surface));
  font-weight: 600;
}
</style>
