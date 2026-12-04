<template>
  <div class="page">
    <!-- 顶部：标题 + 搜索 + 排序 -->
    <div class="top">
      <h1 class="page-title">我的收藏</h1>

      <mdui-text-field
        v-model="q"
        class="search"
        variant="outlined"
        placeholder="在收藏里搜索"
        enterkeyhint="search"
        clearable
      >
        <Icon slot="end-icon" name="search" />
      </mdui-text-field>

      <mdui-button variant="outlined" class="sort" @click="toggleSort">
        <Icon slot="icon" name="download" class="sort-ico" :class="{ asc: !desc }" />
        {{ sortLabel }}
      </mdui-button>
    </div>

    <!-- 分类筛选：mdui 的 filter 纸片。
         刻意不加 selectable —— 它会自己切换选中态，和「单选筛选」的语义打架。
         只绑 :selected 由 Vue 全权控制，样式照样生效 -->
    <div class="filters">
      <mdui-chip
        v-for="c in CATS"
        :key="c.key"
        variant="filter"
        :selected="c.key === cat"
        @click="pickCat(c.key)"
      >
        {{ c.label }}
        <span class="cnt">{{ countOf(c.key) }}</span>
      </mdui-chip>
    </div>

    <p v-if="err" class="hint">{{ err }}</p>

    <!-- 收藏列表 -->
    <div v-if="list.length" class="grid">
      <div v-for="w in list" :key="w.wid" class="cell">
        <NkCard :wid="w.wid" />

        <!-- 这个按钮压在封面图上，需要自己的对比度，所以不走 mdui 按钮的配色 -->
        <button class="unfav" type="button" @click="unfav(w.wid)">
          <Icon name="heart" class="unfav-ico" />
          取消收藏
        </button>
      </div>
    </div>

    <!-- 空态 -->
    <div v-else class="empty">
      <Icon name="heart" class="empty-ico" />
      <b>{{ loading ? '正在加载…' : emptyTitle }}</b>
      <p>{{ emptyText }}</p>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import Icon from '../components/Icon.vue'
import NkCard from '../components/NkCard.vue'
import { api } from '../api'
import { useSession } from '../composables/useSession'

/* 分类。注意：后端目前只有「作品」可以被收藏，
   素材 / 文章 / 帖子 这几类实体还没建，所以它们的数量恒为 0、列表是空的。
   等这几类做出来，把 SUPPORTED 和 load() 里的筛选条件补上即可。 */
const CATS = [
  { key: 'all', label: '全部' },
  { key: 'work', label: '作品' },
  { key: 'asset', label: '素材' },
  { key: 'article', label: '文章' },
  { key: 'post', label: '帖子' }
]

/** 有后端数据支撑的分类 */
const SUPPORTED = ['all', 'work']

const cat = ref('all')
const q = ref('')
const desc = ref(true)

const list = ref([])
const loading = ref(true)
const err = ref('')

const { stats } = useSession()

const sortLabel = computed(() => (desc.value ? '最近收藏' : '最早收藏'))

const emptyTitle = computed(() =>
  SUPPORTED.includes(cat.value) ? '这里还没有收藏' : `还没有收藏的${labelOf(cat.value)}`
)

const emptyText = computed(() => {
  if (SUPPORTED.includes(cat.value)) return '在作品页点一下爱心，就会收进这里。'
  return '这一类的收藏功能还没开放，先把作品收藏起来吧。'
})

function labelOf(key) {
  return (CATS.find((c) => c.key === key) || {}).label || ''
}

/** 分类计数。只有作品类有真实数据，其余是 0 */
function countOf(key) {
  return SUPPORTED.includes(key) ? stats.value.favs : 0
}

async function load() {
  if (!SUPPORTED.includes(cat.value)) {
    list.value = []
    loading.value = false
    return
  }

  loading.value = true
  err.value = ''
  try {
    const r = await api.works({
      fav: 1,
      q: q.value.trim(),
      sort: desc.value ? 'new' : 'old',
      size: 60
    })
    list.value = r.list
  } catch (e) {
    err.value = e.message || '加载失败'
    list.value = []
  } finally {
    loading.value = false
  }
}

function pickCat(key) {
  if (cat.value === key) return
  cat.value = key
  load()
}

function toggleSort() {
  desc.value = !desc.value
  load()
}

/* 输入防抖 */
let timer = 0
watch(q, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 320)
})

onMounted(load)

/** 取消收藏：接口是对调接口，调用即取关 */
async function unfav(wid) {
  try {
    await api.fav(wid)
    list.value = list.value.filter((w) => w.wid !== wid)
    if (stats.value.favs > 0) stats.value = { ...stats.value, favs: stats.value.favs - 1 }
  } catch (e) {
    err.value = e.message || '取消失败'
  }
}
</script>

<style scoped>
.page {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* ---------- 顶部 ---------- */
.top {
  display: flex;
  align-items: center;
  gap: 14px;
}

.page-title {
  margin: 0;
  flex: none;
  font-size: 20px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.search {
  flex: 1;
  min-width: 0;
}

/* mdui 组件内部只能通过 ::part() 定制 */
.search::part(container) {
  height: 44px;
  border-radius: 10px;
}

.sort {
  flex: none;
  --shape-corner: 10px;
}

.sort-ico {
  font-size: 17px;
  transition: transform 0.18s;
}

/* 升序时把箭头翻过来，复用同一个图标 */
.sort-ico.asc {
  transform: rotate(180deg);
}

/* ---------- 分类 ---------- */
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.filters mdui-chip {
  font-size: 13px;
}

/* 选中态默认是 secondary-container，这里改成主色（对齐设计稿） */
.filters mdui-chip[selected] {
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
}

/* mdui 的颜色变量是逗号分隔的 RGB 三元组，不能写 rgb(var(--x) / 0.3) */
.cnt {
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  margin-left: 2px;
  display: inline-grid;
  place-items: center;
  border-radius: 10px;
  background: rgb(var(--mdui-color-surface-container-high));
  color: rgb(var(--mdui-color-on-surface-variant));
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
}

.filters mdui-chip[selected] .cnt {
  background: rgb(var(--mdui-color-on-primary));
  color: rgb(var(--mdui-color-primary));
}

/* ---------- 卡片网格 ---------- */
.hint {
  margin: 0;
  font-size: 13px;
  color: rgb(var(--mdui-color-error));
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}

.cell {
  position: relative;
  min-width: 0;
}

/* 悬停才露出的「取消收藏」：压在封面上，所以用半透明黑 + 白字 */
.unfav {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border: none;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.58);
  color: #fff;
  font-size: 12px;
  font-family: inherit;
  white-space: nowrap;
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s, background 0.15s;
}

.cell:hover .unfav,
.unfav:focus-visible {
  opacity: 1;
}

.unfav:hover {
  background: rgba(0, 0, 0, 0.76);
}

.unfav-ico {
  font-size: 14px;
}

/* ---------- 空态 ---------- */
.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 72px 20px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.empty-ico {
  font-size: 34px;
  opacity: 0.6;
}

.empty b {
  margin-top: 6px;
  font-size: 14px;
  color: rgb(var(--mdui-color-on-surface));
}

.empty p {
  margin: 0;
  font-size: 13px;
}
</style>
