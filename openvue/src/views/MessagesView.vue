<template>
  <div class="panel">
    <div class="panel-hd">
      站内消息
      <span class="tools">
        <select :value="type" @change="changeType">
          <option value="all">全部消息</option>
          <option value="unread">只看未读</option>
          <option value="system">系统</option>
          <option value="dynamic">动态</option>
          <option value="comment">评论</option>
          <option value="like">点赞</option>
          <option value="follow">关注</option>
        </select>
        <button class="btn btn-sm" type="button" @click="readAll">全部标为已读</button>
      </span>
    </div>

    <p v-if="err" class="bar err">{{ err }}</p>

    <div v-if="loading" class="empty">加载中…</div>
    <div v-else-if="!list.length" class="empty">暂无消息</div>

    <table v-else class="tb">
      <thead>
        <tr>
          <th style="width: 64px">状态</th>
          <th>内容</th>
          <th style="width: 150px">时间</th>
          <th style="width: 100px">操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="m in list" :key="m.mid">
          <td class="nowrap">
            <span v-if="m.unread" class="tag t-pending">未读</span>
            <span v-else class="muted">已读</span>
          </td>
          <td>
            <span v-if="m.prefix" class="muted">{{ m.prefix }}</span>
            {{ m.action }}
            <b v-if="m.target">{{ m.target }}</b>
          </td>
          <td class="nowrap muted">{{ day(m.at) }}</td>
          <td class="nowrap">
            <button v-if="m.unread" class="btn btn-sm" type="button" @click="readOne(m)">
              标为已读
            </button>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="total > 0" class="pager">
      <span class="total">共 {{ total }} 条</span>
      <a href="javascript:;" :class="{ dis: page <= 1 }" @click="goPage(page - 1)">上一页</a>
      <a v-for="n in pages" :key="n" href="javascript:;" :class="{ on: n === page }" @click="goPage(n)">
        {{ n }}
      </a>
      <a href="javascript:;" :class="{ dis: page >= maxPage }" @click="goPage(page + 1)">下一页</a>
      <select :value="size" @change="changeSize">
        <option :value="20">20 条/页</option>
        <option :value="50">50 条/页</option>
      </select>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { useSession } from '../session'

const { refreshUnread } = useSession()

const route = useRoute()
const router = useRouter()

const list = ref([])
const total = ref(0)
const loading = ref(true)
const err = ref('')

const SIZES = [20, 50]

/* 筛选和页码都在地址里：/messages?type=system&page=2 */
const type = computed(() => String(route.query.type || 'all'))
const page = computed(() => Math.max(1, Number(route.query.page) || 1))
const size = computed(() => (SIZES.includes(Number(route.query.size)) ? Number(route.query.size) : 20))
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

function pushQuery(patch, replace = false) {
  const next = { ...route.query, ...patch }
  for (const k of Object.keys(next)) {
    const v = next[k]
    if (v === '' || v === undefined || v === null) delete next[k]
    if (k === 'page' && Number(v) === 1) delete next[k]
    if (k === 'size' && Number(v) === 20) delete next[k]
    if (k === 'type' && v === 'all') delete next[k]
  }
  const fn = replace ? router.replace : router.push
  fn.call(router, { query: next })
}

async function load() {
  loading.value = true
  err.value = ''
  try {
    const r = await api.messages(type.value, page.value, size.value)
    list.value = r.list || []
    total.value = r.total || 0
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
  refreshUnread()
}

watch(() => route.query, load, { immediate: true })

function changeType(e) {
  pushQuery({ type: e.target.value, page: 1 })
}

function goPage(n) {
  if (n < 1 || n > maxPage.value || n === page.value) return
  pushQuery({ page: n })
}

function changeSize(e) {
  pushQuery({ size: Number(e.target.value), page: 1 })
}

async function readOne(m) {
  try {
    await api.readMessages({ mid: m.mid })
    m.unread = false
    refreshUnread()
  } catch (e) {
    err.value = e.message
  }
}

async function readAll() {
  try {
    await api.readMessages({ type: type.value === 'unread' ? 'all' : type.value })
    list.value.forEach((m) => (m.unread = false))
    refreshUnread()
  } catch (e) {
    err.value = e.message
  }
}
</script>

<style scoped>
.tools {
  float: right;
  font-weight: 400;
}

.tools select {
  height: 26px;
  margin-right: 8px;
  font-size: 12px;
}

.bar {
  margin: 0;
  padding: 8px 14px;
  border-bottom: 1px solid var(--c-border-l);
  background: #fef0f0;
  font-size: 12px;
}
</style>
