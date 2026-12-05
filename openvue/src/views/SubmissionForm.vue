<template>
  <div class="panel">
    <div class="panel-hd">
      {{ isEdit ? '修改投递' : '投递应用' }}
      <RouterLink class="btn btn-sm right" to="/">返回列表</RouterLink>
    </div>

    <div class="panel-bd">
      <p class="desc">
        提交后进入待审核队列，管理员在管理面板通过后即在主站上线。
        <template v-if="isEdit">改完会重新进入待审。</template>
      </p>

      <form @submit.prevent="submit">
        <table class="form-tb">
          <tbody>
            <tr>
              <th><em>*</em> 应用名</th>
              <td>
                <input v-model="f.title" class="w360" maxlength="120" placeholder="例如：我的启动器" />
              </td>
            </tr>
            <tr>
              <th><em>*</em> 投递形态</th>
              <td>
                <label class="radio">
                  <input v-model="f.mode" type="radio" value="package" /> 完整包
                </label>
                <label class="radio">
                  <input v-model="f.mode" type="radio" value="iframe" /> iframe 网页
                </label>
                <span class="hint">
                  {{ f.mode === 'iframe' ? '详情页内嵌在线地址' : '上传安装包或给下载地址' }}
                </span>
              </td>
            </tr>
            <tr>
              <th>分类</th>
              <td>
                <select v-model="f.cat">
                  <option v-for="(v, k) in CATS" :key="k" :value="k">{{ v }}</option>
                </select>
              </td>
            </tr>
            <tr>
              <th>版本号</th>
              <td><input v-model="f.version" class="w160" maxlength="40" placeholder="1.0.0" /></td>
            </tr>
            <tr>
              <th><em>*</em> 简介</th>
              <td>
                <textarea v-model="f.about" rows="4" maxlength="4000" placeholder="它是做什么的、怎么用，审核看这段"></textarea>
              </td>
            </tr>
            <tr>
              <th>{{ f.mode === 'iframe' ? '在线地址' : '下载地址' }}<em v-if="f.mode === 'iframe'">*</em></th>
              <td>
                <input v-model="f.url" class="w360" maxlength="500" placeholder="https://" />
              </td>
            </tr>
            <tr>
              <th>图标</th>
              <td>
                <span class="ico">
                  <img v-if="iconPreview" :src="iconPreview" alt="" />
                  <i v-else>无</i>
                </span>
                <button class="btn btn-sm" type="button" @click="iconInput.click()">选择图片</button>
                <input ref="iconInput" class="hide" type="file" accept="image/*" @change="onIcon" />
                <span class="hint">建议正方形</span>
              </td>
            </tr>
            <tr v-if="f.mode === 'package'">
              <th>完整包</th>
              <td>
                <span class="fname">{{ fileName || (isEdit && old.file ? '已上传过，重新选则覆盖' : '未选择文件') }}</span>
                <button class="btn btn-sm" type="button" @click="fileInput.click()">选择文件</button>
                <input ref="fileInput" class="hide" type="file" @change="onFile" />
                <span class="hint">最大 20MB，更大的包请改用下载地址</span>
              </td>
            </tr>
            <tr>
              <th>更新说明</th>
              <td>
                <textarea v-model="f.verlog" rows="3" maxlength="4000" placeholder="这一版改了什么（可空）"></textarea>
              </td>
            </tr>
            <tr>
              <th></th>
              <td>
                <button class="btn btn-primary" type="submit" :disabled="busy">
                  {{ busy ? '提交中…' : isEdit ? '保存并重新提审' : '提交审核' }}
                </button>
                <button class="btn" type="button" @click="back">取消</button>
                <span v-if="err" class="err inline">{{ err }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </form>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api, readAsDataUrl } from '../api'
import { useSession } from '../session'

const route = useRoute()
const router = useRouter()
const { refreshUnread } = useSession()

/* /submit/:wid 就是改已有投递，/submit 是新建 */
const wid = computed(() => String(route.params.wid || ''))

/** 取消：能退就退（保留列表的筛选和页码），退不了就回列表 */
function back() {
  if (window.history.length > 1) router.back()
  else router.push('/')
}

const CATS = {
  game: '游戏',
  anim: '动画',
  story: '故事',
  music: '音乐',
  draw: '绘画',
  math: '数学',
  science: '科学',
  other: '其他'
}

const isEdit = computed(() => !!wid.value)

const f = reactive({ title: '', mode: 'package', cat: 'other', version: '', about: '', url: '', verlog: '' })
const old = ref({ file: '' })

const iconInput = ref(null)
const fileInput = ref(null)
const iconPreview = ref('')
const iconData = ref('')
const fileData = ref('')
const fileName = ref('')
const busy = ref(false)
const err = ref('')

async function load() {
  if (!wid.value) return
  try {
    const r = await api.get(wid.value)
    const s = r.submission
    Object.assign(f, {
      title: s.title,
      mode: s.mode === 'iframe' ? 'iframe' : 'package',
      cat: s.cat,
      version: s.version,
      about: s.about,
      url: s.url,
      verlog: s.verlog
    })
    iconPreview.value = s.icon || s.cover || ''
    old.value = { file: s.file }
  } catch (e) {
    err.value = e.message
  }
}

async function onIcon(e) {
  const file = e.target.files && e.target.files[0]
  if (!file) return
  try {
    iconData.value = await readAsDataUrl(file)
    iconPreview.value = iconData.value
  } catch (er) {
    err.value = er.message
  }
}

async function onFile(e) {
  const file = e.target.files && e.target.files[0]
  if (!file) return
  if (file.size > 20 * 1024 * 1024) {
    err.value = '文件超过 20MB，请改用下载地址'
    e.target.value = ''
    return
  }
  try {
    fileData.value = await readAsDataUrl(file)
    fileName.value = file.name
    err.value = ''
  } catch (er) {
    err.value = er.message
  }
}

async function submit() {
  err.value = ''
  if (!f.title.trim()) {
    err.value = '应用名不能为空'
    return
  }
  if (!f.about.trim()) {
    err.value = '请填写简介，审核要看它'
    return
  }
  if (!f.url.trim() && !fileData.value && !(isEdit.value && old.value.file)) {
    err.value = f.mode === 'iframe' ? '请填写在线地址' : '请上传完整包或填写下载地址'
    return
  }

  const body = {
    ...f,
    url: f.url.trim(),
    iconImage: iconData.value || undefined,
    fileData: fileData.value || undefined,
    fileName: fileName.value || undefined
  }

  busy.value = true
  try {
    if (isEdit.value) await api.update(wid.value, body)
    else await api.create(body)
    await refreshUnread()
    router.push('/')
  } catch (e) {
    err.value = e.message
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<style scoped>
.right {
  float: right;
  margin-top: -1px;
}

.desc {
  margin: 0 0 16px;
  color: var(--c-dim);
  font-size: 12px;
}

.form-tb {
  width: 100%;
  border-collapse: collapse;
}

.form-tb th {
  width: 110px;
  padding: 8px 12px 8px 0;
  color: var(--c-sub);
  font-weight: 400;
  text-align: right;
  vertical-align: top;
  line-height: 30px;
}

.form-tb td {
  padding: 8px 0;
  vertical-align: top;
}

.form-tb em {
  margin-right: 3px;
  color: var(--c-danger);
  font-style: normal;
}

.form-tb input[type='text'],
.form-tb input:not([type]) {
  width: 360px;
}

.w360 {
  width: 360px;
}

.w160 {
  width: 160px;
}

.form-tb textarea {
  width: 520px;
  max-width: 100%;
}

.radio {
  margin-right: 16px;
  line-height: 30px;
  cursor: pointer;
}

.radio input {
  margin: 0 4px 0 0;
  vertical-align: -2px;
}

.hint {
  margin-left: 10px;
  color: var(--c-dim);
  font-size: 12px;
  line-height: 30px;
}

.ico {
  display: inline-block;
  width: 30px;
  height: 30px;
  margin-right: 10px;
  border: 1px solid var(--c-border-l);
  background: #fafafa;
  text-align: center;
  line-height: 28px;
  vertical-align: middle;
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
  font-size: 12px;
  font-style: normal;
}

.fname {
  display: inline-block;
  max-width: 260px;
  margin-right: 10px;
  color: var(--c-dim);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
}

.btn + .btn {
  margin-left: 8px;
}

.inline {
  margin-left: 10px;
  font-size: 12px;
}

.hide {
  display: none;
}
</style>
