<template>
  <div class="panel">
    <div class="panel-hd">
      我的投递
      <RouterLink class="btn btn-primary btn-sm right" to="/submit">投递应用</RouterLink>
    </div>

    <!-- 搜索 + 筛选：条件都写进地址栏，刷新和复制地址都能还原 -->
    <div class="toolbar">
      <label>
        应用名
        <input
          v-model="kw"
          type="text"
          placeholder="标题或简介"
          style="width: 180px"
          @keyup.enter="doSearch"
        />
      </label>
      <label>
        状态
        <select v-model="statusDraft" @change="doSearch">
          <option value="">全部</option>
          <option value="pending">待审核</option>
          <option value="ok">已通过</option>
          <option value="rejected">已驳回</option>
          <option value="offline">已下架</option>
        </select>
      </label>
      <label>
        形态
        <select v-model="modeDraft" @change="doSearch">
          <option value="">全部</option>
          <option value="package">完整包</option>
          <option value="iframe">iframe</option>
        </select>
      </label>
      <button class="btn btn-sm btn-primary" type="button" @click="doSearch">查询</button>
      <button class="btn btn-sm" type="button" @click="reset">重置</button>
    </div>

    <p v-if="err" class="bar err">{{ err }}</p>

    <div v-if="loading" class="empty">加载中…</div>
    <div v-else-if="!list.length" class="empty">没有符合条件的投递</div>

    <table v-else class="tb">
      <thead>
        <tr>
          <th style="width: 32%">应用</th>
          <th>形态</th>
          <th>分类</th>
          <th>版本</th>
          <th>状态</th>
          <th>提交时间</th>
          <th style="width: 26%">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="s in list" :key="s.wid">
          <td>
            <div class="app-cell">
              <span class="ico">
                <img v-if="s.icon || s.cover" :src="s.icon || s.cover" alt="" />
                <i v-else>{{ s.title.slice(0, 1) }}</i>
              </span>
              <div class="app-txt">
                <b>{{ s.title }}</b>
                <p v-if="s.status === 'rejected' && s.note" class="note">驳回：{{ s.note }}</p>
                <p v-else class="wid">{{ s.wid }}</p>
              </div>
            </div>
          </td>
          <td class="nowrap">{{ KIND[s.mode] || s.mode }}</td>
          <td class="nowrap">{{ CAT[s.cat] || s.cat }}</td>
          <td class="nowrap">{{ s.version || '-' }}</td>
          <td class="nowrap">
            <span class="tag" :class="'t-' + s.status">{{ STATUS[s.status] || s.status }}</span>
          </td>
          <td class="nowrap muted">{{ day(s.at) }}</td>
          <td class="nowrap">
            <RouterLink
              v-if="s.status === 'rejected' || s.status === 'offline' || s.status === 'pending'"
              class="btn btn-sm"
              :to="`/submit/${s.wid}`"
            >
              {{ s.status === 'pending' ? '编辑' : '修改并重审' }}
            </RouterLink>
            <a
              v-if="s.status === 'ok'"
              class="btn btn-sm"
              :href="`${main}/work/${s.wid}`"
              target="_blank"
              rel="noopener"
            >
              查看
            </a>
            <button v-if="s.status === 'ok'" class="btn btn-sm" type="button" @click="offline(s)">
              下架
            </button>
            <button v-if="s.status === 'offline'" class="btn btn-sm" type="button" @click="online(s)">
              重新上架
            </button>
            <button class="btn btn-sm btn-danger" type="button" @click="remove(s)">删除</button>
          </td>
        </tr>
      </tbody>
    </table>

    <!-- 分页：page / size 也在地址里 -->
    <div v-if="total > 0" class="pager">
      <span class="total">共 {{ total }} 条</span>
      <a href="javascript:;" :class="{ dis: page <= 1 }" @click="goPage(page - 1)">上一页</a>
      <a
        v-for="n in pages"
        :key="n"
        href="javascript:;"
        :class="{ on: n === page }"
        @click="goPage(n)"
      >
        {{ n }}
      </a>
      <a href="javascript:;" :class="{ dis: page >= maxPage }" @click="goPage(page + 1)">下一页</a>
      <select :value="size" @change="changeSize">
        <option :value="10">10 条/页</option>
        <option :value="20">20 条/页</option>
        <option :value="50">50 条/页</option>
      </select>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api, mainSite } from '../api'
import { useSession } from '../session'

const { refreshUnread } = useSession()

const main = mainSite()
const route = useRoute()
const router = useRouter()

/* 输入框用草稿值，地址里的条件才是真值：改完点查询才写地址 */
const kw = ref('')
const statusDraft = ref('')
const modeDraft = ref('')

const list = ref([])
const total = ref(0)
const loading = ref(true)
const err = ref('')

const STATUS = { pending: '待审核', ok: '已通过', rejected: '已驳回', offline: '已下架' }
const KIND = { package: '完整包', iframe: 'iframe' }
const CAT = {
  game: '游戏',
  anim: '动画',
  story: '故事',
  music: '音乐',
  draw: '绘画',
  math: '数学',
  science: '科学',
  other: '其他'
}
const SIZES = [10, 20, 50]

/* ---- 地址 → 状态 ---- */
const page = computed(() => Math.max(1, Number(route.query.page) || 1))
const size = computed(() => (SIZES.includes(Number(route.query.size)) ? Number(route.query.size) : 10))
const maxPage = computed(() => Math.max(1, Math.ceil(total.value / size.value)))

const pages = computed(() => {
  const all = maxPage.value
  if (all <= 7) return Array.from({ length: all }, (_, i) => i + 1)
  let start = Math.max(1, page.value - 3)
  let end = start + 6
  if (end > all) {
    end = all
    start = all - 6
  }
  return Array.from({ length: end - start + 1 }, (_, i) => start + i)
})

function day(at) {
  const d = new Date(at || 0)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 改地址就是改条件；空值从地址里删掉，默认页不占地址 */
function pushQuery(patch, replace = false) {
  const next = { ...route.query, ...patch }
  for (const k of Object.keys(next)) {
    const v = next[k]
    if (v === '' || v === undefined || v === null) delete next[k]
    if (k === 'page' && Number(v) === 1) delete next[k]
    if (k === 'size' && Number(v) === 10) delete next[k]
  }
  const fn = replace ? router.replace : router.push
  fn.call(router, { query: next })
}

async function load() {
  loading.value = true
  err.value = ''
  try {
    const r = await api.list({
      q: String(route.query.q || '').trim(),
      status: String(route.query.status || ''),
      mode: String(route.query.mode || ''),
      page: page.value,
      size: size.value
    })
    list.value = r.list || []
    total.value = r.total || 0
    // 当前页被删空、又不是第一页：退回最后一页（替换地址，别留一条死链）
    if (!list.value.length && page.value > 1) {
      pushQuery({ page: Math.max(1, maxPage.value) }, true)
    }
  } catch (e) {
    err.value = e.message
    list.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

/* 地址一变就重新查；进页面先按地址里的条件填一次输入框 */
watch(
  () => route.query,
  () => {
    kw.value = String(route.query.q || '')
    statusDraft.value = String(route.query.status || '')
    modeDraft.value = String(route.query.mode || '')
    load()
  },
  { immediate: true }
)

function doSearch() {
  pushQuery({
    q: kw.value.trim(),
    status: statusDraft.value,
    mode: modeDraft.value,
    page: 1
  })
}

function reset() {
  kw.value = ''
  statusDraft.value = ''
  modeDraft.value = ''
  router.push({ query: {} })
}

function goPage(n) {
  if (n < 1 || n > maxPage.value || n === page.value) return
  pushQuery({ page: n })
}

function changeSize(e) {
  pushQuery({ size: Number(e.target.value), page: 1 })
}

async function afterChange() {
  await load()
  refreshUnread()
}

async function remove(s) {
  if (!confirm(`删除「${s.title}」？记录会直接删掉，不可恢复。`)) return
  try {
    await api.remove(s.wid)
    await afterChange()
  } catch (e) {
    err.value = e.message
  }
}

async function offline(s) {
  try {
    await api.offline(s.wid)
    await afterChange()
  } catch (e) {
    err.value = e.message
  }
}

async function online(s) {
  try {
    await api.online(s.wid)
    await afterChange()
  } catch (e) {
    err.value = e.message
  }
}
</script>

<style scoped>
.right {
  float: right;
  margin-top: -2px;
}

.bar {
  margin: 0;
  padding: 8px 14px;
  border-bottom: 1px solid var(--c-border-l);
  background: #fef0f0;
  font-size: 12px;
}

.app-cell {
  display: flex;
  align-items: center;
}

.ico {
  flex: none;
  width: 32px;
  height: 32px;
  margin-right: 10px;
  border: 1px solid var(--c-border-l);
  background: #fafafa;
  text-align: center;
  line-height: 30px;
  overflow: hidden;
}

.ico img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  vertical-align: top;
}

.ico i {
  color: var(--c-dim);
  font-size: 14px;
  font-style: normal;
}

.app-txt {
  min-width: 0;
}

.app-txt b {
  display: block;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wid,
.note {
  margin: 0;
  font-size: 12px;
}

.wid {
  color: var(--c-dim);
  font-family: Consolas, Menlo, monospace;
}

.note {
  color: var(--c-danger);
}

td .btn + .btn,
td .btn + a,
td a + .btn {
  margin-left: 6px;
}
</style>
