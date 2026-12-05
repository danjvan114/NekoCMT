<template>
  <div class="page">
    <!-- 左侧：设置分类 -->
    <aside class="side">
      <h2 class="side-title">设置</h2>

      <nav class="cats">
        <button
          v-for="s in SECTIONS"
          :key="s.key"
          class="cat"
          :class="{ on: s.key === sec }"
          type="button"
          @click="sec = s.key"
        >
          <Icon class="cat-ico" :name="s.icon" />
          {{ s.label }}
        </button>
      </nav>
    </aside>

    <!-- 右侧：设置项 -->
    <section class="content">
      <h2 class="content-title">{{ current.label }}</h2>

      <!-- ===================== 账号 ===================== -->
      <template v-if="sec === 'account'">
        <div class="card">
          <!-- 绑了用户中心的账号：昵称/头像/邮箱以那边为准，这里给个明确说明，
               免得用户改完发现没用 -->
          <template v-if="locked">
            <div class="notice">
              <Icon class="notice-ico" name="info" />
              <span>
                修改基础信息，请打开<b>Neko 用户中心</b>以继续
              </span>
              <mi-btn class="notice-btn" variant="text" size="sm" shape="rounded" @click="openCenter">
                打开
              </mi-btn>
            </div>
            <i class="div"></i>
          </template>

          <div class="row" style="display:none">
            <div class="rt">
              <b>头像</b>
              <span v-if="locked">来自用户中心</span>
              <span v-else>建议使用正方形图片，至少 200 × 200</span>
            </div>
            <div class="ctrl">
              <span class="ava" aria-hidden="true">
                <img v-if="user && user.avatar" :src="user.avatar" alt="" />
                <template v-else>{{ avatarChar }}</template>
              </span>
              <mi-btn v-if="locked" variant="outline" size="sm" @click="openCenter">去用户中心</mi-btn>
              <mi-btn v-else variant="outline" size="sm" @click="pickAvatar">更换头像</mi-btn>
            </div>
          </div>

          <mi-progress v-if="upField === 'avatar'" class="up-prog" :value="upPct" />

          <i class="div"></i>

          <div class="row">
            <div class="rt">
              <b>头图</b>
              <span>个人主页顶部那张，建议 3:1 的宽图</span>
            </div>
            <div class="ctrl">
              <mi-btn variant="outline" size="sm" @click="pickCover">
                {{ user && user.cover ? '更换头图' : '上传头图' }}
              </mi-btn>
              <mi-btn
                v-if="user && user.cover"
                variant="text"
                size="sm"
                class="danger"
                @click="delCover"
              >
                删除头图
              </mi-btn>
            </div>
          </div>

          <mi-progress v-if="upField === 'cover'" class="up-prog" :value="upPct" />

          <i class="div"></i>

          <div class="row" style="display:none">
            <div class="rt">
              <b>
                昵称
                <span v-if="locked" class="lock">用户中心</span>
              </b>
              <span v-if="locked">来自用户中心，不能在这里修改</span>
              <span v-else>其他人看到的名字</span>
            </div>
            <div class="ctrl">
              <mi-input
                v-model="form.nick"
                class="tf"
                maxlength="24"
                :disabled="locked"
              />
            </div>
          </div>

          <template v-if="locked">
            <i class="div"></i>

            <div class="row" style="display:none">
              <div class="rt">
                <b>
                  邮箱
                  <span class="lock">用户中心</span>
                </b>
                <span>只有你自己看得到</span>
              </div>
              <div class="ctrl">
                <code class="uid">{{ (user && user.mail) || '未提供' }}</code>
              </div>
            </div>
          </template>

          <i class="div"></i>

          <div class="row">
            <div class="rt">
              <b>个性签名</b>
              <span>展示在个人主页名字下面</span>
            </div>
            <div class="ctrl">
              <mi-input
                v-model="form.sign"
                class="tf"
                maxlength="80"
                placeholder="这个人还没有填写个性签名。"
              />
            </div>
          </div>

          <i class="div"></i>

          <div class="row is-top">
            <div class="rt">
              <b>个人主页正文</b>
              <span>个人主页「主页」页签里的自我介绍</span>
            </div>
            <div class="ctrl">
              <textarea
                v-model="form.intro"
                class="ta"
                rows="5"
                maxlength="4000"
                placeholder="写点什么介绍自己…"
              ></textarea>
            </div>
          </div>

          <i class="div"></i>

          <div class="row">
            <div class="rt">
              <b>UID</b>
              <span>账号唯一标识，不可修改</span>
            </div>
            <div class="ctrl">
              <code class="uid">{{ user ? user.uid : '—' }}</code>
            </div>
          </div>

          <i class="div"></i>

          <div class="row">
            <div class="rt">
              <b>保存修改</b>
              <span :class="{ err: !!saveErr }">{{ saveMsg || saveHint }}</span>
            </div>
            <div class="ctrl">
              <mi-btn class="save" :disabled="saving" @click="saveProfile">
                {{ saving ? '保存中…' : '保存修改' }}
              </mi-btn>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="row">
            <div class="rt">
              <b>退出登录</b>
              <span>退出后需要重新输入账号密码</span>
            </div>
            <div class="ctrl">
              <mi-btn variant="text" class="danger" @click="doLogout">退出登录</mi-btn>
            </div>
          </div>
        </div>

        <!-- 选图用原生 input，藏起来由上面的按钮触发 -->
        <input ref="avatarInput" class="file" type="file" accept="image/*" @change="onAvatarPicked" />
        <input ref="coverInput" class="file" type="file" accept="image/*" @change="onCoverPicked" />
      </template>

      <!-- ===================== 外观 ===================== -->
      <template v-else-if="sec === 'appearance'">
        <div class="card">
          <div class="row">
            <div class="rt">
              <b>主题</b>
              <span>跟随系统会随操作系统的深浅色切换</span>
            </div>
            <div class="ctrl">
              <mi-segmented
                class="seg"
                :model-value="theme"
                :items="THEME_ITEMS"
                @change="setTheme"
              />
            </div>
          </div>

          <i class="div"></i>

          <div class="row">
            <div class="rt">
              <b>主题色</b>
              <span>用于按钮、选中态等强调元素</span>
            </div>
            <div class="ctrl">
              <div class="swatches">
                <button
                  v-for="c in COLORS"
                  :key="c.hex"
                  class="sw"
                  :class="{ active: color === c.hex }"
                  :style="{ background: c.hex }"
                  :title="c.name"
                  :aria-label="c.name"
                  type="button"
                  @click="setColor(c.hex)"
                ></button>

                <button
                  class="sw reset"
                  :class="{ active: color === DEFAULT_SEED }"
                  type="button"
                  @click="setColor(DEFAULT_SEED)"
                >
                  默认
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <template v-for="(t, i) in TOGGLES.appearance" :key="t.key">
            <i v-if="i" class="div"></i>
            <div class="row">
              <div class="rt">
                <b>{{ t.title }}</b>
                <span>{{ t.desc }}</span>
              </div>
              <div class="ctrl">
                <label class="tgl">
                  <input
                    type="checkbox"
                    :checked="on[t.key]"
                    @change="on[t.key] = $event.target.checked"
                  />
                  <i class="tgl-track"><i class="tgl-dot"></i></i>
                </label>
              </div>
            </div>
          </template>
        </div>
      </template>

    </section>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch } from 'vue'
import Icon from '../components/Icon.vue'
import { useTheme, DEFAULT_SEED } from '../composables/useTheme'
import { loadPrefs, mergePrefs, savePrefs } from '../composables/usePrefs'
import { useSession } from '../composables/useSession'
import { api, shrinkImage } from '../api'

/* ===================== 分类 ===================== */
const SECTIONS = [
  { key: 'account', label: '账号', icon: 'user' },
  { key: 'appearance', label: '外观', icon: 'palette' }
]

const sec = ref('account')
const current = computed(() => SECTIONS.find((s) => s.key === sec.value) || SECTIONS[0])

/* ===================== 账号表单 =====================
   登录态来自全局会话，进页面时把当前资料填进表单。
   改完点「保存修改」走 POST /api/user/save。 */
const { user, avatarChar, patchUser, askLogout } = useSession()

/* 绑了用户中心的账号：昵称 / 头像 / 邮箱都由那边说了算，本地是只读的。
   后端也会拦（传上去直接丢掉 / 403），这里只是别让人白改一通。 */
const locked = computed(() => !!(user.value && user.value.sso))

const saveHint = computed(() =>
  locked.value
    ? '签名、主页正文改完要点这里（昵称和头像由用户中心管理）'
    : '昵称、签名、主页正文改完要点这里'
)

/** 用户中心的地址（只在服务端配置里，前端拿一次缓存着） */
const centerHost = ref('')

function openCenter() {
  if (centerHost.value) window.open(centerHost.value, '_blank', 'noopener')
  else flash('暂时拿不到用户中心地址，稍后再试', true)
}

const form = reactive({ nick: '', sign: '', intro: '' })
const saving = ref(false)
const saveMsg = ref('')
const saveErr = ref(false)

/* 会话是异步拉回来的，回来后（以及每次资料变更后）同步一次表单 */
watch(
  () => user.value,
  (u) => {
    if (!u) return
    form.nick = u.nick || ''
    form.sign = u.sign || ''
    form.intro = u.intro || ''
  },
  { immediate: true }
)

function flash(msg, isErr = false) {
  saveMsg.value = msg
  saveErr.value = isErr
}

async function saveProfile() {
  if (!form.nick.trim()) {
    flash('昵称不能为空', true)
    return
  }
  saving.value = true
  try {
    const r = await api.saveUser({ nick: form.nick, sign: form.sign, intro: form.intro })
    patchUser(r.user)
    flash('已保存')
  } catch (e) {
    flash(e.message || '保存失败', true)
  } finally {
    saving.value = false
  }
}

/* ---------- 头像 / 头图 ---------- */
const avatarInput = ref(null)
const coverInput = ref(null)

function pickAvatar() {
  avatarInput.value?.click()
}

function pickCover() {
  coverInput.value?.click()
}

/** 删除头图：后端 user/save 支持 cover 传空串来清掉 */
async function delCover() {
  if (saving.value) return
  saving.value = true
  try {
    const r = await api.saveUser({ cover: '' })
    patchUser(r.user)
    flash('头图已删除')
  } catch (e) {
    flash(e.message || '删除失败', true)
  } finally {
    saving.value = false
  }
}

/** 传图前先压一遍，几 MB 的原图直接砸上去太浪费。
 *  上传走带进度回调的接口，旁边那条进度条实时显示百分比。 */
const upField = ref('') // 正在上传的字段：'' / 'avatar' / 'cover'
const upPct = ref(0) // 0~100

async function upload(e, send, max, field) {
  const file = e.target.files && e.target.files[0]
  e.target.value = '' // 清掉，同一个文件再选一次也能触发 change
  if (!file) return

  saving.value = true
  upField.value = field
  upPct.value = 0
  try {
    const image = await shrinkImage(file, max)
    const r = await send(image, (p) => {
      upPct.value = p
    })
    patchUser({ [field]: r[field] })
    flash(field === 'avatar' ? '头像已更新' : '头图已更新')
  } catch (err) {
    flash(err.message || '上传失败', true)
  } finally {
    upField.value = ''
    saving.value = false
  }
}

const onAvatarPicked = (e) => upload(e, api.setAvatarP, 512, 'avatar')
const onCoverPicked = (e) => upload(e, api.setCoverP, 1600, 'cover')

function doLogout() {
  askLogout()
}

/* ===================== 外观 =====================
   主题 / 主题色走 useTheme()，和顶栏那个月亮按钮是同一份状态 */
const { theme, color, setTheme, setColor } = useTheme()

const THEME_ITEMS = [
  { key: 'light', label: '浅色' },
  { key: 'dark', label: '深色' },
  { key: 'auto', label: '跟随系统' }
]

const COLORS = [
  { name: '默认绿', hex: DEFAULT_SEED },
  { name: '蓝', hex: '#0061a4' },
  { name: '紫', hex: '#6750a4' },
  { name: '青绿', hex: '#00696d' },
  { name: '橙', hex: '#8b5000' },
  { name: '红', hex: '#a73a3a' },
  { name: '粉', hex: '#8c4a60' },
  { name: '靛', hex: '#4a5c92' }
]

/* ===================== 开关项 =====================
   加开关：往数组里加一条，并在 on 里补一个默认值即可。 */
const TOGGLES = {
  appearance: [
    { key: 'compact', title: '紧凑模式', desc: '减小列表与卡片之间的间距' },
    { key: 'shadow', title: '卡片阴影', desc: '给卡片加一层投影，层次更明显' },
    { key: 'motion', title: '界面动效', desc: '关闭后减少过渡与涟漪动画' }
  ]
}

/** 开关的默认值。存过的话由 mergePrefs() 盖上去（见下面 on 的初始化） */
const PREFS_DEFAULT = {
  compact: false,
  shadow: true,
  motion: true
}

const on = reactive(mergePrefs(PREFS_DEFAULT, loadPrefs()))

/* 改一个开关就落盘一次。开关就十几个、值都是布尔，不用做防抖 */
watch(on, () => savePrefs({ ...on }), { deep: true })

/* 会话是异步回来的，所以监听而不是在 onMounted 里直接判断 */
watch(
  locked,
  async (v) => {
    if (!v || centerHost.value) return
    try {
      centerHost.value = (await api.ssoConfig()).host
    } catch {
      /* 拿不到就不显示跳转，不影响别的 */
    }
  },
  { immediate: true }
)
</script>

<style scoped>
.page {
  display: flex;
  align-items: flex-start;
  min-height: 100%;
  max-width: 1120px;
  margin: 0 auto;
}

/* ---------- 左侧分类 ----------
   不再给侧栏铺一块白底：它比内容矮，白块悬在背景图上会显得断掉。
   现在侧栏透明、只留一排胶囊按钮，和右边的卡片在同一层背景上。 */
.side {
  position: sticky;
  top: 0;
  width: 208px;
  flex: none;
  align-self: flex-start;
  padding: 18px 10px 28px 10px;
}

.side-title {
  margin: 0 0 12px 12px;
  font-size: 18px;
  font-weight: 700;
  color: var(--mi-color-on-surface);
}

.cats {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.cat {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 0 12px;
  height: 42px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--mi-color-on-surface-variant);
  font-family: inherit;
  font-size: 14px;
  text-align: left;
  cursor: pointer;
  transition: background var(--mi-dur-fast), color var(--mi-dur-fast);
}

.cat:hover {
  background: var(--mi-color-surface-container);
  color: var(--mi-color-on-surface);
}

.cat.on {
  background: var(--mi-color-primary-container);
  color: var(--mi-color-on-primary-container);
  font-weight: 600;
}

.cat-ico {
  font-size: 18px;
  flex: none;
}

/* ---------- 右侧内容 ---------- */
.content {
  flex: 1;
  min-width: 0;
  max-width: 900px;
  padding: 18px 22px 48px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.content-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--mi-color-on-surface);
}

.card {
  border: 1px solid var(--mi-color-outline-variant);
  border-radius: 14px;
  background: var(--mi-color-surface);
  overflow: hidden;
}

/* 一行设置项：左边标题+说明，右边控件 */
.row {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 14px 18px;
}

/* 行间分隔线：贴满卡片宽度 */
.div {
  display: block;
  height: 1px;
  background: var(--mi-color-outline-variant);
}

/* 头像 / 头图上传时的进度条 */
.up-prog {
  margin: 0 18px;
}

/* 内容偏上的行（多行输入框） */
.row.is-top {
  align-items: flex-start;
}

.rt {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.rt b {
  font-size: 14px;
  font-weight: 600;
  color: var(--mi-color-on-surface);
}

.rt span {
  font-size: 12px;
  line-height: 1.5;
  color: var(--mi-color-on-surface-variant);
}

/* 「用户中心」小标签：贴在字段名后面，一眼看出这条不归本站管 */
.lock {
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--mi-color-surface-container);
  color: var(--mi-color-on-surface-variant);
  font-size: 11px;
  font-weight: 600;
  vertical-align: 1px;
}

/* 账号卡片顶部的说明条 */
.notice {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  background: var(--mi-color-surface-container);
  font-size: 13px;
  line-height: 1.6;
  color: var(--mi-color-on-surface-variant);
}

.notice-ico {
  font-size: 18px;
  flex: none;
  color: var(--mi-color-primary);
}

.notice b {
  color: var(--mi-color-on-surface);
}

.notice-btn {
  margin-left: auto;
  flex: none;
}

.ctrl {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
}

/* ---------- 控件 ---------- */
.ava {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: var(--mi-color-primary);
  color: var(--mi-color-on-primary);
  font-size: 17px;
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

/* 退出登录：只用文字变体 + 错误色 */
.danger {
  color: var(--mi-color-error);
}

/* 输入框宽度（高度 / 圆角由 mi-input 自己管） */
.tf {
  width: 300px;
}

/* 多行正文：和 mi-input 同一套边框 / 底色，只是能换行 */
.ta {
  width: 300px;
  padding: 10px 12px;
  border: 1px solid var(--mi-color-outline-variant);
  border-radius: 10px;
  background: var(--mi-color-surface-low);
  color: var(--mi-color-on-surface);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.6;
  resize: vertical;
}

.ta:focus {
  outline: none;
  border-color: var(--mi-color-primary);
}

/* 开关：MD3 轨道 + 圆点，纯 CSS，不依赖组件库 */
.tgl {
  position: relative;
  display: inline-flex;
  flex: none;
  cursor: pointer;
}

.tgl input {
  position: absolute;
  inset: 0;
  opacity: 0;
  margin: 0;
  cursor: pointer;
}

.tgl-track {
  display: block;
  width: 52px;
  height: 32px;
  border: 2px solid var(--mi-color-outline);
  border-radius: 999px;
  background: var(--mi-color-surface-container);
  transition: background var(--mi-dur-fast), border-color var(--mi-dur-fast);
}

.tgl-dot {
  display: block;
  width: 16px;
  height: 16px;
  margin: 6px;
  border-radius: 50%;
  background: var(--mi-color-outline);
  transition: transform var(--mi-dur), background var(--mi-dur-fast);
}

.tgl input:checked + .tgl-track {
  border-color: var(--mi-color-primary);
  background: var(--mi-color-primary);
}

.tgl input:checked + .tgl-track .tgl-dot {
  background: var(--mi-color-on-primary);
  transform: translateX(20px);
}

.tgl input:focus-visible + .tgl-track {
  outline: 2px solid var(--mi-color-primary);
  outline-offset: 2px;
}

/* 选图的 input 藏起来，由「更换头像 / 更换头图」按钮触发 */
.file {
  display: none;
}

/* 保存结果提示 */
.err {
  color: var(--mi-color-error);
}

.save {
  min-width: 96px;
}

.uid,
.path {
  padding: 5px 10px;
  border-radius: 7px;
  background: var(--mi-color-surface-container);
  color: var(--mi-color-on-surface-variant);
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 13px;
}

/* 主题色色板 */
.swatches {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sw {
  width: 28px;
  height: 28px;
  padding: 0;
  border: 2px solid transparent;
  border-radius: 50%;
  cursor: pointer;
  transition: box-shadow 0.15s, transform 0.15s;
}

.sw:hover {
  transform: scale(1.08);
}

/* 选中的圈：用 box-shadow 而不是 border，色块本身不会变形 */
.sw.active {
  box-shadow: 0 0 0 2px var(--mi-color-surface), 0 0 0 4px var(--mi-color-on-surface);
}

.sw.reset {
  width: auto;
  height: 28px;
  padding: 0 12px;
  border: 1px solid var(--mi-color-outline);
  border-radius: 14px;
  background: transparent;
  color: var(--mi-color-on-surface);
  font-size: 12px;
  font-family: inherit;
}

.footnote {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--mi-color-on-surface-variant);
}
</style>
