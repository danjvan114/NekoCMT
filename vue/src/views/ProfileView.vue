<template>
  <div class="page">
    <!-- 资料 -->
    <div class="head">
      <span class="ava" aria-hidden="true">
        <img v-if="profile && profile.avatar" :src="profile.avatar" alt="" />
        <template v-else>{{ avatarChar }}</template>
      </span>

      <div class="info">
        <div class="name-row">
          <h1 class="name">{{ displayName }}</h1>
          <span v-if="profile && profile.badge" class="badge">{{ profile.badge }}</span>
        </div>

        <p class="handle">@{{ profile ? profile.name : '' }} · UID {{ profile ? profile.uid : '' }}</p>
        <p class="sign">{{ signature }}</p>

        <p class="joined">
          <Icon name="calendar" class="joined-ico" />
          加入于 {{ joinedAt }}
        </p>
      </div>

      <div class="stats">
        <div class="stat">
          <span class="stat-label">关注数</span>
          <b class="stat-num">{{ profileStats.following }}</b>
        </div>
        <div class="stat">
          <span class="stat-label">粉丝数</span>
          <b class="stat-num">{{ profileStats.followers }}</b>
        </div>
      </div>
    </div>

    <!-- 页签：主页 / 作品 / 程序 / 市场（后三个按 works.kind 分开，各带独立分页） -->
    <div class="tabs-wrap">
      <div class="tabs-row">
        <mi-tabs class="tabs" :model-value="tab" :items="tabItems" @change="pickTab" />

        <!-- 头图没法在页面上换了（它现在是全站背景），入口挪到页签行右侧 -->
        <mi-btn
          v-if="isSelf"
          variant="text"
          shape="rounded"
          size="sm"
          class="cover-act"
          @click="edit"
        >
          <template #icon><Icon name="image" /></template>
          更换头图
        </mi-btn>
      </div>

      <!-- 主页 -->
      <div v-show="tab === 'home'" class="pane">
        <div class="sec-head">
          <h2 class="sec-title">个人主页</h2>
          <span v-if="profile && profile.introAt" class="sec-meta">
            {{ fromNow(profile.introAt) }}更新
          </span>
        </div>

        <template v-if="profile && profile.intro">
          <p class="sec-desc intro">{{ profile.intro }}</p>
          <mi-btn v-if="isSelf" variant="outline" class="cta" @click="edit">
            <template #icon><Icon name="pencil" /></template>
            编辑个人主页
          </mi-btn>
        </template>

        <div v-else class="empty-card">
          <b>个人主页还没写</b>
          <p>现在就写一份更完整的自我介绍，让别人更快认识你。</p>
          <mi-btn v-if="isSelf" class="cta" @click="edit">
            <template #icon><Icon name="pencil" /></template>
            开始写个人主页
          </mi-btn>
        </div>
      </div>

      <!-- 作品 / 程序 / 市场：同一个面板结构，按 kind 各拉一份 -->
      <div v-for="k in KINDS" v-show="tab === k.key" :key="k.key" class="pane">
        <div class="sec-head">
          <h2 class="sec-title">{{ k.label }}</h2>
          <span class="sec-meta">
            共 {{ boxes[k.key].total }} {{ k.unit }}
            <template v-if="boxes[k.key].list.length">
              · 已显示 {{ boxes[k.key].list.length }}
            </template>
          </span>
        </div>

        <div v-if="boxes[k.key].list.length" class="grid">
          <NkCard v-for="w in boxes[k.key].list" :key="w.wid" :wid="w.wid" />
        </div>

        <div v-else class="empty-card">
          <b>{{ boxes[k.key].loading || !boxes[k.key].loaded ? '正在加载…' : '还没有' + k.label }}</b>
          <p>{{ k.empty }}</p>
          <mi-btn v-if="isSelf" class="cta" @click="publishFor(k.key)">
            <template #icon><Icon name="upload" /></template>
            去投稿
          </mi-btn>
        </div>

        <!-- 分页：滚到底自动加载下一页（以前这里写死只取 24 条，作品多了就被截断） -->
        <div :ref="(el) => setSentinel(k.key, el)" class="sentinel" aria-hidden="true"></div>
        <p
          v-if="boxes[k.key].list.length && boxes[k.key].page < boxes[k.key].pages"
          class="tail"
        >
          {{ boxes[k.key].loading ? '正在加载更多…' : '继续向下滚动加载更多' }}
        </p>
        <p
          v-else-if="boxes[k.key].list.length && boxes[k.key].page >= boxes[k.key].pages"
          class="tail is-end"
        >
          — 已经到底了 —
        </p>

        <p v-if="boxes[k.key].err" class="err">{{ boxes[k.key].err }}</p>
      </div>
    </div>

    <p v-if="err" class="err">{{ err }}</p>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import NkCard from '../components/NkCard.vue'
import { api } from '../api'
import { fromNow, dateLabel } from '../utils/time'
import { useBackdrop } from '../composables/useBackdrop'

const { setBackdrop, clearBackdrop } = useBackdrop()

const route = useRoute()
const router = useRouter()

/* 不传 uid 就是自己；带 ?uid= 可以看别人的主页 */
const uid = computed(() => Number(route.query.uid) || 0)
/* 没带 uid 参数 = 看自己的主页（仅自己可见的按钮按这个显隐） */
const isSelf = computed(() => !route.query.uid)

const profile = ref(null)
const profileStats = ref({ works: 0, following: 0, followers: 0, likes: 0, favs: 0 })
const err = ref('')

/* 作品按形态分三类：web=作品（内嵌网页）/ app=程序（应用商店）/ js=市场资源（脚本）。
   和 api/work.js 的 KINDS 一一对应，kind 直接当查询参数用。 */
const KINDS = [
  { key: 'web', label: '作品', unit: '件', empty: '投稿一个网页作品，它就会出现在这里。' },
  { key: 'app', label: '程序', unit: '个', empty: '发布一个程序（带下载地址），它就会出现在这里。' },
  { key: 'js', label: '市场资源', unit: '个', empty: '投稿一个脚本到市场，它就会出现在这里。' }
]

const PER = 24

/** 每个分类一份独立的列表状态（页码 / 总数 / 是否已加载） */
const boxes = reactive({
  web: box(),
  app: box(),
  js: box()
})

function box() {
  return { list: [], total: 0, page: 1, pages: 1, loading: false, loaded: false, err: '' }
}

const displayName = computed(() => (profile.value ? profile.value.nick || profile.value.name : ''))
const avatarChar = computed(() => (displayName.value || '?').trim().charAt(0))
const signature = computed(() => {
  const s = profile.value && profile.value.sign
  return s || '这个人还没有填写个性签名。'
})
const joinedAt = computed(() => (profile.value ? dateLabel(profile.value.joined) : ''))

/* 头图不再画在页面上，只当全站背景用 */
const coverImage = ref('')

/* 头图当背景：没有真实头图就不动背景，交给每日风景图 */
watch(
  coverImage,
  (url) => {
    if (url) setBackdrop(url, 'cover')
    else clearBackdrop()
  },
  { immediate: true }
)

async function load() {
  err.value = ''
  try {
    const r = await api.user(uid.value || undefined)
    profile.value = r.user
    profileStats.value = r.stats
    coverImage.value = r.user.cover || ''

    // 三个分类的总数（size=1 只为了拿 total），顺便把当前 tab 的内容拉出来
    loadCounts(r.user.uid)
    loadKind(currentKind(), true)
  } catch (e) {
    err.value = e.message || '加载失败'
  }
}

onMounted(load)

/* ===================== 分类列表 ===================== */

/** 只查 total：三个分类各发一条 size=1 的请求，比让后端多算一遍统计省事 */
async function loadCounts(uidNum) {
  const one = (kind) =>
    api
      .works({ uid: uidNum, kind, size: 1 })
      .then((r) => r.total || 0)
      .catch(() => 0)
  const [w, a, j] = await Promise.all([one('web'), one('app'), one('js')])
  boxes.web.total = w
  boxes.app.total = a
  boxes.js.total = j
}

/** 拉某个分类的一页。reset=true 回到第 1 页（首次进入 / 切 tab 时） */
async function loadKind(key, reset = false) {
  const b = boxes[key]
  if (!b || b.loading) return
  if (reset) {
    b.page = 1
    b.list = []
  }
  b.loading = true
  b.err = ''
  try {
    const r = await api.works({
      uid: profile.value.uid,
      kind: key,
      page: b.page,
      size: PER
    })
    b.list = reset ? r.list : b.list.concat(r.list)
    b.total = r.total
    b.pages = r.pages
    b.loaded = true
  } catch (e) {
    b.err = e.message || '加载失败'
  } finally {
    b.loading = false
  }
  // 一页内容不够高时哨兵还在视口里，观察器不会再触发第二次 —— 这里补一刀
  autoFill(key)
}

function more(key) {
  const b = boxes[key]
  if (b.loading || b.page >= b.pages) return
  b.page += 1
  loadKind(key)
}

/* ---------- 自动加载（滚到底就拉下一页，不给用户点按钮） ---------- */
const sentinels = new Map() // key -> DOM 节点
const observers = new Map() // key -> IntersectionObserver

/** 每个分类面板各挂一个哨兵；切到隐藏面板时它没有 client rects，正好用来判断可见性 */
function setSentinel(key, el) {
  if (!el) {
    sentinels.delete(key)
    return
  }
  sentinels.set(key, el)
  if (observers.has(key)) return
  const ob = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting) more(key)
    },
    { rootMargin: '400px' }
  )
  ob.observe(el)
  observers.set(key, ob)
}

/** 加载完一页后，如果哨兵仍然在视口附近就继续拉，直到填满或没有下一页 */
function autoFill(key) {
  const el = sentinels.get(key)
  const b = boxes[key]
  if (!el || !b || b.loading || b.page >= b.pages) return
  // 面板还没显示（hidden）时 getClientRects() 是空的，别在这里瞎加载
  if (!el.getClientRects().length) return
  if (el.getBoundingClientRect().top <= window.innerHeight + 400) more(key)
}

/** 当前 tab 对应的分类 key；在「主页」页签时返回 web（预加载一份） */
function currentKind() {
  return tab.value === 'home' ? 'web' : tab.value
}

/* ===================== 页签 ===================== */
const tabs = computed(() => [
  { key: 'home', label: '主页', icon: 'home' },
  ...KINDS.map((k) => ({
    key: k.key,
    label: k.label,
    icon: k.key === 'web' ? 'box' : k.key === 'app' ? 'app' : 'folder',
    count: boxes[k.key].total
  }))
])

/* mi-tabs 吃 items（count 有值才显示） */
const tabItems = computed(() => tabs.value)

const tab = ref('home')

function pickTab(key) {
  if (!key || key === tab.value) return
  tab.value = key
  // 第一次切到这个分类才拉数据，来回切不会重复请求
  if (key !== 'home') {
    if (!boxes[key].loaded) loadKind(key, true)
    // 已经加载过的分类：面板刚从 hidden 变可见，观察器可能来不及补，主动填一次
    else nextTick(() => autoFill(key))
  }
}

onBeforeUnmount(() => {
  observers.forEach((o) => o.disconnect())
  observers.clear()
  sentinels.clear()
  // 离开个人主页 → 背景回到每日风景图
  clearBackdrop()
})

/* 资料的编辑入口都在设置页（头像 / 头图 / 昵称 / 签名 / 主页正文） */
function edit() {
  router.push('/settings')
}

/* 空态里的「去投稿」：市场资源走市场投稿页，作品 / 程序走普通投稿页 */
function publishFor(key) {
  router.push(key === 'js' ? '/market/publish' : '/publish')
}
</script>

<style scoped>
/* 页面本身不加左右内边距（页签线要顶到边缘），各段各自加 */
.page {
  display: flex;
  flex-direction: column;
  padding-top: 6px;
}

/* ---------- 资料 ---------- */
.head {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  padding: 16px 22px 14px;
}

.ava {
  width: 56px;
  height: 56px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
  font-size: 22px;
  font-weight: 600;
  line-height: 1;
  user-select: none;
}

.ava img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.name-row {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.name {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--mi-color-on-surface);
}

.badge {
  height: 24px;
  padding: 0 10px;
  display: inline-grid;
  place-items: center;
  border-radius: 6px;
  background: var(--mi-color-surface-container);
  color: var(--mi-color-on-surface-variant);
  font-size: 12px;
  font-weight: 600;
}

.handle,
.sign {
  margin: 0;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.sign {
  color: var(--mi-color-on-surface);
}

.joined {
  margin: 2px 0 0;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

.joined-ico {
  font-size: 15px;
}

/* 关注数 / 粉丝数 */
.stats {
  flex: none;
  display: flex;
  align-items: center;
  gap: 34px;
  padding-top: 4px;
}

.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
}

.stat-label {
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

.stat-num {
  font-size: 19px;
  font-weight: 700;
  color: var(--mi-color-on-surface);
}

/* ---------- 页签 ---------- */
.tabs-wrap {
  padding: 0 22px;
}

/* 页签占满整行、线也是整行；「更换头图」挨在线右端，不参与滚动 */
.tabs-row {
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid var(--mi-color-outline-variant);
}

/* mi-tabs 自己的下边线让给 .tabs-row 画，不然中间会断成两截 */
.tabs-row .tabs {
  flex: 1;
  min-width: 0;
  border-bottom: 0;
}

.cover-act {
  flex: none;
}

/* ---------- 正文 ---------- */
.pane {
  padding: 18px 22px 40px;
}

.sec-head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 8px;
}

.sec-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--mi-color-on-surface);
}

.sec-meta {
  margin-left: auto;
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

.sec-desc {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--mi-color-on-surface-variant);
}

/* 空态卡片 */
.empty-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 48px 24px;
  border: 1px solid var(--mi-color-outline-variant);
  border-radius: 14px;
  background: var(--mi-color-surface);
  text-align: center;
}

.empty-card b {
  font-size: 15px;
  color: var(--mi-color-on-surface);
}

.empty-card p {
  margin: 0;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.cta {
  margin-top: 10px;
  --shape-corner: 10px;
}

/* 作品卡片网格 */
.grid {
  display: grid;
  /* 和首页卡片同一规格：固定 220px 列，卡片尺寸全站一致 */
  grid-template-columns: repeat(auto-fill, 220px);
  gap: 16px;
  margin-top: 14px;
}

/* 自动加载：哨兵本身不占高度，只用来判断「滚到底了没」 */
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

/* 主页正文：保留换行 */
.intro {
  white-space: pre-wrap;
  word-break: break-word;
}

.err {
  margin: 10px 0 0;
  padding: 0;
  font-size: 13px;
  color: var(--mi-color-error);
}
</style>
