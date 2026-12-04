<template>
  <div class="page">
    <!-- 左侧：设置分类（mdui 的 list / list-item） -->
    <aside class="side">
      <h2 class="side-title">设置</h2>

      <mdui-list class="cats">
        <mdui-list-item
          v-for="s in SECTIONS"
          :key="s.key"
          rounded
          :active="s.key === sec"
          @click="sec = s.key"
        >
          <Icon slot="icon" :name="s.icon" class="cat-ico" />
          {{ s.label }}
        </mdui-list-item>
      </mdui-list>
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
              <mdui-button variant="text" class="notice-btn" @click="openCenter">打开</mdui-button>
            </div>
            <mdui-divider></mdui-divider>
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
              <mdui-button v-if="locked" variant="outlined" @click="openCenter">去用户中心</mdui-button>
              <mdui-button v-else variant="outlined" @click="pickAvatar">更换头像</mdui-button>
            </div>
          </div>

          <mdui-linear-progress
            v-if="upField === 'avatar'"
            class="up-prog"
            :value="upPct / 100"
          ></mdui-linear-progress>

          <mdui-divider></mdui-divider>

          <div class="row">
            <div class="rt">
              <b>头图</b>
              <span>个人主页顶部那张，建议 3:1 的宽图</span>
            </div>
            <div class="ctrl">
              <mdui-button variant="outlined" @click="pickCover">
                {{ user && user.cover ? '更换头图' : '上传头图' }}
              </mdui-button>
              <mdui-button
                v-if="user && user.cover"
                variant="text"
                class="danger"
                @click="delCover"
              >
                删除头图
              </mdui-button>
            </div>
          </div>

          <mdui-linear-progress
            v-if="upField === 'cover'"
            class="up-prog"
            :value="upPct / 100"
          ></mdui-linear-progress>

          <mdui-divider></mdui-divider>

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
              <mdui-text-field
                class="tf"
                variant="outlined"
                maxlength="24"
                :disabled="locked"
                :value="form.nick"
                @input="form.nick = $event.target.value"
              ></mdui-text-field>
            </div>
          </div>

          <template v-if="locked">
            <mdui-divider></mdui-divider>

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

          <mdui-divider></mdui-divider>

          <div class="row">
            <div class="rt">
              <b>个性签名</b>
              <span>展示在个人主页名字下面</span>
            </div>
            <div class="ctrl">
              <mdui-text-field
                class="tf"
                variant="outlined"
                maxlength="80"
                placeholder="这个人还没有填写个性签名。"
                :value="form.sign"
                @input="form.sign = $event.target.value"
              ></mdui-text-field>
            </div>
          </div>

          <mdui-divider></mdui-divider>

          <div class="row">
            <div class="rt">
              <b>个人主页正文</b>
              <span>个人主页「主页」页签里的自我介绍</span>
            </div>
            <div class="ctrl">
              <mdui-text-field
                class="tf tf-area"
                variant="outlined"
                rows="5"
                maxlength="4000"
                counter
                placeholder="写点什么介绍自己…"
                :value="form.intro"
                @input="form.intro = $event.target.value"
              ></mdui-text-field>
            </div>
          </div>

          <mdui-divider></mdui-divider>

          <div class="row">
            <div class="rt">
              <b>UID</b>
              <span>账号唯一标识，不可修改</span>
            </div>
            <div class="ctrl">
              <code class="uid">{{ user ? user.uid : '—' }}</code>
            </div>
          </div>

          <mdui-divider></mdui-divider>

          <div class="row">
            <div class="rt">
              <b>保存修改</b>
              <span :class="{ err: !!saveErr }">{{ saveMsg || saveHint }}</span>
            </div>
            <div class="ctrl">
              <mdui-button variant="filled" class="save" :disabled="saving" @click="saveProfile">
                {{ saving ? '保存中…' : '保存修改' }}
              </mdui-button>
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
              <mdui-button variant="text" class="danger" @click="doLogout">退出登录</mdui-button>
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
              <mdui-segmented-button-group
                ref="themeGroup"
                class="seg"
                selects="single"
                :value="theme"
                @change="onThemePick"
              >
                <mdui-segmented-button v-for="t in THEMES" :key="t.key" :value="t.key">
                  {{ t.label }}
                </mdui-segmented-button>
              </mdui-segmented-button-group>
            </div>
          </div>

          <mdui-divider></mdui-divider>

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
            <mdui-divider v-if="i"></mdui-divider>
            <div class="row">
              <div class="rt">
                <b>{{ t.title }}</b>
                <span>{{ t.desc }}</span>
              </div>
              <div class="ctrl">
                <mdui-switch
                  :checked="on[t.key]"
                  @change="on[t.key] = $event.target.checked"
                ></mdui-switch>
              </div>
            </div>
          </template>
        </div>
      </template>

      <!-- ===================== 通知 ===================== -->
      <template v-else-if="sec === 'notice'">
        <div class="card">
          <template v-for="(t, i) in TOGGLES.notice" :key="t.key">
            <mdui-divider v-if="i"></mdui-divider>
            <div class="row">
              <div class="rt">
                <b>{{ t.title }}</b>
                <span>{{ t.desc }}</span>
              </div>
              <div class="ctrl">
                <mdui-switch
                  :checked="on[t.key]"
                  @change="on[t.key] = $event.target.checked"
                ></mdui-switch>
              </div>
            </div>
          </template>
        </div>
      </template>

      <!-- ===================== 下载 ===================== -->
      <template v-else-if="sec === 'download'">
        <div class="card">
          <div class="row">
            <div class="rt">
              <b>下载目录</b>
              <span>文件默认保存到这里</span>
            </div>
            <div class="ctrl">
              <code class="path">{{ DOWNLOAD_DIR }}</code>
              <mdui-button variant="outlined" @click="act('更改下载目录')">更改</mdui-button>
            </div>
          </div>

          <mdui-divider></mdui-divider>

          <div class="row">
            <div class="rt">
              <b>同时下载数</b>
              <span>同时进行的下载任务上限</span>
            </div>
            <div class="ctrl">
              <mdui-segmented-button-group
                ref="concGroup"
                class="seg"
                selects="single"
                :value="concurrent"
                @change="onConcPick"
              >
                <mdui-segmented-button v-for="n in CONCURRENT" :key="n" :value="n">
                  {{ n }}
                </mdui-segmented-button>
              </mdui-segmented-button-group>
            </div>
          </div>
        </div>

        <div class="card">
          <template v-for="(t, i) in TOGGLES.download" :key="t.key">
            <mdui-divider v-if="i"></mdui-divider>
            <div class="row">
              <div class="rt">
                <b>{{ t.title }}</b>
                <span>{{ t.desc }}</span>
              </div>
              <div class="ctrl">
                <mdui-switch
                  :checked="on[t.key]"
                  @change="on[t.key] = $event.target.checked"
                ></mdui-switch>
              </div>
            </div>
          </template>
        </div>
      </template>

      <!-- ===================== 隐私 ===================== -->
      <template v-else-if="sec === 'privacy'">
        <div class="card">
          <template v-for="(t, i) in TOGGLES.privacy" :key="t.key">
            <mdui-divider v-if="i"></mdui-divider>
            <div class="row">
              <div class="rt">
                <b>{{ t.title }}</b>
                <span>{{ t.desc }}</span>
              </div>
              <div class="ctrl">
                <mdui-switch
                  :checked="on[t.key]"
                  @change="on[t.key] = $event.target.checked"
                ></mdui-switch>
              </div>
            </div>
          </template>
        </div>
      </template>
    </section>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import { useTheme, DEFAULT_SEED } from '../composables/useTheme'
import { loadPrefs, mergePrefs, savePrefs } from '../composables/usePrefs'
import { useSession } from '../composables/useSession'
import { api, shrinkImage } from '../api'

const router = useRouter()

/* ===================== 分类 ===================== */
const SECTIONS = [
  { key: 'account', label: '账号', icon: 'user' },
  { key: 'appearance', label: '外观', icon: 'palette' },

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

const THEMES = [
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

/* 分段按钮组：值从组件上读回来（change 事件里最稳的是拿宿主元素的 value） */
const themeGroup = ref(null)
const concGroup = ref(null)

function onThemePick() {
  const v = themeGroup.value?.value
  if (typeof v === 'string' && v) setTheme(v)
}

/* ===================== 开关项 =====================
   加开关：往对应数组里加一条，并在 on 里补一个默认值即可。 */
const TOGGLES = {
  appearance: [
    { key: 'compact', title: '紧凑模式', desc: '减小列表与卡片之间的间距' },
    { key: 'shadow', title: '卡片阴影', desc: '给卡片加一层投影，层次更明显' },
    { key: 'motion', title: '界面动效', desc: '关闭后减少过渡与涟漪动画' }
  ],
  notice: [
    { key: 'nLike', title: '点赞', desc: '有人赞了你的作品时通知你' },
    { key: 'nComment', title: '评论与回复', desc: '有人评论或回复你时通知你' },
    { key: 'nFollow', title: '新的关注', desc: '有人关注你时通知你' },
    { key: 'nDynamic', title: '关注动态', desc: '你关注的人发布新内容时通知你' },
    { key: 'nSystem', title: '系统通知', desc: '平台公告与账号安全提醒' },
    { key: 'nDnd', title: '免打扰', desc: '22:00 - 08:00 之间不推送通知' }
  ],
  download: [
    { key: 'dAutoOpen', title: '下载完成后自动打开', desc: '仅对单个文件生效' },
    { key: 'dKeepLog', title: '保留下载记录', desc: '关闭后下载列表会被清空' }
  ],
  privacy: [
    { key: 'pPublicProfile', title: '公开个人主页', desc: '关闭后只有你自己能看到主页' },
    { key: 'pShowFollow', title: '公开关注列表', desc: '其他人可以看到你关注了谁' },
    { key: 'pShowFav', title: '公开收藏', desc: '其他人可以看到你收藏的作品' },
    { key: 'pSearchable', title: '允许被搜索到', desc: '可以通过昵称或 UID 搜到你' }
  ]
}

/** 开关的默认值。存过的话由 mergePrefs() 盖上去（见下面 on 的初始化） */
const PREFS_DEFAULT = {
  compact: false,
  shadow: true,
  motion: true,
  nLike: true,
  nComment: true,
  nFollow: true,
  nDynamic: true,
  nSystem: true,
  nDnd: false,
  dAutoOpen: false,
  dKeepLog: true,
  pPublicProfile: true,
  pShowFollow: true,
  pShowFav: false,
  pSearchable: true
}

const on = reactive(mergePrefs(PREFS_DEFAULT, loadPrefs()))

/* 改一个开关就落盘一次。开关就十几个、值都是布尔，不用做防抖 */
watch(on, () => savePrefs({ ...on }), { deep: true })

/* ===================== 下载 ===================== */
const DOWNLOAD_DIR = 'D:\\KeHub\\Downloads'
const CONCURRENT = ['1', '2', '3', '5']
const concurrent = ref('3')

function onConcPick() {
  const v = concGroup.value?.value
  if (typeof v === 'string' && v) concurrent.value = v
}

/* ===================== 关于已移除（版本 / 检查更新 / 开源许可为花架子） ===================== */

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

/* ---------- 操作 ---------- */
function act(what) {
  console.log('[settings]', what)
}
</script>

<style scoped>
.page {
  display: flex;
  align-items: flex-start;
  min-height: 100%;
}

/* ---------- 左侧分类 ---------- */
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
  color: rgb(var(--mdui-color-on-surface));
}

.card {
  border: 1px solid rgb(var(--mdui-color-outline-variant));
  border-radius: 14px;
  background: rgb(var(--mdui-color-surface));
  overflow: hidden;
}

/* 一行设置项：左边标题+说明，右边控件 */
.row {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 14px 18px;
}

/* 头像 / 头图上传时的进度条（mdui 组件，直接铺满卡片宽度） */
.up-prog {
  margin: 0 18px;
  --shape-corner: 999px;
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
  color: rgb(var(--mdui-color-on-surface));
}

.rt span {
  font-size: 12px;
  line-height: 1.5;
  color: rgb(var(--mdui-color-on-surface-variant));
}

/* 「用户中心」小标签：贴在字段名后面，一眼看出这条不归本站管 */
.lock {
  margin-left: 6px;
  padding: 1px 7px;
  border-radius: 5px;
  background: rgb(var(--mdui-color-tertiary-container));
  color: rgb(var(--mdui-color-on-tertiary-container));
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
  background: rgb(var(--mdui-color-surface-container));
  font-size: 13px;
  line-height: 1.6;
  color: rgb(var(--mdui-color-on-surface-variant));
}

.notice-ico {
  font-size: 18px;
  flex: none;
  color: rgb(var(--mdui-color-primary));
}

.notice b {
  color: rgb(var(--mdui-color-on-surface));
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

/* mdui 组件的圆角是组件级变量（不带 mdui- 前缀），直接覆盖 */
.ctrl mdui-button {
  --shape-corner: 9px;
}

/* ---------- 控件 ---------- */
.ava {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  overflow: hidden;
  background: rgb(var(--mdui-color-primary));
  color: rgb(var(--mdui-color-on-primary));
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

/* 退出登录：mdui-button 没有 danger 变体，用 text 变体 + 错误色 */
.danger {
  color: rgb(var(--mdui-color-error));
}

/* 输入框：mdui 组件内部只能通过 ::part() 定制 */
.tf {
  width: 300px;
}

.tf::part(container) {
  height: 40px;
  border-radius: 9px;
}

.tf::part(input) {
  font-size: 13px;
}

/* 多行（个人主页正文）：容器高度交给 rows 决定，别被上面那条 40px 压死 */
.tf-area::part(container) {
  height: auto;
  padding: 8px 0;
}

/* 选图的 input 藏起来，由「更换头像 / 更换头图」按钮触发 */
.file {
  display: none;
}

/* 保存结果提示 */
.err {
  color: rgb(var(--mdui-color-error));
}

.save {
  --shape-corner: 9px;
}

.uid,
.path {
  padding: 5px 10px;
  border-radius: 7px;
  background: rgb(var(--mdui-color-surface-container));
  color: rgb(var(--mdui-color-on-surface-variant));
  font-family: ui-monospace, Menlo, Consolas, monospace;
  font-size: 13px;
}

/* 分段按钮组 */
.seg {
  --shape-corner: 10px;
  font-size: 13px;
}

/* 主题色色板（mdui 没有色板组件，这个只能自己来） */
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
  box-shadow: 0 0 0 2px rgb(var(--mdui-color-surface)), 0 0 0 4px rgb(var(--mdui-color-on-surface));
}

.sw.reset {
  width: auto;
  height: 28px;
  padding: 0 12px;
  border: 1px solid rgb(var(--mdui-color-outline));
  border-radius: 14px;
  background: transparent;
  color: rgb(var(--mdui-color-on-surface));
  font-size: 12px;
  font-family: inherit;
}

.footnote {
  margin: 6px 0 0;
  font-size: 12px;
  color: rgb(var(--mdui-color-on-surface-variant));
}
</style>
