<template>
  <div class="page">
    <header class="head">
      <h1 class="title">{{ isEdit ? '编辑脚本' : '投稿脚本' }}</h1>
      <p class="sub">
        市场只收单文件脚本：<b>user.js</b> 或 <b>cue.js</b>，不超过 10MB。填个下载地址，或者直接把文件传上来。
      </p>
    </header>

    <div class="card">
      <!-- ---------- 标题 ---------- -->
      <div class="row">
        <div class="rt">
          <b>标题</b>
          <span>列表里显示的名字</span>
        </div>
        <div class="ctrl">
          <mdui-text-field
            class="tf"
            variant="outlined"
            maxlength="120"
            placeholder="给你的脚本起个名字"
            :value="form.title"
            @input="form.title = $event.target.value"
          ></mdui-text-field>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 简介 ---------- -->
      <div class="row is-top">
        <div class="rt">
          <b>简介</b>
          <span>这个脚本是做什么的、怎么用</span>
        </div>
        <div class="ctrl">
          <mdui-text-field
            class="tf tf-area"
            variant="outlined"
            rows="6"
            maxlength="4000"
            counter
            placeholder="介绍一下这个脚本…"
            :value="form.about"
            @input="form.about = $event.target.value"
          ></mdui-text-field>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 下载方式 ---------- -->
      <div class="row">
        <div class="rt">
          <b>提供方式</b>
          <span>二选一：贴一个下载地址，或者上传脚本文件</span>
        </div>
        <div class="ctrl">
          <mdui-segmented-button-group
            ref="modeEl"
            class="seg"
            selects="single"
            :value="mode"
            @change="syncMode"
          >
            <mdui-segmented-button value="url">填下载地址</mdui-segmented-button>
            <mdui-segmented-button value="file">上传文件</mdui-segmented-button>
          </mdui-segmented-button-group>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 地址 ---------- -->
      <div v-if="mode === 'url'" class="row">
        <div class="rt">
          <b>下载地址</b>
          <span>必须以 http:// 或 https:// 开头</span>
        </div>
        <div class="ctrl">
          <mdui-text-field
            class="tf"
            variant="outlined"
            placeholder="https://example.com/user.js"
            :value="form.url"
            @input="form.url = $event.target.value"
          >
            <Icon slot="end-icon" name="link" />
          </mdui-text-field>
        </div>
      </div>

      <!-- ---------- 文件 ---------- -->
      <div v-else class="row is-top">
        <div class="rt">
          <b>脚本文件</b>
          <span>只支持 user.js / cue.js，最大 10MB，不接受 zip 等压缩包</span>
        </div>
        <div class="ctrl col">
          <div class="file-line">
            <span class="thumb">
              <Icon name="file" class="thumb-ico" />
            </span>
            <span class="file-info">
              <b class="file-name">{{ picked ? picked.name : form.fname || '还没有选择文件' }}</b>
              <span class="file-size">{{ picked ? sizeText(picked.size) : form.size ? sizeText(form.size) : '—' }}</span>
            </span>
            <mdui-button variant="outlined" @click="pickFile">
              <Icon slot="icon" name="upload" />
              {{ picked || form.file ? '重新选择' : '选择文件' }}
            </mdui-button>
          </div>

          <mdui-linear-progress v-if="pct >= 0" class="prog" :value="pct / 100"></mdui-linear-progress>
          <span class="file-hint">{{ fileHint }}</span>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 提交 ---------- -->
      <div class="row">
        <div class="rt">
          <b>{{ isEdit ? '保存修改' : '提交审核' }}</b>
          <span :class="{ err: !!msg && isErr }">{{ msg || footHint }}</span>
        </div>
        <div class="ctrl">
          <mdui-button variant="text" @click="cancel">取消</mdui-button>
          <mdui-button variant="filled" class="go" :disabled="busy" @click="submit">
            <Icon slot="icon" :name="isEdit ? 'check' : 'upload'" />
            {{ busy ? '提交中…' : isEdit ? '保存修改' : '提交审核' }}
          </mdui-button>
        </div>
      </div>
    </div>

    <input ref="fileEl" class="file" type="file" accept=".js,application/javascript,text/javascript" @change="onPicked" />
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { api, mktUpload, MARKET_NAMES, MARKET_MAX } from '../api'

const route = useRoute()
const router = useRouter()

const wid = computed(() => String(route.query.wid || ''))
const isEdit = computed(() => !!wid.value)

const form = reactive({
  title: '',
  about: '',
  url: '',
  file: '',
  fname: '',
  size: 0
})

const mode = ref('url')
const modeEl = ref(null)

function syncMode() {
  const v = modeEl.value && modeEl.value.value
  if (typeof v === 'string' && v) mode.value = v
}

/* ---------- 文件 ---------- */
const fileEl = ref(null)
const picked = ref(null) // 本地新选的文件（还没上传）
const pct = ref(-1)
const uploaded = ref(null) // 上传成功后的 { url, name, size }

const fileHint = computed(() => {
  if (pct.value >= 0) return `正在上传 ${pct.value}%`
  if (picked.value) return '点「提交审核」时会一起上传'
  if (form.file) return `已上传：${form.fname || '脚本文件'}`
  return '选择本地文件（user.js / cue.js）'
})

function pickFile() {
  fileEl.value?.click()
}

/** 选文件时先本地校验：大小 + 文件名，不合格当场说清楚，别等传完才报错 */
function onPicked(e) {
  const f = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!f) return

  const name = String(f.name || '').toLowerCase()
  if (!MARKET_NAMES.includes(name)) {
    picked.value = null
    return flash(`文件名必须是 ${MARKET_NAMES.join(' 或 ')}（当前：${f.name}）`, true)
  }
  if (f.size > MARKET_MAX) {
    picked.value = null
    return flash(`文件不能超过 10MB（当前 ${sizeText(f.size)}）`, true)
  }
  if (!f.size) {
    picked.value = null
    return flash('文件是空的', true)
  }

  picked.value = f
  uploaded.value = null
  flash('')
}

function sizeText(n) {
  if (!n) return '0 B'
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

/* ---------- 提示 ---------- */
const busy = ref(false)
const msg = ref('')
const isErr = ref(false)

function flash(text, err = false) {
  msg.value = text
  isErr.value = err
}

const footHint = computed(() => {
  if (isEdit.value) return '保存后如果原本被驳回，会自动重新排队审核'
  return '提交后要等管理员审核，通过后才会出现在市场里'
})

/* ---------- 编辑：回填 ---------- */
async function loadWork() {
  if (!wid.value) return
  try {
    const w = await api.work(wid.value)
    form.title = w.title || ''
    form.about = w.about || ''
    form.url = w.url || ''
    form.file = w.file || ''
    form.fname = w.fname || ''
    form.size = w.size || 0
    // 有文件就切到文件那栏，否则地址栏
    mode.value = w.file ? 'file' : 'url'
    flash('')
  } catch (e) {
    flash(e.message || '脚本加载失败', true)
  }
}

onMounted(loadWork)
watch(wid, loadWork)

/* ---------- 提交 ---------- */
async function submit() {
  if (busy.value) return

  const title = form.title.trim()
  if (!title) return flash('标题不能为空', true)

  const about = form.about.trim()
  if (!about) return flash('请填写简介', true)

  if (mode.value === 'url') {
    const url = form.url.trim()
    if (!url) return flash('请填写下载地址，或改成上传文件', true)
    if (!/^https?:\/\//i.test(url)) return flash('下载地址要以 http:// 或 https:// 开头', true)
  } else if (!picked.value && !form.file) {
    return flash('请选择要上传的脚本文件', true)
  }

  busy.value = true
  flash('')
  try {
    let file = form.file
    let fname = form.fname
    let size = form.size

    // 选了新文件就先上传（带进度），拿回 /market 地址再提交
    if (mode.value === 'file' && picked.value) {
      pct.value = 0
      const up = await mktUpload(picked.value, (p) => {
        pct.value = p
      })
      file = up.url
      fname = up.name
      size = up.size
      uploaded.value = up
    }

    const payload = {
      title,
      about,
      url: mode.value === 'url' ? form.url.trim() : '',
      file: mode.value === 'file' ? file : '',
      fname: mode.value === 'file' ? fname : '',
      size: mode.value === 'file' ? size : 0
    }

    const w = isEdit.value
      ? await api.saveWork({ ...payload, wid: wid.value })
      : await api.createMkt(payload)

    // 提交完直接去详情页：待审状态在那儿能看到（市场列表里还看不到）
    router.replace(`/work/${w.wid}`)
  } catch (e) {
    flash(e.message || '提交失败', true)
  } finally {
    busy.value = false
    pct.value = -1
  }
}

function cancel() {
  if (isEdit.value) router.push(`/work/${wid.value}`)
  else router.back()
}
</script>

<style scoped>
.page {
  max-width: 860px;
  padding: 20px 22px 56px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.head {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.title {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  color: rgb(var(--mdui-color-on-surface));
}

.sub {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.sub b {
  color: rgb(var(--mdui-color-on-surface));
}

.card {
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 14px;
  background: rgb(var(--mdui-color-surface));
  overflow: hidden;
}

.row {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 14px 18px;
}

.row.is-top {
  align-items: flex-start;
}

.rt {
  flex: 0 0 200px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rt b {
  font-size: 14px;
  font-weight: 600;
  color: rgb(var(--mdui-color-on-surface));
}

.rt span {
  font-size: 12px;
  line-height: 1.55;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.ctrl {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: flex-end;
}

.ctrl.col {
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.tf {
  width: 100%;
  max-width: 420px;
}

.tf::part(container) {
  height: 40px;
  border-radius: 9px;
}

.tf::part(input) {
  font-size: 13px;
}

.tf-area {
  max-width: 480px;
}

.tf-area::part(container) {
  height: auto;
  padding: 8px 0;
}

.seg {
  --shape-corner: 10px;
  font-size: 13px;
}

/* ---------- 文件行 ---------- */
.file-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.thumb {
  width: 40px;
  height: 40px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 10px;
  background: rgb(var(--mdui-color-surface-container));
  color: rgb(var(--mdui-color-on-surface-variant));
}

.thumb-ico {
  font-size: 20px;
}

.file-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.file-name {
  font-size: 13px;
  color: rgb(var(--mdui-color-on-surface));
  word-break: break-all;
}

.file-size {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.file-hint {
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.prog {
  width: 100%;
  --shape-corner: 999px;
}

.ctrl mdui-button {
  --shape-corner: 9px;
}

.go {
  --shape-corner: 9px;
}

.err {
  color: rgb(var(--mdui-color-error));
}

.file {
  display: none;
}
</style>
