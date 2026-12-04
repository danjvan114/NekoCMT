<template>
  <div class="page">
    <!-- 顶部：标题 + 搜索 + 投稿 -->
    <div class="top">
      <h1 class="page-title">市场</h1>

      <form class="search-wrap" @submit.prevent="applySearch">
        <mdui-text-field
          v-model="q"
          class="search"
          variant="outlined"
          placeholder="搜索脚本"
          enterkeyhint="search"
          clearable
        >
          <Icon slot="end-icon" name="search" />
        </mdui-text-field>
      </form>

      <mdui-button variant="filled" class="post" @click="goPublish">
        <Icon slot="icon" name="upload" />
        投稿脚本
      </mdui-button>
    </div>

    <!-- 排序 -->
    <div class="filter">
      <div class="hint">脚本市场：只收 user.js / cue.js 单文件脚本</div>

      <div class="sorts">
        <mdui-dropdown placement="bottom-end">
          <mdui-button slot="trigger" variant="text" class="sort">
            <Icon slot="icon" name="sort" />
            {{ sortLabel }}
          </mdui-button>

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
      </div>
    </div>

    <!-- 列表 -->
    <section class="works">
      <div class="works-head">
        <template v-if="loading && !list.length">正在加载…</template>
        <template v-else-if="err">{{ err }}</template>
        <template v-else-if="q">“{{ q }}” 找到 {{ total }} 个脚本</template>
        <template v-else>共 {{ total }} 个脚本</template>
      </div>

      <div class="grid">
        <MkCard v-for="w in list" :key="w.wid" :item="w" />
      </div>

      <p v-if="!loading && !list.length && !err" class="empty">
        {{ q ? '没有匹配的脚本' : '市场还是空的，来投第一个脚本吧' }}
      </p>

      <!-- 无限滚动 -->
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
import MkCard from '../components/MkCard.vue'

const route = useRoute()
const router = useRouter()

const SORTS = [
  { key: 'new', label: '最新发布' },
  { key: 'hot', label: '最多浏览' },
  { key: 'like', label: '最多点赞' }
]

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

const sortLabel = computed(() => (SORTS.find((s) => s.key === sort.value) || SORTS[0]).label)

const sortMenu = ref(null)

function onSortPick() {
  const v = sortMenu.value?.value
  if (typeof v === 'string' && v && v !== sort.value) {
    sort.value = v
    load(true)
  }
}

async function load(reset = true) {
  if (reset) {
    page.value = 1
    list.value = []
  }
  loading.value = true
  err.value = ''
  try {
    const r = await api.mktWorks({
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

function loadMore() {
  if (loading.value || page.value >= pages.value) return
  page.value += 1
  load(false)
}

/* 输入防抖 */
let timer = 0
watch(q, () => {
  clearTimeout(timer)
  timer = setTimeout(applySearch, 320)
})

function applySearch() {
  clearTimeout(timer)
  const next = q.value.trim()
  if (String(route.query.q || '') !== next) {
    router.replace({ path: '/market', query: next ? { q: next } : {} })
  }
  load(true)
}

/* 顶栏再搜一次时地址栏变了，这里跟着重查 */
watch(
  () => route.query.q,
  (v) => {
    const next = String(v || '')
    if (next !== q.value) {
      q.value = next
      load(true)
    }
  }
)

function goPublish() {
  router.push('/market/publish')
}

let observer = null

onMounted(() => {
  load()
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

.post {
  flex: none;
  --shape-corner: 10px;
}

/* ---------- 排序条 ---------- */
.filter {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 10px 6px 14px;
  border-radius: 10px;
  background: rgb(var(--mdui-color-surface-container));
}

.hint {
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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

/* ---------- 列表 ---------- */
.works-head {
  margin-bottom: 12px;
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
}

.empty {
  margin: 6px 0 0;
  padding: 40px 0;
  text-align: center;
  font-size: 13px;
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
