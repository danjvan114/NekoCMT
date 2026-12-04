<template>
  <div class="page">
    <header class="head">
      <h1 class="title">{{ isEdit ? '编辑作品信息' : '投稿作品' }}</h1>
      <p class="sub">{{ headSub }}</p>
    </header>

    <div class="card">
      <!-- ---------- 标题 ---------- -->
      <div class="row">
        <div class="rt">
          <b>作品标题</b>
          <span>别人在列表里看到的名字</span>
        </div>
        <div class="ctrl">
          <mdui-text-field
            class="tf"
            variant="outlined"
            maxlength="120"
            placeholder="给你的作品起个名字"
            :value="form.title"
            @input="form.title = $event.target.value"
          ></mdui-text-field>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 类型 ---------- -->
      <div class="row">
        <div class="rt">
          <b>作品类型</b>
          <span>{{ kindHint }}</span>
        </div>
        <div class="ctrl">
          <mdui-segmented-button-group
            ref="kindEl"
            class="seg"
            selects="single"
            :value="form.kind"
            @change="syncKind"
          >
            <mdui-segmented-button value="web">网页作品</mdui-segmented-button>
            <mdui-segmented-button value="app">程序</mdui-segmented-button>
          </mdui-segmented-button-group>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 作品地址 / 下载地址（跟着类型变） ---------- -->
      <div class="row">
        <div class="rt">
          <b>{{ isApp ? '下载地址' : '作品地址' }}</b>
          <span>{{ addrHint }}</span>
        </div>
        <div class="ctrl">
          <mdui-text-field
            class="tf"
            variant="outlined"
            :placeholder="isApp ? 'https://example.com/app.zip' : 'https://example.com/game/index.html'"
            :value="form.url"
            @input="form.url = $event.target.value"
          >
            <Icon slot="end-icon" :name="isApp ? 'download' : 'link'" />
          </mdui-text-field>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 封面 ---------- -->
      <div class="row">
        <div class="rt">
          <b>封面图<i class="opt">选填</i></b>
          <span>列表卡片和详情页顶部用；不填就用一张渐变占位</span>
        </div>
        <div class="ctrl col">
          <div class="cover-line">
            <span class="thumb">
              <img v-if="coverPreview" :src="coverPreview" alt="" />
              <Icon v-else name="image" class="thumb-ico" />
            </span>
            <mdui-button variant="outlined" @click="pickCover">
              <Icon slot="icon" name="upload" />
              {{ coverPreview ? '更换图片' : '选择图片' }}
            </mdui-button>
            <mdui-button v-if="coverPreview" variant="text" class="del-img" @click="clearCover">
              <Icon slot="icon" name="trash" />
              删除图片
            </mdui-button>
          </div>
          <mdui-text-field
            class="tf"
            variant="outlined"
            placeholder="或直接填图片地址 https://…/cover.png"
            :value="form.cover"
            @input="useCoverUrl"
          ></mdui-text-field>

          <mdui-linear-progress
            v-if="coverPct >= 0"
            class="cov-prog"
            :value="coverPct / 100"
          ></mdui-linear-progress>
        </div>
      </div>

      <!-- ---------- 以下仅程序（应用商店排版） ---------- -->
      <template v-if="form.kind === 'app'">
        <mdui-divider></mdui-divider>

        <!-- 应用图标：详情页左上角那个大图标，和列表封面分开 -->
        <div class="row">
          <div class="rt">
            <b>应用图标<i class="opt">选填</i></b>
            <span>详情页左上角的大图标；不填就退回用封面图</span>
          </div>
          <div class="ctrl col">
            <div class="cover-line">
              <span class="thumb is-square">
                <img v-if="iconPreview" :src="iconPreview" alt="" />
                <Icon v-else name="app" class="thumb-ico" />
              </span>
              <mdui-button variant="outlined" @click="pickIcon">
                <Icon slot="icon" name="upload" />
                {{ iconPreview ? '更换图片' : '选择图片' }}
              </mdui-button>
              <mdui-button v-if="iconPreview" variant="text" class="del-img" @click="clearIcon">
                <Icon slot="icon" name="trash" />
                删除图片
              </mdui-button>
            </div>
            <mdui-text-field
              class="tf"
              variant="outlined"
              placeholder="或直接填图片地址 https://…/icon.png"
              :value="form.icon"
              @input="useIconUrl"
            ></mdui-text-field>

            <mdui-linear-progress
              v-if="iconPct >= 0"
              class="cov-prog"
              :value="iconPct / 100"
            ></mdui-linear-progress>
          </div>
        </div>

        <mdui-divider></mdui-divider>

        <!-- 屏幕截图 -->
        <div class="row is-top">
          <div class="rt">
            <b>屏幕截图<i class="opt">选填</i></b>
            <span>可以直接选图上传（支持多选），也可以一行一个地址，最多 8 张</span>
          </div>
          <div class="ctrl col">
            <div class="cover-line">
              <mdui-button variant="outlined" @click="pickShots">
                <Icon slot="icon" name="upload" />
                选择图片（可多选）
              </mdui-button>
            </div>
            <mdui-text-field
              class="tf tf-area"
              variant="outlined"
              rows="4"
              placeholder="https://…/shot1.png&#10;https://…/shot2.png"
              :value="form.shots"
              @input="form.shots = $event.target.value"
            ></mdui-text-field>
            <mdui-linear-progress
              v-if="shotsPct >= 0"
              class="cov-prog"
              :value="shotsPct / 100"
            ></mdui-linear-progress>
          </div>
        </div>

        <mdui-divider></mdui-divider>

        <!-- 版本号 -->
        <div class="row">
          <div class="rt">
            <b>版本号<i class="opt">选填</i></b>
            <span>如 1.2.0；更新时改了它就会留下一条历史记录</span>
          </div>
          <div class="ctrl">
            <mdui-text-field
              class="tf"
              variant="outlined"
              maxlength="40"
              placeholder="1.0.0"
              :value="form.version"
              @input="form.version = $event.target.value"
            ></mdui-text-field>
          </div>
        </div>

        <mdui-divider></mdui-divider>

        <!-- 更新内容 -->
        <div class="row is-top">
          <div class="rt">
            <b>更新内容<i class="opt">选填</i></b>
            <span>这一版改了什么，会一起记进版本历史里</span>
          </div>
          <div class="ctrl">
            <mdui-text-field
              class="tf tf-area"
              variant="outlined"
              rows="4"
              maxlength="4000"
              placeholder="修复了…&#10;新增了…"
              :value="form.verlog"
              @input="form.verlog = $event.target.value"
            ></mdui-text-field>
          </div>
        </div>
      </template>

      <mdui-divider></mdui-divider>

      <!-- ---------- 分类 ---------- -->
      <div class="row">
        <div class="rt">
          <b>分类</b>
          <span>决定它出现在哪个频道的列表里</span>
        </div>
        <div class="ctrl wrap">
          <mdui-chip
            v-for="c in CATS"
            :key="c.key"
            variant="filter"
            :selected="c.key === form.cat"
            @click="form.cat = c.key"
          >
            <Icon slot="selected-icon" name="check" :stroke-width="2.4" />
            {{ c.label }}
          </mdui-chip>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 标签 ---------- -->
      <div class="row">
        <div class="rt">
          <b>标签<i class="opt">选填</i></b>
          <span>用逗号分隔，最多 8 个</span>
        </div>
        <div class="ctrl">
          <mdui-text-field
            class="tf"
            variant="outlined"
            placeholder="Scratch, 像素风, 单机"
            :value="form.tags"
            @input="form.tags = $event.target.value"
          ></mdui-text-field>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 说明 ---------- -->
      <div class="row is-top">
        <div class="rt">
          <b>作品说明<i class="opt">选填</i></b>
          <span>详情页「说明」那一段，可以写玩法、更新日志</span>
        </div>
        <div class="ctrl">
          <mdui-text-field
            class="tf tf-area"
            variant="outlined"
            rows="6"
            maxlength="4000"
            counter
            placeholder="介绍一下这个作品…"
            :value="form.about"
            @input="form.about = $event.target.value"
          ></mdui-text-field>
        </div>
      </div>

      <mdui-divider></mdui-divider>

      <!-- ---------- 更新策略（仅编辑程序作品） ---------- -->
      <template v-if="isEdit && form.kind === 'app'">
        <mdui-divider></mdui-divider>
        <div class="row">
          <div class="rt">
            <b>版本记录</b>
            <span>
              {{
                verDirty
                  ? '检测到版本号 / 下载链接 / 更新内容有改动，保存后会保留上一版记录'
                  : '版本号、下载链接、更新内容都没变，不会产生新的历史记录'
              }}
            </span>
          </div>
          <div class="ctrl">
            <mdui-checkbox ref="keepEl" :checked="keepHistory" @change="syncKeep">
              保留上一次记录并更新
            </mdui-checkbox>
          </div>
        </div>
      </template>

      <!-- ---------- 提交 ---------- -->
      <div class="row">
        <div class="rt">
          <b>{{ isEdit ? '保存修改' : '提交审核' }}</b>
          <span :class="{ err: !!msg && isErr }">
            {{ msg || footHint }}
          </span>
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

    <!-- 编辑时才能删 -->
    <div v-if="isEdit" class="card">
      <div class="row">
        <div class="rt">
          <b>删除作品</b>
          <span>连同它的评论、点赞、收藏一起清掉，不可恢复</span>
        </div>
        <div class="ctrl">
          <mdui-button variant="text" class="danger" @click="askDelete">删除作品</mdui-button>
        </div>
      </div>
    </div>

    <input ref="fileEl" class="file" type="file" accept="image/*" @change="onCoverPicked" />
    <input ref="iconFileEl" class="file" type="file" accept="image/*" @change="onIconPicked" />
    <input ref="shotFileEl" class="file" type="file" accept="image/*" multiple @change="onShotsPicked" />

    <!-- 删除二次确认 -->
    <mdui-dialog
      class="confirm"
      :open="confirmOpen"
      headline="删除这件作品？"
      description="删除后作品、评论、点赞和收藏都会一起消失，无法恢复。"
      @closed="confirmOpen = false"
    >
      <mdui-button slot="action" variant="text" @click="confirmOpen = false">取消</mdui-button>
      <mdui-button slot="action" variant="filled" class="danger-btn" @click="doDelete">确认删除</mdui-button>
    </mdui-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { api, shrinkImage } from '../api'
import { CATS } from '../utils/cats'

const route = useRoute()
const router = useRouter()

/** 带 ?wid= 就是编辑已有作品 */
const wid = computed(() => String(route.query.wid || ''))
const isEdit = computed(() => !!wid.value)

/* 上传槽位 key：同一个表单里复用同一个 key，重选图片会覆盖旧的 CDN 记录。
   编辑时用 wcover-/wicon-<wid>；新建时 wid 还不存在，用一次性随机 id。 */
const formId = Math.random().toString(36).slice(2, 10)
const coverKey = computed(() => (wid.value ? `wcover-${wid.value}` : `wcover-new-${formId}`))
const iconKey = computed(() => (wid.value ? `wicon-${wid.value}` : `wicon-new-${formId}`))

const form = reactive({
  title: '',
  url: '',
  kind: 'web',
  cover: '',
  icon: '',
  shots: '',
  version: '',
  verlog: '',
  cat: 'game',
  tags: '',
  about: ''
})

const coverImage = ref('') // 本地选的图（data URI），优先于 form.cover
const coverPreview = computed(() => coverImage.value || form.cover)

/* 应用图标：同上，本地图优先于 form.icon */
const iconImage = ref('')
const iconPreview = computed(() => iconImage.value || form.icon)

/* 版本历史：编辑程序作品时，若 版本号/链接/更新内容 有改动就保留上一版记录。
   默认勾选；没改动时后端也不会写历史（自动检测）。 */
const keepHistory = ref(true)
const keepEl = ref(null)
const origVer = ref({ version: '', url: '', verlog: '' })
const verDirty = computed(
  () =>
    form.version !== origVer.value.version ||
    form.url !== origVer.value.url ||
    form.verlog !== origVer.value.verlog
)

function syncKeep(e) {
  // mdui 的 change 事件 target 就是宿主元素；拿不到事件时退回 ref
  const el = (e && e.target) || keepEl.value
  const v = el && el.checked
  if (typeof v === 'boolean') keepHistory.value = v
}

/** 选了「程序」就按应用商店那套来：地址是下载地址，详情页不放 iframe */
const isApp = computed(() => form.kind === 'app')

/** 编辑已有作品时带过来的审核状态，决定「保存之后会发生什么」这句怎么说。
 *  新建时是空串。后端 save() 的规则：rejected 改完自动回 pending，其余保持原样。 */
const editStatus = ref('')
const editNote = ref('')

const kindHint = computed(() =>
  isApp.value
    ? '详情页按应用商店的排版展示（封面 + 屏幕截图 + 说明），不会内嵌运行'
    : '详情页的大图会内嵌这个作品，直接就能玩'
)

const headSub = computed(() => {
  if (isEdit.value) {
    if (editStatus.value === 'rejected') {
      return editNote.value
        ? `这件作品被驳回了（理由：${editNote.value}），改完保存会自动重新排队审核。`
        : '这件作品被驳回了，改完保存会自动重新排队审核。'
    }
    if (editStatus.value === 'pending') return '这件作品还在审核中，保存后会重新排队。'
    return '改完点保存，作品详情页会立刻更新。'
  }
  return isApp.value
    ? '填好下载地址和封面就能提交，屏幕截图、说明、标签都可以先不写。'
    : '填好作品地址就能提交，封面、说明、标签都可以先不写。'
})

const addrHint = computed(() =>
  isApp.value
    ? '程序包（.zip / .exe / .apk…）的下载地址，用户点「下载」就会打开它'
    : '网页作品的 iframe 地址，必须以 http:// 或 https:// 开头'
)

const footHint = computed(() => {
  if (!isEdit.value) return '提交后要等管理员审核，通过后才会在站内展示'
  if (editStatus.value === 'rejected') return '保存后会重新提交审核，通过后才在站内展示'
  if (editStatus.value === 'pending') return '保存后仍要等管理员审核'
  return isApp.value ? '保存后作品详情页会立刻更新' : '保存后可以在作品详情页里试玩'
})

const busy = ref(false)
const msg = ref('')
const isErr = ref(false)

/** 封面图上传统进度：-1 空闲，0~100 上传中 */
const coverPct = ref(-1)
/** 应用图标上传统进度 */
const iconPct = ref(-1)

function flash(text, err = false) {
  msg.value = text
  isErr.value = err
}

/* 分段按钮组：change 事件里从宿主上读 value 最稳 */
const kindEl = ref(null)

function syncKind() {
  const v = kindEl.value && kindEl.value.value
  if (typeof v === 'string' && v) form.kind = v
}

/* ---------- 封面 ---------- */
const fileEl = ref(null)

function pickCover() {
  fileEl.value?.click()
}

/** 手动填了图片地址就当作换封面，把之前选的本地图丢掉，免得两边打架 */
function useCoverUrl(e) {
  form.cover = e.target.value
  if (coverImage.value) coverImage.value = ''
}

async function onCoverPicked(e) {
  const file = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    coverImage.value = await shrinkImage(file, 1280)
    form.cover = ''
  } catch (err) {
    flash(err.message || '读取图片失败', true)
  }
}

/* ---------- 应用图标 ---------- */
const iconFileEl = ref(null)

function pickIcon() {
  iconFileEl.value?.click()
}

function useIconUrl(e) {
  form.icon = e.target.value
  if (iconImage.value) iconImage.value = ''
}

async function onIconPicked(e) {
  const file = e.target.files && e.target.files[0]
  e.target.value = ''
  if (!file) return
  try {
    // 图标是方的，压到 512 就够清晰
    iconImage.value = await shrinkImage(file, 512)
    form.icon = ''
  } catch (err) {
    flash(err.message || '读取图片失败', true)
  }
}

/** 删除封面：本地选的图和已填的地址一起清掉，保存后封面就真的没了 */
function clearCover() {
  coverImage.value = ''
  form.cover = ''
}

/** 删除应用图标：同上 */
function clearIcon() {
  iconImage.value = ''
  form.icon = ''
}

/* ---------- 屏幕截图（可多选，逐张上传后追加到地址列表） ---------- */
const shotFileEl = ref(null)
const shotsPct = ref(-1)

function pickShots() {
  shotFileEl.value?.click()
}

async function onShotsPicked(e) {
  const files = Array.from(e.target.files || [])
  e.target.value = ''
  if (!files.length) return
  shotsPct.value = 0
  try {
    const urls = []
    for (let i = 0; i < files.length; i++) {
      const img = await shrinkImage(files[i], 1600)
      const up = await api.uploadP(
        img,
        (p) => {
          shotsPct.value = Math.round(((i + p / 100) / files.length) * 100)
        },
        'shot',
        `wshot-${wid.value || formId}-${Date.now().toString(36)}-${i}`
      )
      urls.push(up.url)
    }
    const cur = form.shots
      .split(/\s*\n\s*/)
      .map((s) => s.trim())
      .filter(Boolean)
    form.shots = [...cur, ...urls].slice(0, 8).join('\n')
  } catch (err) {
    flash(err.message || '截图上传失败', true)
  } finally {
    shotsPct.value = -1
  }
}

/* ---------- 编辑：先把现有内容填进表单 ----------
   onMounted 和 watch(wid) 共用一份，从 A 作品切到 B 也能重新加载 */
function clearForm() {
  Object.assign(form, {
    title: '',
    url: '',
    kind: 'web',
    cover: '',
    icon: '',
    shots: '',
    version: '',
    verlog: '',
    cat: 'game',
    tags: '',
    about: ''
  })
  coverImage.value = ''
  iconImage.value = ''
  shotsPct.value = -1
  origVer.value = { version: '', url: '', verlog: '' }
  keepHistory.value = true
  editStatus.value = ''
  editNote.value = ''
  flash('')
}

async function loadWork() {
  const id = wid.value
  if (!id) {
    clearForm()
    return
  }
  try {
    const w = await api.work(id)
    form.title = w.title || ''
    form.url = w.url || ''
    form.kind = w.kind === 'app' ? 'app' : 'web'
    form.cover = w.image || ''
    form.icon = w.icon || ''
    form.shots = (w.shots || []).join('\n')
    form.version = w.version || ''
    form.verlog = w.verlog || ''
    form.cat = w.cat || 'game'
    form.tags = (w.tags || []).map((t) => t.name).join(', ')
    form.about = w.about || ''
    editStatus.value = w.status || 'ok'
    editNote.value = w.note || ''
    // 记下原始值，用来「自动检测」版本号 / 链接 / 更新内容有没有变
    origVer.value = { version: w.version || '', url: w.url || '', verlog: w.verlog || '' }
    keepHistory.value = true
    flash('')
  } catch (e) {
    flash(e.message || '作品加载失败', true)
  }
}

onMounted(loadWork)

/* ---------- 提交 ---------- */
function tagsOf(text) {
  return text
    .split(/[,，\n]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((name) => ({ name, color: '' }))
}

async function submit() {
  if (busy.value) return

  const title = form.title.trim()
  if (!title) return flash('标题不能为空', true)

  const url = form.url.trim()
  const what = isApp.value ? '下载地址' : '作品地址'
  if (!url) return flash(`请填写${what}`, true)
  if (!/^https?:\/\//i.test(url)) return flash(`${what}要以 http:// 或 https:// 开头`, true)

  busy.value = true
  flash('')
  try {
    // 选了本地封面图就先带进度上传，拿回 /files 地址再提交（避免把几 MB 的
    // data URI 直接塞进投稿请求里，也能显示真实上传百分比）
    let cover = form.cover.trim()
    if (coverImage.value) {
      coverPct.value = 0
      const up = await api.uploadP(coverImage.value, (p) => {
        coverPct.value = p
      }, 'cover', coverKey.value)
      cover = up.url
    }

    // 应用图标：同封面，本地图先带进度上传再拿回 /files 地址
    let icon = form.icon.trim()
    if (iconImage.value) {
      iconPct.value = 0
      const up = await api.uploadP(iconImage.value, (p) => {
        iconPct.value = p
      }, 'icon', iconKey.value)
      icon = up.url
    }

    const payload = {
      title,
      url,
      kind: form.kind,
      cat: form.cat,
      about: form.about,
      cover,
      coverImage: undefined,
      icon,
      iconImage: undefined,
      version: form.version.trim(),
      verlog: form.verlog.trim(),
      keepHistory: keepHistory.value,
      shots: form.shots
        .split(/\s*\n\s*/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 8),
      tags: tagsOf(form.tags)
    }

    const w = isEdit.value
      ? await api.saveWork({ ...payload, wid: wid.value })
      : await api.createWork(payload)
    // 投稿（新建）成功后直接回首页，避免还停在表单上、多点几次重复提交；
    // 编辑则回到作品详情页。两种情况下按钮都已是 :disabled，重复点击不会重复提交。
    if (isEdit.value) router.replace(`/work/${w.wid}`)
    else router.replace('/')
  } catch (e) {
    flash(e.message || '提交失败', true)
  } finally {
    busy.value = false
    coverPct.value = -1
    iconPct.value = -1
    shotsPct.value = -1
  }
}

function cancel() {
  if (isEdit.value) router.push(`/work/${wid.value}`)
  else router.back()
}

/* ---------- 删除 ---------- */
const confirmOpen = ref(false)

function askDelete() {
  confirmOpen.value = true
}

async function doDelete() {
  confirmOpen.value = false
  try {
    await api.delWork(wid.value)
    router.replace('/library')
  } catch (e) {
    flash(e.message || '删除失败', true)
  }
}

/* 从别的作品切过来（或退回新建）时把状态清干净再加载 */
watch(wid, loadWork)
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
  color: rgb(var(--mdui-color-on-surface-variant));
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

/* 多行控件那一行：标签顶对齐，不然说明文字会跟着飘到中间 */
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

.ctrl.wrap {
  flex-wrap: wrap;
  justify-content: flex-start;
}

/* 一个行里塞两个控件（封面预览 + 地址框）时竖着排 */
.ctrl.col {
  flex-direction: column;
  align-items: flex-end;
  justify-content: center;
  gap: 10px;
}

/* 封面上传进度条 */
.cov-prog {
  width: 100%;
  max-width: 480px;
  margin-top: 10px;
  --shape-corner: 999px;
}

.cover-line {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

/* 「删除图片」：文字按钮走错误色，和「删除作品」一致 */
.del-img {
  color: rgb(var(--mdui-color-error));
}

/* 「选填」小标 */
.rt b .opt {
  margin-left: 6px;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  font-style: normal;
  vertical-align: 1px;
  color: rgb(var(--mdui-color-on-surface-variant));
  background: rgb(var(--mdui-color-surface-container-high));
}

.ctrl mdui-button {
  --shape-corner: 9px;
}

/* ---------- 控件 ---------- */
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

/* 多行：高度交给 rows，别被上面那条 40px 压死 */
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

/* 封面预览 */
.thumb {
  width: 96px;
  height: 54px;
  flex: none;
  display: grid;
  place-items: center;
  border-radius: 8px;
  overflow: hidden;
  background: rgb(var(--mdui-color-surface-container));
  color: rgb(var(--mdui-color-on-surface-variant));
}

.thumb img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* 应用图标是方的，别用 16:9 的缩略图比例 */
.thumb.is-square {
  width: 56px;
  height: 56px;
  border-radius: 12px;
}

.thumb-ico {
  font-size: 20px;
}

.go {
  --shape-corner: 9px;
}

.danger {
  color: rgb(var(--mdui-color-error));
}

.danger-btn {
  --shape-corner: 9px;
  --mdui-color-primary: var(--mdui-color-error);
  --mdui-color-on-primary: var(--mdui-color-on-error);
}

.err {
  color: rgb(var(--mdui-color-error));
}

.confirm {
  --shape-corner: 20px;
}

.file {
  display: none;
}
</style>
