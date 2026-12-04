<template>
  <div class="page">
    <!-- 顶部：标题 + 搜索 + 随机看看 -->
    <div class="top">
      <h1 class="page-title">发现</h1>

      <!-- 回车即搜：mdui-text-field 聚焦时按回车会提交所在表单，所以套一层 form。
           平时靠下面的防抖 watcher 自动查，回车只是立刻查一次。 -->
      <form class="search-wrap" @submit.prevent="applySearch">
        <mdui-text-field
          v-model="q"
          class="search"
          variant="outlined"
          placeholder="搜索稿件"
          enterkeyhint="search"
          clearable
        >
          <Icon slot="end-icon" name="search" />
        </mdui-text-field>
      </form>

      <mdui-button variant="filled" class="random" @click="randomPick">
        <Icon slot="icon" name="dice" />
        随机看看
      </mdui-button>
    </div>

    <!-- 筛选条 -->
    <div class="filter">
      <div class="cats">
        <!-- 只绑 :selected 由 Vue 控制，不用组件的 selectable（它会自己切换，和单选筛选打架） -->
        <mdui-chip
          v-for="c in CATS"
          :key="c.key"
          variant="filter"
          :selected="c.key === cat"
          @click="pickCat(c.key)"
        >
          <Icon slot="selected-icon" name="check" :stroke-width="2.4" />
          {{ c.label }}
        </mdui-chip>
      </div>

      <div class="sorts">
        <mdui-dropdown placement="bottom-end">
          <mdui-button slot="trigger" variant="text" class="sort">
            <Icon slot="icon" name="sort" />
            {{ sortLabel }}
          </mdui-button>

          <!-- 用 menu 自己的单选机制（selects + value + change），
               比给每个 item 绑 @click 更省事，还自带选中勾 -->
          <mdui-menu
            ref="sortMenu"
            class="sort-menu"
            selects="single"
            :value="sort"
            @change="onSortPick"
          >
            <mdui-menu-item v-for="s in SORTS" :key="s.key" :value="s.key">
              {{ s.label }}
            </mdui-menu-item>
          </mdui-menu>
        </mdui-dropdown>

        <mdui-button variant="text" class="sort">
          <Icon slot="icon" name="filter" />
          筛选
        </mdui-button>
      </div>
    </div>

    <!-- 本周黑马 -->
    <WeekRising @open="onOpenWork" />

    <!-- 全部作品 -->
    <section class="works">
      <div class="works-head">
        <template v-if="loading && !list.length">正在加载…</template>
        <template v-else-if="err">{{ err }}</template>
        <template v-else-if="q">“{{ q }}” 找到 {{ total }} 件作品</template>
        <template v-else>共 {{ total }} 件作品</template>
      </div>

      <!-- 搜索时命中的用户（按 uuid / 用户名匹配），点进个人主页 -->
      <div v-if="q && users.length" class="user-hits">
        <div class="user-hits-head">匹配到 {{ userTotal }} 位用户</div>
        <div class="user-row">
          <RouterLink
            v-for="u in users"
            :key="u.uid"
            class="user-chip"
            :to="`/profile?uid=${u.uid}`"
          >
            <span class="user-ava">
              <img v-if="u.avatar" :src="u.avatar" alt="" />
              <template v-else>{{ (u.nick || u.name || '?').charAt(0).toUpperCase() }}</template>
            </span>
            <span class="user-meta">
              <b class="user-name">{{ u.nick || u.name }}</b>
              <span class="user-uid">UID {{ u.uid }}</span>
            </span>
          </RouterLink>
        </div>
      </div>

      <div ref="gridEl" class="grid">
        <NkCard v-for="w in list" :key="w.wid" :wid="w.wid" :data-wid="w.wid" />
      </div>

      <!-- 无限滚动：滚到底部哨兵自动加载下一页 -->
      <div ref="sentinelEl" class="sentinel" aria-hidden="true"></div>
      <p v-if="list.length && page < pages" class="tail">
        {{ loading ? '正在加载更多…' : '继续向下滚动加载更多' }}
      </p>
      <p v-else-if="list.length && page >= pages" class="tail is-end">— 已经到底了 —</p>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import Icon from '../components/Icon.vue'
import WeekRising from '../components/WeekRising.vue'
import NkCard from '../components/NkCard.vue'

const route = useRoute()
const router = useRouter()

/* 分类 chips，key 和后端 works.cat 一致 */
const CATS = [
  { key: 'all', label: '全部' },
  { key: 'game', label: '游戏' },
  { key: 'anim', label: '动画' },
  { key: 'story', label: '故事' },
  { key: 'music', label: '音乐' },
  { key: 'draw', label: '绘画' },
  { key: 'math', label: '数学' },
  { key: 'science', label: '科学' },
  { key: 'other', label: '其他' }
]

const SORTS = [
  { key: 'new', label: '最新发布' },
  { key: 'hot', label: '最多浏览' },
  { key: 'like', label: '最多点赞' },
  { key: 'old', label: '最早发布' }
]

const cat = ref('all')
const sort = ref('new')
const page = ref(1)
const PER_PAGE = 24

/* 顶栏搜索会带 ?q= 过来 */
const q = ref(String(route.query.q || ''))

const list = ref([])
const total = ref(0)
const pages = ref(1)
const loading = ref(true)
const err = ref('')
const gridEl = ref(null)
const sentinelEl = ref(null)

/* 搜索命中的用户（uuid / 用户名）。发现页搜索时一并展示 */
const users = ref([])
const userTotal = ref(0)

const sortLabel = computed(() => (SORTS.find((s) => s.key === sort.value) || SORTS[0]).label)

/* change 事件里最稳的是从组件宿主上读 value（和 segmented-button-group 一个套路） */
const sortMenu = ref(null)

function onSortPick() {
  const v = sortMenu.value?.value
  if (typeof v === 'string' && v) pickSort(v)
}

/**
 * 拉作品列表。reset=true 时清空并回到第 1 页（切换分类 / 排序 / 搜索用）；
 * 否则把下一页 append 到现有列表后面（无限滚动用）。
 */
async function load(reset = true) {
  if (reset) {
    page.value = 1
    list.value = []
  }
  loading.value = true
  err.value = ''
  try {
    const r = await api.works({
      cat: cat.value,
      sort: sort.value,
      q: q.value.trim(),
      page: page.value,
      size: PER_PAGE
    })
    list.value = reset ? r.list : list.value.concat(r.list)
    total.value = r.total
    pages.value = r.pages
  } catch (e) {
    err.value = e.message || '加载失败'
    if (reset) {
      list.value = []
      total.value = 0
      pages.value = 1
    }
  } finally {
    loading.value = false
  }
}

/** 无限滚动：哨兵进入视口时拉下一页 */
function loadMore() {
  if (loading.value || page.value >= pages.value) return
  page.value += 1
  load(false)
}

/** 拉匹配的用户（不阻塞作品列表；失败就当没命中） */
async function loadUsers() {
  users.value = []
  userTotal.value = 0
  const kw = q.value.trim()
  if (!kw) return
  try {
    const r = await api.search(kw, 'user', 1)
    users.value = r.users || []
    userTotal.value = r.userTotal || 0
  } catch {
    /* 搜索用户失败不影响作品列表 */
  }
}

function pickCat(key) {
  if (cat.value === key) return
  cat.value = key
  load(true)
}

function pickSort(key) {
  if (sort.value === key) return
  sort.value = key
  load(true)
}

/* 输入框防抖，敲完停一下再查 */
let timer = 0
watch(q, () => {
  clearTimeout(timer)
  timer = setTimeout(applySearch, 320)
})

function applySearch() {
  clearTimeout(timer)
  // 同步到地址栏，刷新/分享还能复现这次搜索
  const next = q.value.trim()
  if (String(route.query.q || '') !== next) {
    router.replace({ path: '/library', query: next ? { q: next } : {} })
  }
  load(true)
  loadUsers()
}

/* 顶栏再搜一次时地址栏变了，这里跟着重查 */
watch(
  () => route.query.q,
  (v) => {
    const next = String(v || '')
    if (next !== q.value) {
      q.value = next
      load(true)
      loadUsers()
    }
  }
)

let observer = null

onMounted(() => {
  load()
  loadUsers()

  // 哨兵滚动到底自动加载下一页（提前 400px 预加载，滚起来更顺）
  observer = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) loadMore()
    },
    { rootMargin: '400px' }
  )
  if (sentinelEl.value) observer.observe(sentinelEl.value)
})

onBeforeUnmount(() => {
  if (observer) observer.disconnect()
})

/* 还没有作品详情页，先滚到抽中的那张卡片 */
function randomPick() {
  if (!list.value.length) return
  const hit = list.value[Math.floor(Math.random() * list.value.length)]
  gridEl.value?.querySelector(`[data-wid="${hit.wid}"]`)?.scrollIntoView({
    behavior: 'smooth',
    block: 'center'
  })
}

function onOpenWork(item) {
  if (item && item.wid) router.push(`/work/${item.wid}`)
}
</script>

<style scoped>
.page {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 18px;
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

.search-wrap {
  flex: 1;
  min-width: 0;
}

.search {
  width: 100%;
}

/* mdui 组件内部只能通过 ::part() 定制 */
.search::part(container) {
  height: 44px;
  border-radius: 10px;
}

.random {
  flex: none;
  --shape-corner: 10px;
}

/* ---------- 筛选条 ---------- */
.filter {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 10px;
  border-radius: 10px;
  background: rgb(var(--mdui-color-surface-container));
}

.cats {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

.cats mdui-chip {
  font-size: 13px;
}

/* 选中态默认是 secondary-container，这里改成主色（对齐设计稿） */
.cats mdui-chip[selected] {
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
}

.cats mdui-chip[selected]::part(selected-icon) {
  color: rgb(var(--mdui-color-on-primary));
}

.sorts {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.sort {
  --shape-corner: 9px;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* ---------- 全部作品 ---------- */
.works {
  min-width: 0;
}

.works-head {
  margin-bottom: 12px;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}

/* ---------- 命中用户 ---------- */
.user-hits {
  margin-bottom: 16px;
  padding: 14px 16px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 12px;
  background: rgb(var(--mdui-color-surface));
}

.user-hits-head {
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.user-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.user-chip {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 7px 12px 7px 7px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 999px;
  background: rgb(var(--mdui-color-surface-container));
  text-decoration: none;
  color: inherit;
  transition:
    border-color 0.15s,
    background 0.15s;
}

.user-chip:hover {
  border-color: rgb(var(--mdui-color-primary));
  background: rgb(var(--mdui-color-surface-container-high));
}

.user-ava {
  width: 32px;
  height: 32px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
}

.user-ava img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.user-meta {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.user-name {
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface));
}

.user-uid {
  font-size: 11px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* ---------- 无限滚动 ---------- */
.sentinel {
  height: 1px;
}

.tail {
  margin: 18px 0 0;
  text-align: center;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.tail.is-end {
  opacity: 0.7;
}
</style>
