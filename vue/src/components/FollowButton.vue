<template>
  <!-- 自己的主页不显示关注按钮 -->
  <mi-btn
    v-if="!isSelf"
    class="follow"
    :class="{ small }"
    :variant="on ? 'outline' : 'solid'"
    :size="small ? 'sm' : 'md'"
    :disabled="busy"
    @click="toggle"
  >
    <template #icon>
      <Icon :name="on ? 'check' : 'follow'" :stroke-width="on ? 2.4 : 1.8" />
    </template>
    {{ on ? '已关注' : '关注' }}
  </mi-btn>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import Icon from './Icon.vue'
import { api } from '../api'
import { useSession } from '../composables/useSession'

/**
 * 关注按钮。三件事必须自己处理掉，不然每个用到的地方都要写一遍：
 * 1. 没登录 → 弹登录方式选择，不发请求
 * 2. 是本人 → 整个按钮不渲染
 * 3. 关注成功后把「我关注了几个」的全局统计同步一下（顶栏/个人主页在用）
 */
const props = defineProps({
  uid: { type: Number, required: true },
  /** 初始状态，来自接口的 followed */
  followed: { type: Boolean, default: false },
  /** 紧凑版（右栏「关于作者」卡片里用） */
  small: { type: Boolean, default: false }
})

const emit = defineEmits(['change'])

const { isLogin, user, openLogin, stats } = useSession()

const on = ref(props.followed)
const busy = ref(false)

// 换作品 / 换作者时要跟着刷新，否则会留着上一个人的关注状态
watch(
  () => [props.uid, props.followed],
  () => {
    on.value = props.followed
  }
)

const isSelf = computed(() => !!user.value && user.value.uid === props.uid)

async function toggle() {
  if (busy.value) return

  if (!isLogin.value) {
    openLogin()
    return
  }

  busy.value = true
  try {
    const r = await api.follow(props.uid)
    on.value = r.followed
    if (r.stats) stats.value = r.stats
    emit('change', r)
  } catch (e) {
    // token 已经废了：api 层会广播 unauth 把登录态清掉，这里只要把弹窗打开
    if (e.code === 401) openLogin()
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.follow {
  flex: none;
}

/* 紧凑版：右栏卡片里空间小 */
.follow.small {
  font-size: 13px;
}
</style>
