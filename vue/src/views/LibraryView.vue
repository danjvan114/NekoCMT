<template>
  <div class="page">
    <!-- 筛选条 -->
    <div class="filter">
      <div class="cats">
        <button
          v-for="c in CATS"
          :key="c.key"
          type="button"
          class="cat"
          :class="{ 'is-on': c.key === cat }"
          @click="pickCat(c.key)"
        >
          {{ c.label }}
        </button>
      </div>

      <div class="sorts">
        <mi-menu :items="sortItems" align="end" @select="onSortSelect">
          <template #trigger>
            <mi-btn variant="text" class="sort">
              <template #icon><Icon name="sort" /></template>
              {{ sortLabel }}
            </mi-btn>
          </template>

          <template #item="{ item }">
            <Icon v-if="item.icon" class="menu-ic" :name="item.icon" />
            <span class="menu-label">{{ item.label }}</span>
          </template>
        </mi-menu>

        <mi-btn variant="text" class="sort">
          <template #icon><Icon name="filter" /></template>
          筛选
        </mi-btn>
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

      <div class="grid">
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
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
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
const sentinelEl = ref(null)

/* 搜索命中的用户（uuid / 用户名）。发现页搜索时一并展示 */
const users = ref([])
const userTotal = ref(0)

const sortLabel = computed(() => (SORTS.find((s) => s.key === sort.value) || SORTS[0]).label)

/** 排序菜单：选中的那条打勾 */
const sortItems = computed(() =>
  SORTS.map((s) => ({
    key: s.key,
    label: s.label,
    icon: s.key === sort.value ? 'check' : ''
  }))
)

function onSortSelect(item) {
  pickSort(item.key)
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
  const before = list.value.length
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
    // 服务端说还有页、却返回空数组：别再往下要了，否则会一直空转
    if (!reset && r.list.length === 0 && list.value.length === before) {
      pages.value = page.value
    }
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

/** 真正的滚动容器（.main），视口根算不准，直接拿它的矩形当边界 */
function scrollRoot() {
  let el = sentinelEl.value?.parentElement
  while (el) {
    const s = getComputedStyle(el)
    if (/(auto|scroll)/.test(s.overflowY)) return el
    el = el.parentElement
  }
  return null
}

const PRELOAD = 600 // 距离底部还有 600px 就开拉

/**
 * 补屏：追加一页之后，哨兵往往已经被推到很远，IntersectionObserver 不会再触发，
 * 界面就停在半屏等用户滚动。这里每次加载完量一次哨兵位置，
 * 如果还在「预载带」里就继续拉下一页，直到内容真的撑满（或没有下一页）。
 */
function topUp() {
  if (loading.value || err.value || page.value >= pages.value) return
  const el = sentinelEl.value
  if (!el) return
  const root = scrollRoot()
  const bottom = root ? root.getBoundingClientRect().bottom : window.innerHeight
  if (el.getBoundingClientRect().top < bottom + PRELOAD) loadMore()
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

/* 搜索入口只剩顶栏：地址栏 ?q= 变了就重查（下面那个 watcher），
   页码回到第 1 页 */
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
let raf = 0

/* 每次列表变长就补一次屏：DOM 更新完再量位置 */
watch(
  () => list.value.length,
  async () => {
    await nextTick()
    cancelAnimationFrame(raf)
    raf = requestAnimationFrame(topUp)
  }
)

onMounted(async () => {
  await nextTick()
  load()
  loadUsers()

  // 哨兵进预载带就继续拉；root 用真正的滚动容器，rootMargin 才和顶栏高度无关
  observer = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) topUp()
    },
    { root: scrollRoot(), rootMargin: `${PRELOAD}px` }
  )
  if (sentinelEl.value) observer.observe(sentinelEl.value)
})

onBeforeUnmount(() => {
  if (observer) observer.disconnect()
  cancelAnimationFrame(raf)
})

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

/* ---------- 筛选条 ---------- */
.filter {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 10px;
  border-radius: var(--mi-radius-sm);
  background: var(--mi-color-surface-container);
}

.cats {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  min-width: 0;
}

/* 分类药丸：选中直接换底色，不做过渡 */
.cat {
  height: 32px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--mi-radius-pill);
  background: transparent;
  color: var(--mi-color-on-surface-variant);
  font-family: inherit;
  font-size: 13px;
  cursor: pointer;
}

.cat:hover {
  background: color-mix(in srgb, var(--mi-color-on-surface) 6%, transparent);
}

.cat.is-on,
.cat.is-on:hover {
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
}

.sorts {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.sort {
  /* text 变体默认吃强调色，这里要的是中性灰 */
  --mi-color-primary: var(--mi-color-on-surface-variant);
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.menu-ic {
  font-size: 16px;
  flex: none;
  color: var(--mi-color-primary);
}

.menu-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}

/* ---------- 全部作品 ---------- */
.works {
  min-width: 0;
}

.works-head {
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.grid {
  display: grid;
  /* 和首页卡片同一规格：固定 220px 列，卡片尺寸全站一致 */
  grid-template-columns: repeat(auto-fill, 220px);
  gap: 16px;
}

/* ---------- 命中用户 ---------- */
.user-hits {
  margin-bottom: 16px;
  padding: 14px 16px;
  border: 1px solid var(--mi-color-outline-variant);
  border-radius: 12px;
  background: var(--mi-color-surface);
}

.user-hits-head {
  margin-bottom: 10px;
  font-size: 13px;
  font-weight: 700;
  color: var(--mi-color-on-surface-variant);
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
  border: 1px solid var(--mi-color-outline-variant);
  border-radius: 999px;
  background: var(--mi-color-surface-container);
  text-decoration: none;
  color: inherit;
  transition:
    border-color 0.15s,
    background 0.15s;
}

.user-chip:hover {
  border-color: var(--mi-color-primary);
  background: var(--mi-color-surface-high);
}

.user-ava {
  width: 32px;
  height: 32px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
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
  color: var(--mi-color-on-surface);
}

.user-uid {
  font-size: 11px;
  color: var(--mi-color-on-surface-variant);
}

/* ---------- 无限滚动 ---------- */
.sentinel {
  height: 1px;
}

.tail {
  margin: 18px 0 0;
  text-align: center;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.tail.is-end {
  opacity: 0.7;
}
</style>
