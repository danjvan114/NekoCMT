<!--
  作品详情页 /work/:wid
  ------------------------------------------------------------------
  只做一件事：网页作品的详情 + 评论。
  · 没有「程序 / 市场脚本」两套排版，也没有「作者本人 / 审核中 / 未通过」这些状态，
    未公开的作品由接口 404 掉，页面只留一句打不开。
  · 试玩在 /play/:wid，这里不再内嵌 iframe。
-->
<template>
  <div class="page" >
    <nav class="crumbs" style="display: none">
      <RouterLink class="crumb" to="/">首页</RouterLink>
      <Icon class="crumb-sep" name="chevron" />
      <RouterLink class="crumb" to="/library">内容库</RouterLink>
      <Icon class="crumb-sep" name="chevron" />
      <span class="crumb cur">{{ work ? work.title : '作品' }}</span>
    </nav>

    <p v-if="loading" class="state">正在加载作品…</p>

    <div v-else-if="err" class="state is-err">
      <span>{{ err }}</span>
      <RouterLink class="state-link" to="/library">回内容库逛逛</RouterLink>
    </div>

    <div v-else class="wrap">
      <!-- 顶部留白：和主页一样先把 banner 那块位置占住，以后放头的图 / 试玩封面都行 -->
      <div class="hero-blank" aria-hidden="true"></div>

      <div class="cols">

      <!-- ===================== 左：主内容 ===================== -->
      <div class="main">
        <!-- 作者行 -->
        <div class="author-row">
          <RouterLink class="who" :to="`/profile?uid=${work.uid}`">
            <span class="ava">
              <img v-if="work.senderAvatar" :src="work.senderAvatar" alt="" />
              <template v-else>{{ authorChar }}</template>
            </span>
            <span class="who-text">
              <b class="who-name">
                {{ work.sender || '匿名作者' }}
                <span v-if="author && author.user.badge" class="who-badge">{{ author.user.badge }}</span>
              </b>
              <span class="who-sub">{{ fromNow(work.publishedAt) }}发布</span>
            </span>
          </RouterLink>
        </div>

        <!-- 标题 / 简介 / 标签 -->
        <section class="block">
          <h1 class="title">{{ work.title }}</h1>

          <p v-if="work.about" class="about">{{ work.about }}</p>
          <p v-else class="about is-empty">作者还没有写简介。</p>

          <div v-if="work.tags.length" class="tags">
            <span v-for="t in work.tags" :key="t.name" class="tag">
              <span class="tag-mark" :style="{ background: t.color || '#9aa0a6' }" aria-hidden="true"></span>
              {{ t.name }}
            </span>
          </div>
        </section>

        <!-- 喜欢 / 收藏 / 评论 / 更多 -->
        <div class="acts">
          

          <RouterLink class="act" :to="`/play/${work.wid}`">
            <Icon name="play" />
            秒玩
          </RouterLink>

          <button v-if="isApp" class="act" type="button" @click="install">
            <Icon name="download" />
            安装
          </button>

          <button class="act" :class="{ on: faved }" type="button" @click="toggleFav">
            <Icon name="star" />
            收藏
            <b class="act-n">{{ work.favs }}</b>
          </button>

          <button class="act" :class="{ on: liked }" type="button" @click="toggleLike">
            <Icon name="heart" />
            喜欢
            <b class="act-n">{{ work.likes }}</b>
          </button>

          <a v-if="SHOW_COMMENTS" class="act" href="#comments">
            <Icon name="comment" />
            评论
            <b class="act-n">{{ work.comments }}</b>
          </a>

          <mi-menu class="act-more" align="end" :items="MORE_ITEMS" @select="onMore">
            <template #trigger>
              <button class="act is-icon" type="button" aria-label="更多">
                <Icon name="more" />
              </button>
            </template>

            <template #item="{ item }">
              <Icon class="mi" :name="item.icon" />
              <span class="mi-text">{{ item.label }}</span>
            </template>
          </mi-menu>
        </div>

        <!-- ===================== 相关推荐 ===================== -->
        <section v-if="related.length" class="block rel-block">
          <h2 class="rel-h">相关推荐</h2>

          <div class="rel-row">
            <NkCard v-for="r in related" :key="r.wid" :wid="r.wid" />
          </div>
        </section>

        <!-- ===================== 评论区 ===================== -->
        <section v-if="SHOW_COMMENTS" id="comments" class="block cmt-block">
          <div class="cmt-head">
            <h2 class="cmt-title">
              评论
              <span class="cmt-n">{{ comments.length }}</span>
            </h2>

            <mi-segmented v-model="sort" class="cmt-sort" :items="SORTS" />
          </div>

          <!-- 发评论 -->
          <div v-if="isLogin" class="cmt-form">
            <span class="ava sm">
              <img v-if="user.avatar" :src="user.avatar" alt="" />
              <template v-else>{{ myChar }}</template>
            </span>

            <div class="cmt-input">
              <textarea
                v-model="draft"
                class="ta"
                rows="2"
                maxlength="500"
                placeholder="说点什么…（Ctrl + Enter 发送）"
                @keydown.ctrl.enter.prevent="send"
              ></textarea>

              <div class="cmt-foot">
                <span class="hint">{{ draft.length }}/500</span>
                <mi-btn class="send" :disabled="sending || !draft.trim()" @click="send">
                  <template #icon><Icon name="send" /></template>
                  发表
                </mi-btn>
              </div>
            </div>
          </div>

          <div v-else class="cmt-guest">
            <span>登录后就能评论了</span>
            <mi-btn variant="ghost" class="send" @click="openLogin">去登录</mi-btn>
          </div>

          <p v-if="!shownComments.length" class="cmt-empty">{{ emptyText }}</p>

          <ul v-else class="cmt-list">
            <li v-for="c in shownComments" :key="c.cid" class="cmt">
              <span class="ava sm">
                <img v-if="c.senderAvatar" :src="c.senderAvatar" alt="" />
                <template v-else>{{ charOf(c.sender) }}</template>
              </span>

              <div class="cmt-body">
                <div class="cmt-top">
                  <b class="cmt-name">{{ c.sender || '匿名' }}</b>
                  <span v-if="c.uid === work.uid" class="tag-author">作者</span>
                  <span class="cmt-time">{{ fromNow(c.at) }}</span>
                </div>

                <p class="cmt-text">{{ c.text }}</p>

                <button class="cmt-like" :class="{ on: c.liked }" type="button" @click="likeComment(c)">
                  <Icon name="heart" />
                  <span>{{ c.likes > 0 ? c.likes : '赞' }}</span>
                </button>
              </div>
            </li>
          </ul>
        </section>
      </div>

      <!-- ===================== 右：侧栏 ===================== -->
      <aside class="side" style="display: none">
        <section v-if="author" class="card">
          <h3 class="card-title">关于作者</h3>

          <RouterLink class="au" :to="`/profile?uid=${author.user.uid}`">
            <span class="ava lg">
              <img v-if="author.user.avatar" :src="author.user.avatar" alt="" />
              <template v-else>{{ charOf(author.user.nick) }}</template>
            </span>
            <span class="au-text">
              <b class="au-name">{{ author.user.nick }}</b>
              <span class="au-sign">{{ author.user.sign || '这个人还没有填写个性签名。' }}</span>
            </span>
          </RouterLink>

          <div class="au-stats">
            <span class="au-stat"><b>{{ author.stats.works }}</b>作品</span>
            <span class="au-stat"><b>{{ author.stats.followers }}</b>粉丝</span>
            <span class="au-stat"><b>{{ author.stats.following }}</b>关注</span>
          </div>
        </section>

        <section class="card">
          <h3 class="card-title">稿件数据</h3>
          <ul class="data">
            <li class="data-row">
              <span class="data-k"><Icon name="eye" />浏览</span>
              <b class="data-v">{{ work.views }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="heart" />点赞</span>
              <b class="data-v">{{ work.likes }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="star" />收藏</span>
              <b class="data-v">{{ work.favs }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="comment" />评论</span>
              <b class="data-v">{{ work.comments }}</b>
            </li>
          </ul>
        </section>

        <section class="card">
          <h3 class="card-title">稿件来源</h3>
          <ul class="data">
            <li class="data-row">
              <span class="data-k"><Icon :name="catIcon(work.cat)" />分类</span>
              <b class="data-v">{{ catLabel(work.cat) }}</b>
            </li>
            <li class="data-row">
              <span class="data-k"><Icon name="calendar" />发布</span>
              <b class="data-v">{{ dateLabel(work.publishedAt) }}</b>
            </li>
          </ul>
        </section>
      </aside>
      </div>
    </div>

    <!-- 举报 -->
    <mi-dialog
      v-model="reportOpen"
      title="举报这件作品"
      message="我们会核实后处理，感谢你帮忙维护社区。"
    >
      <div class="report-form">
        <div class="report-reasons">
          <label v-for="r in REPORT_REASONS" :key="r" class="rr">
            <input v-model="reportReason" type="radio" :value="r" name="report-reason" />
            <span class="rr-dot" aria-hidden="true"></span>
            <span class="rr-text">{{ r }}</span>
          </label>
        </div>

        <textarea
          v-model="reportDetail"
          class="report-detail ta"
          rows="3"
          maxlength="300"
          placeholder="补充说明（可空）"
        ></textarea>
      </div>

      <template #actions>
        <mi-btn variant="ghost" @click="reportOpen = false">取消</mi-btn>
        <mi-btn :disabled="reportBusy" @click="submitReport">
          {{ reportBusy ? '提交中…' : '提交举报' }}
        </mi-btn>
      </template>
    </mi-dialog>

    <!-- 轻提示 -->
    <transition name="toast">
      <div v-if="toastText" class="toast">{{ toastText }}</div>
    </transition>
  </div>
</template>

<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import Icon from '../components/Icon.vue'
import NkCard from '../components/NkCard.vue'
import { api } from '../api'
import { useSession } from '../composables/useSession'
import { fromNow, dateLabel } from '../utils/time'
import { catLabel, catIcon } from '../utils/cats'

const route = useRoute()
const { isLogin, user, openLogin } = useSession()

const wid = computed(() => String(route.params.wid || ''))

/* ===================== 数据 ===================== */
const work = ref(null)
const comments = ref([])
const author = ref(null)
const related = ref([])

const loading = ref(true)
const err = ref('')

async function load() {
  loading.value = true
  err.value = ''
  try {
    const w = await api.work(wid.value)

    // 没公开的作品一律当不存在，页面不留任何「审核中」痕迹
    if (w.status && w.status !== 'ok') {
      throw Object.assign(new Error('这件作品不存在或已被删除'), { code: 404 })
    }

    work.value = w

    // 作者 / 评论 / 相关推荐互不依赖，一起发
    const [a, c, r] = await Promise.all([
      api.user(w.uid).catch(() => null),
      api.comments(wid.value).catch(() => ({ list: [] })),
      api.works({ cat: w.cat, size: 12 }).catch(() => ({ list: [] }))
    ])

    author.value = a
    comments.value = c.list || []
    related.value = (r.list || []).filter((x) => x.wid !== w.wid).slice(0, 5)

    // 浏览数是个副作用，失败了不影响页面
    api
      .view(wid.value)
      .then((v) => {
        if (work.value) work.value.views = v.views
      })
      .catch(() => {})
  } catch (e) {
    work.value = null
    err.value = e.code === 404 ? '这件作品不存在或已被删除' : e.message || '加载失败'
  } finally {
    loading.value = false
  }
}

watch(wid, load, { immediate: true })

/* ===================== 喜欢 / 收藏 ===================== */
/** 程序作品：操作行多一个「安装」 */
const isApp = computed(() => !!work.value && work.value.kind === 'app')

/** 安装 = 打开作者的安装包 / 下载地址。没有就老实说一声 */
function install() {
  const w = work.value
  if (!w) return
  const u = w.url || w.file
  if (!u) return toast('作者还没有提供安装包')
  window.open(u, '_blank', 'noopener')
}

const liked = computed(() => !!(work.value && work.value.liked))
const faved = computed(() => !!(work.value && work.value.faved))

async function toggleLike() {
  if (!work.value) return
  if (!isLogin.value) return openLogin()
  try {
    const r = await api.like(work.value.wid)
    work.value.liked = r.liked
    work.value.likes = r.likes
  } catch (e) {
    if (e.code === 401) openLogin()
    else toast(e.message || '操作失败')
  }
}

async function toggleFav() {
  if (!work.value) return
  if (!isLogin.value) return openLogin()
  try {
    const r = await api.fav(work.value.wid)
    work.value.faved = r.faved
    work.value.favs = r.favs
  } catch (e) {
    if (e.code === 401) openLogin()
    else toast(e.message || '操作失败')
  }
}

/* ===================== 评论区 ===================== */
/** 评论区先关掉：逻辑整块留着，改 true 就回来（评论按钮一起跟着显隐） */
const SHOW_COMMENTS = false

const sort = ref('hot')

const SORTS = [
  { key: 'hot', label: '热评' },
  { key: 'new', label: '最新' },
  { key: 'author', label: '只看作者' }
]

const shownComments = computed(() => {
  const list = comments.value.slice()
  if (sort.value === 'author' && work.value) {
    return list.filter((c) => c.uid === work.value.uid).sort((a, b) => b.at - a.at)
  }
  if (sort.value === 'new') return list.sort((a, b) => b.at - a.at)
  // 热评：先按赞数，赞数一样再按新
  return list.sort((a, b) => b.likes - a.likes || b.at - a.at)
})

const emptyText = computed(() =>
  sort.value === 'author' ? '作者还没有在评论区出现过。' : '还没有评论，来说两句吧。'
)

const draft = ref('')
const sending = ref(false)

async function send() {
  const text = draft.value.trim()
  if (!text || sending.value) return

  sending.value = true
  try {
    const r = await api.addComment(wid.value, text)
    draft.value = ''
    if (work.value) work.value.comments = r.comments

    const c = await api.comments(wid.value).catch(() => null)
    if (c) comments.value = c.list || []
    else toast('评论已发布')
  } catch (e) {
    if (e.code === 401) openLogin()
    else toast(e.message || '评论失败')
  } finally {
    sending.value = false
  }
}

async function likeComment(c) {
  if (!isLogin.value) return openLogin()
  try {
    const r = await api.likeComment(c.cid)
    c.liked = r.liked
    c.likes = r.likes
  } catch (e) {
    if (e.code === 401) openLogin()
    else toast(e.message || '操作失败')
  }
}

/* ===================== 更多 ===================== */
const MORE_ITEMS = [
  { key: 'share', label: '分享', icon: 'share' },
  { key: 'report', label: '举报', icon: 'flag' }
]

function onMore(it) {
  if (!it) return
  if (it.key === 'share') share()
  else if (it.key === 'report') report()
}

async function share() {
  const url = location.href
  try {
    await navigator.clipboard.writeText(url)
    toast('链接已复制')
  } catch {
    // 非安全上下文拿不到剪贴板，退化成提示
    toast(url)
  }
}

/* ===================== 举报 ===================== */
const REPORT_REASONS = ['含有违规内容', '违反平台政策', '垃圾广告或刷量', '侵犯权益', '其他']
const reportOpen = ref(false)
const reportReason = ref(REPORT_REASONS[0])
const reportDetail = ref('')
const reportBusy = ref(false)

function report() {
  reportDetail.value = ''
  reportOpen.value = true
}

async function submitReport() {
  if (reportBusy.value || !work.value) return
  reportBusy.value = true
  try {
    await api.report(work.value.wid, reportReason.value, reportDetail.value.trim())
    reportOpen.value = false
    toast('举报已提交，我们会尽快核实处理')
  } catch (e) {
    toast(e.message || '举报失败')
  } finally {
    reportBusy.value = false
  }
}

/* ===================== 展示用 ===================== */
const authorChar = computed(() => charOf(work.value && work.value.sender))
const myChar = computed(() => charOf((user.value && (user.value.nick || user.value.name)) || ''))

function charOf(name) {
  return String(name || '?').trim().charAt(0).toUpperCase()
}

/* ===================== 轻提示 ===================== */
const toastText = ref('')
let toastTimer = 0

function toast(msg) {
  toastText.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastText.value = ''
  }, 2200)
}

onBeforeUnmount(() => clearTimeout(toastTimer))
</script>

<style scoped>
.page {
  padding: 16px 22px 48px;
}

/* ---------- 面包屑 ---------- */
.crumbs {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 14px;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.crumb {
  color: inherit;
  text-decoration: none;
}

.crumb:hover {
  color: var(--mi-color-on-surface);
}

.crumb.cur {
  color: var(--mi-color-on-surface);
  font-weight: 600;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.crumb-sep {
  font-size: 14px;
  opacity: 0.55;
}

/* ---------- 加载 / 打不开 ---------- */
.state {
  margin: 60px 0;
  text-align: center;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.state.is-err {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  font-size: 14px;
  color: var(--mi-color-on-surface);
}

.state-link {
  font-size: 13px;
  color: var(--mi-color-primary);
  text-decoration: none;
}

/* ---------- 顶部留白（对齐主页 banner 的位置） ---------- */
.wrap {
  display: flex;
  flex-direction: column;
}

.hero-blank {
  min-height: 250px;
}

/* ---------- 两栏 ---------- */
.cols {
  display: flex;
  align-items: flex-start;
  gap: 20px;
}

.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.side {
  width: 300px;
  flex: none;
  
  display: flex;
  flex-direction: column;
  gap: 14px;
  
}

@media (max-width: 1080px) {
  .cols {
    flex-direction: column;
  }

  .side {
    width: 100%;
    
  }
}

/* ---------- 作者行 ---------- */
.author-row {
  display: flex;
  align-items: center;
  gap: 12px;
}

.who {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.ava {
  width: 44px;
  height: 44px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
  font-size: 18px;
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

.ava.sm {
  width: 34px;
  height: 34px;
  font-size: 14px;
}

.ava.lg {
  width: 46px;
  height: 46px;
  font-size: 19px;
}

.who-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.who-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: var(--mi-color-on-surface);
}

.who:hover .who-name {
  color: var(--mi-color-primary);
}

.who-badge {
  height: 18px;
  padding: 0 6px;
  display: inline-grid;
  place-items: center;
  border-radius: 5px;
  background: var(--mi-color-primary-container);
  color: var(--mi-color-on-primary-container);
  font-size: 11px;
  font-weight: 600;
}

.who-sub {
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

/* ---------- 正文块 ---------- */
.block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--mi-color-on-surface);
}

.about {
  margin: 0;
  font-size: 14px;
  line-height: 1.7;
  color: var(--mi-color-on-surface);
  white-space: pre-wrap;
  word-break: break-word;
}

.about.is-empty {
  color: var(--mi-color-on-surface-variant);
}

.tags {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.tag {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  background: var(--mi-color-surface-container);
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

.tag-mark {
  width: 14px;
  height: 14px;
  flex: none;
  border-radius: 3px;
}

/* ---------- 操作行 ---------- */
.acts {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 2px 0;
}

.act {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: var(--mi-radius-pill);
  background: var(--mi-color-surface-container);
  color: var(--mi-color-on-surface-variant);
  font-family: inherit;
  font-size: 13px;
  line-height: 1;
  text-decoration: none;
  cursor: pointer;
  transition:
    background-color var(--mi-dur-fast) linear,
    color var(--mi-dur-fast) linear;
}

.act:hover {
  background: var(--mi-color-surface-high);
  color: var(--mi-color-on-surface);
}

.act.on {
  background: var(--mi-color-primary-container);
  color: var(--mi-color-on-primary-container);
}

.act.is-icon {
  width: 36px;
  padding: 0;
  justify-content: center;
}

.act-n {
  font-weight: 600;
}

.act-more {
  margin-left: auto;
  display: inline-flex;
}

.mi {
  font-size: 19px;
}

.mi-text {
  font-size: 14px;
}

/* ---------- 评论区 ---------- */
.cmt-head {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.cmt-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--mi-color-on-surface);
}

.cmt-n {
  margin-left: 4px;
  font-size: 13px;
  font-weight: 400;
  color: var(--mi-color-on-surface-variant);
}

.cmt-sort {
  margin-left: auto;
}

.cmt-form {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.cmt-input {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ta {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid transparent;
  border-radius: 10px;
  background: var(--mi-color-surface-container);
  color: var(--mi-color-on-surface);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
  outline: none;
}

.ta:focus {
  border-color: var(--mi-color-primary);
}

.ta::placeholder {
  color: var(--mi-color-on-surface-variant);
}

.cmt-foot {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hint {
  margin-right: auto;
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

.send {
  flex: none;
}

.cmt-guest {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border: 1px dashed var(--mi-color-outline-variant);
  border-radius: 14px;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.cmt-guest .send {
  margin-left: auto;
}

.cmt-empty {
  margin: 0;
  padding: 22px 0;
  text-align: center;
  font-size: 13px;
  color: var(--mi-color-on-surface-variant);
}

.cmt-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cmt {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.cmt-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.cmt-top {
  display: flex;
  align-items: center;
  gap: 8px;
}

.cmt-name {
  font-size: 13px;
  color: var(--mi-color-on-surface);
}

.tag-author {
  height: 18px;
  padding: 0 6px;
  display: inline-grid;
  place-items: center;
  border-radius: 5px;
  background: var(--mi-color-primary-container);
  color: var(--mi-color-on-primary-container);
  font-size: 11px;
  font-weight: 600;
}

.cmt-time {
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

.cmt-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--mi-color-on-surface);
  white-space: pre-wrap;
  word-break: break-word;
}

.cmt-like {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 6px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--mi-color-on-surface-variant);
  font-family: inherit;
  font-size: 12px;
  cursor: pointer;
}

.cmt-like:hover {
  background: var(--mi-color-surface-container);
}

.cmt-like.on {
  color: var(--mi-color-error);
}

/* ---------- 侧栏卡片 ---------- */
.card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--mi-color-outline-variant);
  border-radius: 14px;
  background: var(--mi-color-surface);
}

.card-title {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--mi-color-on-surface);
}

.au {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  color: inherit;
  text-decoration: none;
}

.au-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.au-name {
  font-size: 14px;
  color: var(--mi-color-on-surface);
}

.au:hover .au-name {
  color: var(--mi-color-primary);
}

.au-sign {
  font-size: 12px;
  line-height: 1.5;
  color: var(--mi-color-on-surface-variant);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.au-stats {
  display: flex;
  gap: 18px;
}

.au-stat {
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}

.au-stat b {
  font-size: 14px;
  color: var(--mi-color-on-surface);
}

.data {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.data-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.data-k {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--mi-color-on-surface-variant);
}

.data-v {
  margin-left: auto;
  font-weight: 600;
  color: var(--mi-color-on-surface);
}

/* ---------- 相关推荐 ---------- */
.rel-block {
  gap: 12px;
}

.rel-h {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--mi-color-on-surface);
}

/* 横向一排，超出就横向滚动；卡片宽高与主页一致 */
.rel-row {
  display: flex;
  gap: 16px;
  overflow-x: auto;
  overflow-y: hidden;
  overscroll-behavior-x: contain;
}

.rel-row > * {
  flex: 0 0 220px;
}

.dot {
  opacity: 0.5;
}

/* ---------- 举报弹窗 ---------- */
.report-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(420px, 80vw);
  margin-top: 4px;
}

.report-reasons {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rr {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 10px;
  border-radius: 10px;
  cursor: pointer;
  color: var(--mi-color-on-surface);
  font-size: 14px;
}

.rr:hover {
  background: var(--mi-color-surface-container);
}

/* 真 radio 藏起来，自己画一个圆点 */
.rr input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}

.rr-dot {
  flex: none;
  width: 16px;
  height: 16px;
  border: 2px solid var(--mi-color-outline);
  border-radius: 50%;
  transition: border-color var(--mi-dur-fast) linear;
}

.rr input:checked + .rr-dot {
  border-color: var(--mi-color-primary);
  background: radial-gradient(circle, var(--mi-color-primary) 0 4px, transparent 4.5px);
}

.rr input:focus-visible + .rr-dot {
  outline: 2px solid var(--mi-color-primary);
  outline-offset: 2px;
}

.rr-text {
  line-height: 1.4;
}

.report-detail {
  width: 100%;
}

/* ---------- 轻提示 ---------- */
.toast {
  position: fixed;
  left: 50%;
  bottom: 36px;
  transform: translateX(-50%);
  z-index: 90;
  max-width: 76vw;
  padding: 10px 18px;
  border-radius: 999px;
  background: var(--mi-color-inverse-surface);
  color: var(--mi-color-inverse-on-surface);
  font-size: 13px;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22);
  word-break: break-all;
}

.toast-enter-active,
.toast-leave-active {
  transition:
    opacity 0.2s,
    transform 0.2s;
}

.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px);
}
</style>
