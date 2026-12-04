<template>
  <div class="page">
    <!-- 左侧：分类（mdui 的 list / list-item，active 态和侧栏是同一套配色） -->
    <aside class="side">
      <h2 class="side-title">下载</h2>

      <mdui-text-field
        v-model="q"
        class="side-search"
        variant="outlined"
        placeholder="搜索所有文件"
        enterkeyhint="search"
        clearable
      >
        <Icon slot="end-icon" name="search" />
      </mdui-text-field>

      <mdui-list class="cats">
        <mdui-list-item
          v-for="c in CATS"
          :key="c.key"
          rounded
          :active="c.key === cat"
          @click="pickCat(c.key)"
        >
          <Icon slot="icon" :name="c.icon" class="cat-ico" />
          {{ c.label }}
        </mdui-list-item>
      </mdui-list>
    </aside>

    <!-- 右侧：文件列表 -->
    <section class="content">
      <div class="content-head">
        <h2 class="content-title">{{ catLabel }}</h2>

        <div class="head-actions">
          <mdui-button variant="text" @click="clearAll">
            <Icon slot="icon" name="trash" />
            全部清除
          </mdui-button>

          <mdui-button variant="text" @click="openFolder">
            <Icon slot="icon" name="folder" />
            打开下载文件夹
          </mdui-button>

          <mdui-button-icon aria-label="更多操作" @click="more">
            <Icon name="more" :stroke-width="2.4" />
          </mdui-button-icon>
        </div>
      </div>

      <div v-for="g in groups" :key="g.label" class="group">
        <h3 class="group-title">{{ g.label }}</h3>

        <ul class="list">
          <li v-for="f in g.items" :key="f.id" class="file">
            <Icon :name="kindIcon(f.kind)" class="ficon" :style="{ color: kindColor(f.kind) }" />

            <div class="fmain">
              <div class="frow">
                <span class="fname" :title="f.name">{{ f.name }}</span>

                <mdui-button-icon
                  class="x"
                  aria-label="从列表移除"
                  @click="remove(f.id)"
                >
                  <Icon name="close" :stroke-width="1.6" />
                </mdui-button-icon>
              </div>

              <div class="fact">
                <template v-if="f.state === 'canceled'">
                  <span class="state">已取消</span>

                  <mdui-button variant="text" class="retry" @click="retry(f.id)">
                    <Icon slot="icon" name="refresh" />
                    重试
                  </mdui-button>
                </template>

                <template v-else>
                  <mdui-button variant="outlined" @click="openFolder">
                    <Icon slot="icon" name="folder" />
                    打开包含文件夹
                  </mdui-button>

                  <mdui-button variant="outlined" @click="remove(f.id)">
                    <Icon slot="icon" name="trash" />
                    删除文件
                  </mdui-button>
                </template>
              </div>
            </div>
          </li>
        </ul>
      </div>

      <!-- 空态 -->
      <div v-if="!groups.length" class="empty">
        <Icon name="download" class="empty-ico" />
        <b>{{ loading ? '正在加载…' : '这里还没有文件' }}</b>
        <p>{{ loading ? '稍等一下' : '换个分类看看，或者去内容库下载点东西。' }}</p>
      </div>

      <p v-if="err" class="hint">{{ err }}</p>
    </section>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import Icon from '../components/Icon.vue'
import { api } from '../api'
import { dayLabel } from '../utils/time'

/* ===================== 左侧分类 ===================== */
const CATS = [
  { key: 'all', label: '所有文件', icon: 'app' },
  { key: 'pdf', label: 'PDF', icon: 'pdf' },
  { key: 'doc', label: '文档', icon: 'doc' },
  { key: 'app', label: '应用', icon: 'app' },
  { key: 'image', label: '图像', icon: 'image' },
  { key: 'zip', label: '压缩文件', icon: 'zip' },
  { key: 'video', label: '视频', icon: 'video' },
  { key: 'audio', label: '音频', icon: 'audio' },
  { key: 'other', label: '其他', icon: 'file' }
]

const cat = ref('all')
const q = ref('')

const catLabel = computed(() => CATS.find((c) => c.key === cat.value)?.label || '所有文件')

/* ===================== 下载记录，来自 GET /api/down ===================== */
const list = ref([])
const loading = ref(true)
const err = ref('')

async function load() {
  loading.value = true
  err.value = ''
  try {
    const r = await api.downs(cat.value)
    list.value = r.list.map((d) => ({
      id: d.did,
      name: d.name,
      kind: d.kind,
      state: d.state,
      size: d.size,
      at: d.at,
      group: dayLabel(d.at)
    }))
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

onMounted(load)

/* 搜索是本地过滤：下载记录一次最多 500 条，后端没做关键词检索 */
const visible = computed(() => {
  const kw = q.value.trim().toLowerCase()
  if (!kw) return list.value
  return list.value.filter((f) => f.name.toLowerCase().includes(kw))
})

/* 按日期分组，接口本身已是倒序 */
const groups = computed(() => {
  const out = []
  for (const f of visible.value) {
    let g = out.find((x) => x.label === f.group)
    if (!g) {
      g = { label: f.group, items: [] }
      out.push(g)
    }
    g.items.push(f)
  }
  return out
})

/* ---------- 文件类型图标 / 颜色 ----------
   这里的色值是刻意的：文件类型靠颜色区分（和资源管理器一样），
   这些中色调在浅色和深色底上都看得清，所以不跟主题令牌走 */
const KIND_ICON = {
  pdf: 'pdf',
  doc: 'doc',
  app: 'app',
  image: 'image',
  zip: 'zip',
  video: 'video',
  audio: 'audio'
}

const KIND_COLOR = {
  pdf: '#d93025',
  doc: '#1a73e8',
  app: '#188038',
  image: '#7b1fa2',
  zip: '#b26a00',
  video: '#c5221f',
  audio: '#0b8043',
  other: '#5f6368'
}

function kindIcon(kind) {
  return KIND_ICON[kind] || 'file'
}

function kindColor(kind) {
  return KIND_COLOR[kind] || KIND_COLOR.other
}

/* ---------- 操作 ---------- */
async function remove(id) {
  try {
    await api.delDown({ did: id })
    list.value = list.value.filter((f) => f.id !== id)
  } catch (e) {
    err.value = e.message || '删除失败'
  }
}

/** 清空当前分类下的记录 */
async function clearAll() {
  try {
    await api.delDown(cat.value === 'all' ? {} : { kind: cat.value })
    list.value = []
  } catch (e) {
    err.value = e.message || '清空失败'
  }
}

async function retry(id) {
  try {
    await api.retryDown(id)
    const hit = list.value.find((f) => f.id === id)
    if (hit) hit.state = 'done'
  } catch (e) {
    err.value = e.message || '重试失败'
  }
}

/* 桌面端的「打开文件夹」得由壳来做，浏览器里做不到 */
function openFolder() {
  console.log('打开下载文件夹（需要桌面壳支持）')
}

function more() {
  console.log('更多操作')
}
</script>

<style scoped>
.page {
  display: flex;
  align-items: flex-start;
  min-height: 100%;
}

/* ---------- 左侧分类 ---------- */
/* sticky 让左侧面板在右侧长列表滚动时保持可见 */
.side {
  position: sticky;
  top: 0;
  width: 236px;
  flex: none;
  align-self: flex-start;
  padding: 18px 14px 28px;
  border-right: 1px solid rgb(var(--mdui-color-outline-variant));
  background: rgb(var(--mdui-color-surface));
}

.side-title {
  margin: 0 0 14px 10px;
  font-size: 20px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.side-search {
  width: 100%;
  margin-bottom: 12px;
}

/* mdui 组件内部只能通过 ::part() 定制 */
.side-search::part(container) {
  height: 38px;
  border-radius: 9px;
}

.side-search::part(input) {
  font-size: 13px;
}

/* mdui-list 自带内边距，这里归零自己控 */
.cats {
  padding: 0;
}

/* 圆角走组件级变量（不带 mdui- 前缀）。
   高度改不了：min-height: 3.5rem 写在内层 .preset 上，组件没暴露 part 也没有变量 */
.cats mdui-list-item {
  --shape-corner-rounded: 9px;
  font-size: 14px;
}

.cat-ico {
  font-size: 19px;
}

/* ---------- 右侧内容 ---------- */
.content {
  flex: 1;
  min-width: 0;
  padding: 18px 22px 40px;
}

.content-head {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
}

.content-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.head-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 4px;
}

.head-actions mdui-button {
  --shape-corner: 9px;
}

/* ---------- 分组 ---------- */
.group-title {
  margin: 18px 0 10px;
  font-size: 13px;
  font-weight: 600;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.file {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  padding: 16px 18px;
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 14px;
  background: rgb(var(--mdui-color-surface));
  transition: background 0.15s;
}

.file:hover {
  background: rgb(var(--mdui-color-surface-container-low));
}

.ficon {
  font-size: 26px;
  margin-top: 3px;
}

.fmain {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.frow {
  display: flex;
  align-items: center;
  gap: 10px;
}

.fname {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  line-height: 1.4;
  color: rgb(var(--mdui-color-on-surface));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.x {
  flex: none;
  margin: -6px -6px -6px 0;
  font-size: 20px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* 操作行 */
.fact {
  display: flex;
  align-items: center;
  gap: 8px;
}

.fact mdui-button {
  --shape-corner: 9px;
  font-size: 13px;
}

/* 「重试」贴到行尾，和截图一致 */
.retry {
  margin-left: auto;
  color: rgb(var(--mdui-color-primary));
}

.state {
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface-variant));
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

.hint {
  margin: 14px 0 0;
  font-size: 13px;
  color: rgb(var(--mdui-color-error));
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
