<template>
  <div class="page">
    <!-- 顶部：标题 + 搜索框 -->
    <div class="top">
      <h1 class="page-title">搜索</h1>

      <!-- 回车即搜：mdui-text-field 聚焦时按回车会提交所在表单，所以套一层 form -->
      <form class="search-wrap" @submit.prevent="applySearch">
        <mdui-text-field
          v-model="q"
          class="search"
          variant="outlined"
          placeholder="搜索作品、程序、市场资源或用户"
          enterkeyhint="search"
          clearable
        >
          <Icon slot="end-icon" name="search" />
        </mdui-text-field>
      </form>
    </div>

    <!-- 结果分类：作品(web) / 程序(app) / 市场资源(js) / 用户 -->
    <mdui-tabs ref="tabsEl" class="tabs" variant="secondary" :value="tab" @change="syncTab">
      <mdui-tab v-for="t in TABS" :key="t.key" :value="t.key" inline>
        <Icon slot="icon" :name="t.icon" class="tab-ico" />
        {{ t.label }}<span v-if="counts[t.key]" class="tab-n">{{ counts[t.key] }}</span>
      </mdui-tab>
    </mdui-tabs>

    <!-- 结果概要 -->
    <div class="result-head">
      <template v-if="!kw">输入关键词开始搜索</template>
      <template v-else-if="loading && !list.length">正在搜索…</template>
      <template v-else-if="err">{{ err }}</template>
      <template v-else>“{{ kw }}” 找到 {{ total }} {{ unit }}</template>
    </div>

    <!-- 用户结果 -->
    <section v-if="tab === 'user'" class="users">
      <RouterLink
        v-for="u in users"
        :key="u.uid"
        class="user-card"
        :to="`/profile?uid=${u.uid}`"
      >
        <span class="user-ava">
          <img v-if="u.avatar" :src="u.avatar" alt="" />
          <template v-else>{{ (u.nick || u.name || '?').charAt(0).toUpperCase() }}</template>
        </span>
        <span class="user-meta">
          <b class="user-name">{{ u.nick || u.name }}</b>
          <span class="user-uid">@{{ u.name }} · UID {{ u.uid }}</span>
          <span v-if="u.sign" class="user-sign">{{ u.sign }}</span>
        </span>
      </RouterLink>

      <p v-if="!loading && !users.length && kw" class="empty">没有匹配的用户</p>
    </section>

    <!-- 市场资源（脚本）：用 MkCard，卡片不带封面 -->
    <section v-else-if="tab === 'js'" class="works">
      <div class="grid mk-grid">
        <MkCard v-for="w in works" :key="w.wid" :item="w" />
      </div>

      <p v-if="!loading && !works.length && kw" class="empty">没有匹配的市场资源</p>
    </section>

    <!-- 作品 / 程序 -->
    <section v-else class="works">
      <div class="grid">
        <NkCard v-for="w in works" :key="w.wid" :wid="w.wid" />
      </div>

      <p v-if="!loading && !works.length && kw" class="empty">
        没有匹配的{{ tab === 'app' ? '程序' : '作品' }}
      </p>
    </section>

    <!-- 无限滚动：哨兵放在所有分支外面，切 tab 不会把 observer 的宿主删掉 -->
    <div ref="sentinelEl" class="sentinel" aria-hidden="true"></div>
    <p v-if="list.length && page < pages" class="tail">
      {{ loading ? '正在加载更多…' : '继续向下滚动加载更多' }}
    </p>
    <p v-else-if="list.length && page >= pages" class="tail is-end">— 已经到底了 —</p>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import Icon from '../components/Icon.vue'
import NkCard from '../components/NkCard.vue'
import MkCard from '../components/MkCard.vue'

const route = useRoute()
const router = useRouter()

/* tab 的 key 直接就是作品的 kind；user 是唯一一个不查 works 的分支 */
const TABS = [
  { key: 'web', label: '作品', icon: 'box' },
  { key: 'app', label: '程序', icon: 'app' },
  { key: 'js', label: '市场资源', icon: 'folder' },
  { key: 'user', label: '用户', icon: 'user' }
]

const PER_PAGE = 24

const q = ref(String(route.query.q || ''))
const tab = ref(TABS.some((t) => t.key === route.query.tab) ? String(route.query.tab) : 'web')

const works = ref([])
const users = ref([])
const total = ref(0)
const page = ref(1)
const pages = ref(1)
const loading = ref(false)
const err = ref('')
const sentinelEl = ref(null)

/* 四个 tab 的命中数（只用来在页签上显示数字，失败就当 0） */
const counts = ref({ web: 0, app: 0, js: 0, user: 0 })

const kw = computed(() => String(route.query.q || '').trim())

/* 当前 tab 的列表（用户 / 其它共用一套分页逻辑） */
const list = computed(() => (tab.value === 'user' ? users.value : works.value))

const unit = computed(() => {
  if (tab.value === 'user') return '位用户'
  if (tab.value === 'js') return '个市场资源'
  return tab.value === 'app' ? '个程序' : '件作品'
})

/* change 事件里最稳的是从组件宿主上读 value（和 ProfileView 一个套路） */
const tabsEl = ref(null)

function syncTab() {
  const v = tabsEl.value?.value
  if (typeof v === 'string' && v && v !== tab.value) pickTab(v)
}

function pickTab(key) {
  tab.value = key
  router.replace({ path: '/search', query: { q: kw.value || undefined, tab: key === 'web' ? undefined : key } })
  load(true)
}

/** 拉当前 tab 的结果。reset=true 回到第 1 页 */
async function load(reset = true) {
  const key = kw.value
  if (!key) {
    works.value = []
    users.value = []
    total.value = 0
    pages.value = 1
    return
  }
  if (reset) {
    page.value = 1
    works.value = []
    users.value = []
  }
  loading.value = true
  err.value = ''
  try {
    if (tab.value === 'user') {
      const r = await api.search(key, 'user', page.value)
      users.value = reset ? r.users || [] : users.value.concat(r.users || [])
      total.value = r.userTotal || 0
    } else {
      const r = await api.search(key, 'work', page.value, tab.value)
      works.value = reset ? r.works || [] : works.value.concat(r.works || [])
      total.value = r.workTotal || 0
    }
    pages.value = Math.max(1, Math.ceil(total.value / PER_PAGE))
  } catch (e) {
    err.value = e.message || '搜索失败'
    if (reset) {
      works.value = []
      users.value = []
      total.value = 0
      pages.value = 1
    }
  } finally {
    loading.value = false
  }
}

/** 四个 tab 各查一条，只为了拿 total 显示在页签上 */
async function loadCounts() {
  const key = kw.value
  if (!key) {
    counts.value = { web: 0, app: 0, js: 0, user: 0 }
    return
  }
  const safe = (p) => p.then((r) => r || null).catch(() => null)
  const [w, a, j, u] = await Promise.all([
    safe(api.search(key, 'work', 1, 'web', 1)),
    safe(api.search(key, 'work', 1, 'app', 1)),
    safe(api.search(key, 'work', 1, 'js', 1)),
    safe(api.search(key, 'user', 1, '', 1))
  ])
  counts.value = {
    web: (w && w.workTotal) || 0,
    app: (a && a.workTotal) || 0,
    js: (j && j.workTotal) || 0,
    user: (u && u.userTotal) || 0
  }
}

/** 一次完整搜索：重查当前 tab + 各 tab 计数 */
function runSearch() {
  load(true)
  loadCounts()
}

function loadMore() {
  if (loading.value || page.value >= pages.value) return
  page.value += 1
  load(false)
}

/* 输入防抖：敲完停一下再查，避免每敲一个字打一次接口 */
let timer = 0
watch(q, () => {
  clearTimeout(timer)
  // 地址栏同步过来的值不算「用户输入」，否则会白查一遍
  if (q.value.trim() === kw.value) return
  timer = setTimeout(applySearch, 400)
})

function applySearch() {
  clearTimeout(timer)
  const next = q.value.trim()
  const cur = String(route.query.q || '')
  const nextTab = tab.value === 'web' ? undefined : tab.value

  if (next !== cur) {
    router.replace({ path: '/search', query: next ? { q: next, tab: nextTab } : { tab: nextTab } })
  }

  if (!next) {
    works.value = []
    users.value = []
    total.value = 0
    pages.value = 1
    counts.value = { web: 0, app: 0, js: 0, user: 0 }
    return
  }
  // 地址没变也要重查（比如在结果页又敲了一次回车）；变了则靠上面的 replace 触发 watch，
  // 这里再查一次会因为 q/tab 已经同步而被 watch 忽略，不会重复请求
  runSearch()
}

/* 地址栏变了（顶栏再搜一次 / 前进后退）就跟着重查 */
watch(
  () => [route.query.q, route.query.tab],
  ([nq, nt]) => {
    const nextQ = String(nq || '')
    const nextTab = TABS.some((t) => t.key === nt) ? String(nt) : 'web'
    if (nextQ === q.value && nextTab === tab.value) return
    q.value = nextQ
    tab.value = nextTab
    runSearch()
  }
)

let observer = null

onMounted(() => {
  if (kw.value) runSearch()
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

.search::part(container) {
  height: 44px;
  border-radius: 10px;
}

/* ---------- 页签 ---------- */
.tabs {
  --mdui-comp-tabs-container-color: transparent;
  border-bottom: 1px solid rgb(var(--mdui-color-outline-variant));
}

.tab-ico {
  font-size: 17px;
}

.tab-n {
  margin-left: 6px;
  font-size: 12px;
  opacity: 0.75;
}

/* ---------- 概要 ---------- */
.result-head {
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* ---------- 网格 ---------- */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}

.mk-grid {
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
}

.empty {
  margin: 6px 0 0;
  padding: 48px 0;
  text-align: center;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* ---------- 用户 ---------- */
.users {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
}

.user-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 12px;
  background: rgb(var(--mdui-color-surface));
  text-decoration: none;
  color: inherit;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;
}

.user-card:hover {
  border-color: rgb(var(--mdui-color-primary));
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
}

.user-ava {
  width: 44px;
  height: 44px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
  font-size: 18px;
  font-weight: 600;
  line-height: 1;
  user-select: none;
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
  gap: 2px;
  min-width: 0;
}

.user-name {
  font-size: 14px;
  color: rgb(var(--mdui-color-on-surface));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.user-uid {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.user-sign {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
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
